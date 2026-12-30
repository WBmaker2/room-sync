import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Lock, Sparkles, Trash2 } from 'lucide-react';
import {
  BookingItem,
  BookingRecurrence,
  DAY_FULL_LABELS,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  EQUIPMENT_PRESETS,
  NoiseLevel,
  PRIORITY_META,
  PriorityLevel,
  ResourceAllocation,
  RoomSpec,
  SharedResource,
  TimeSlotPreset,
  formatTimeRange,
  getDayOfWeekFromDateStr,
  minutesToTime,
  timeToMinutes,
} from '../types/roomSync';
import {
  checkRoomCompatibility,
  findRecommendedFreeSlots,
} from '../services/scheduler/roomConflictDetector';
import { ModalDialog } from './ModalDialog';

interface BookingEditorModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  allBookings: BookingItem[];
  timeSlots: TimeSlotPreset[];
  sharedResources: SharedResource[];
  initialBooking?: BookingItem | null;
  presetSlot?: { roomId: string; day: DayOfWeek; startMin: number; endMin: number } | null;
  onSave: (booking: BookingItem) => void;
  onDelete?: (bookingId: string) => void;
}

export const BookingEditorModal: React.FC<BookingEditorModalProps> = ({
  open,
  onClose,
  rooms,
  allBookings,
  timeSlots,
  sharedResources,
  initialBooking,
  presetSlot,
  onSave,
  onDelete,
}) => {
  const isEditing = Boolean(initialBooking);

  const [title, setTitle] = useState('');
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? '');
  const [day, setDay] = useState<DayOfWeek>('wed');
  const [startStr, setStartStr] = useState('14:40');
  const [endStr, setEndStr] = useState('15:30');
  const [priority, setPriority] = useState<PriorityLevel>(3);
  const [department, setDepartment] = useState('방과후교육부');
  const [requester, setRequester] = useState('');
  const [attendees, setAttendees] = useState(28);
  const [requiredEquipment, setRequiredEquipment] = useState<string[]>([]);
  const [resourceAllocs, setResourceAllocs] = useState<ResourceAllocation[]>([]);
  const [recurrence, setRecurrence] = useState<BookingRecurrence>('weekly');
  const [specificDate, setSpecificDate] = useState('2026-09-10');
  const [noiseLevel, setNoiseLevel] = useState<NoiseLevel>('normal');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (initialBooking) {
      setTitle(initialBooking.title);
      setRoomId(initialBooking.roomId);
      setDay(initialBooking.day);
      setStartStr(minutesToTime(initialBooking.startMin));
      setEndStr(minutesToTime(initialBooking.endMin));
      setPriority(initialBooking.priority);
      setDepartment(initialBooking.department);
      setRequester(initialBooking.requester);
      setAttendees(initialBooking.attendees);
      setRequiredEquipment([...initialBooking.requiredEquipment]);
      setResourceAllocs((initialBooking.sharedResources ?? []).map((a) => ({ ...a })));
      setRecurrence(initialBooking.recurrence ?? 'weekly');
      setSpecificDate(initialBooking.specificDate ?? '2026-09-10');
      setNoiseLevel(initialBooking.noiseLevel ?? 'normal');
      setNotes(initialBooking.notes ?? '');
    } else {
      setTitle('');
      setRoomId(presetSlot?.roomId ?? rooms[0]?.id ?? '');
      setDay(presetSlot?.day ?? 'wed');
      setStartStr(minutesToTime(presetSlot?.startMin ?? 880));
      setEndStr(minutesToTime(presetSlot?.endMin ?? 930));
      setPriority(3);
      setDepartment('방과후교육부');
      setRequester('');
      setAttendees(28);
      setRequiredEquipment([]);
      setResourceAllocs([]);
      setRecurrence('weekly');
      setSpecificDate('2026-09-10');
      setNoiseLevel('normal');
      setNotes('');
    }
  }, [open, initialBooking, presetSlot, rooms]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === roomId),
    [rooms, roomId],
  );

  const liveCompat = useMemo(() => {
    if (!selectedRoom) return null;
    return checkRoomCompatibility({ attendees, requiredEquipment, priority }, selectedRoom);
  }, [selectedRoom, attendees, requiredEquipment, priority]);

  // 키보드·태블릿 접근성용 무충돌 빈 슬롯 Top 4 빠른 이동 추천
  const quickSlots = useMemo(() => {
    if (!open || priority === 1) return [];
    const s = timeToMinutes(startStr);
    const e = Math.max(s + 30, timeToMinutes(endStr));
    return findRecommendedFreeSlots(
      {
        id: initialBooking?.id ?? '__new__',
        roomId,
        day,
        startMin: s,
        endMin: e,
        attendees,
        requiredEquipment,
        priority,
      },
      rooms,
      allBookings,
      4,
      timeSlots,
    );
  }, [open, priority, initialBooking?.id, roomId, day, startStr, endStr, attendees, requiredEquipment, rooms, allBookings, timeSlots]);

  const setResourceQty = (resourceId: string, quantity: number) => {
    setResourceAllocs((prev) => {
      const clean = prev.filter((a) => a.resourceId !== resourceId);
      if (quantity > 0) clean.push({ resourceId, quantity });
      return clean;
    });
  };

  const toggleEquip = (tag: string) => {
    setRequiredEquipment((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const startMin = timeToMinutes(startStr);
    const endMin = timeToMinutes(endStr);
    if (!title.trim()) {
      setErrorMsg('일정명을 입력해 주세요.');
      return;
    }
    if (endMin <= startMin) {
      setErrorMsg('종료 시각은 시작 시각보다 늦어야 합니다.');
      return;
    }

    onSave({
      id: initialBooking?.id ?? `bk-${Date.now()}`,
      roomId,
      day,
      startMin,
      endMin,
      title: title.trim(),
      department: department.trim() || '교무기획부',
      requester: requester.trim() || '담당 교사',
      priority,
      locked: priority === 1,
      attendees: Math.max(1, attendees),
      requiredEquipment,
      sharedResources: resourceAllocs.length > 0 ? resourceAllocs : undefined,
      recurrence,
      specificDate: recurrence === 'single_date' ? specificDate : undefined,
      exceptionDates: initialBooking?.exceptionDates,
      noiseLevel,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEditing ? '대관 일정 편집' : '새 대관 일정 등록'}
      subtitle="우선순위(P1~P4), 반복 유형, 소음 등급 및 빈 슬롯 빠른 이동을 지원합니다."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        <div>
          <label htmlFor="bk-title" className="block text-xs font-semibold text-slate-700 mb-1">
            일정 / 수업명 *
          </label>
          <input
            id="bk-title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 3학년 진로진학 특강, AI로봇 동아리"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-slate-700">4계층 우선순위 *</legend>
          <div className="grid grid-cols-2 gap-2">
            {([1, 2, 3, 4] as PriorityLevel[]).map((level) => {
              const meta = PRIORITY_META[level];
              const checked = priority === level;
              return (
                <label
                  key={level}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 transition-all ${
                    checked
                      ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="priority"
                    value={level}
                    checked={checked}
                    onChange={() => setPriority(level)}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-xs font-bold text-slate-900">
                      {level === 1 && <Lock className="h-3 w-3 text-slate-700" />}
                      <span>{meta.code} {meta.shortLabel}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      {meta.description}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* 키보드·태블릿용 무충돌 빈 슬롯 빠른 이동 추천 */}
        {isEditing && quickSlots.length > 0 && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900">
              <Sparkles className="h-3.5 w-3.5 text-teal-600" />
              빈 슬롯 빠른 이동 추천 (클릭 시 조건 충족 무충돌 위치로 즉시 변경)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickSlots.map((slot, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setRoomId(slot.roomId);
                    setDay(slot.day);
                    setStartStr(minutesToTime(slot.startMin));
                    setEndStr(minutesToTime(slot.endMin));
                  }}
                  className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-900 hover:bg-teal-100"
                >
                  {slot.roomName} · {DAY_LABELS[slot.day]} {formatTimeRange(slot.startMin, slot.endMin)}
                  <span className="ml-1 text-[10px] font-normal text-teal-600">({slot.tag})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="bk-room" className="block text-xs font-semibold text-slate-700 mb-1">
              사용 공간 *
            </label>
            <select
              id="bk-room"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (최대 {r.maxCapacity}명{r.allowExternalOpen ? ' · 개방가능' : ''})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bk-day" className="block text-xs font-semibold text-slate-700 mb-1">
              요일 *
            </label>
            <select
              id="bk-day"
              value={day}
              onChange={(e) => setDay(e.target.value as DayOfWeek)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {DAY_ORDER.map((d) => (
                <option key={d} value={d}>
                  {DAY_FULL_LABELS[d]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 반복 유형 & 소음 등급 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="bk-rec" className="block text-xs font-semibold text-slate-700 mb-1">
              반복 유형
            </label>
            <select
              id="bk-rec"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as BookingRecurrence)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="weekly">매주 정기 반복</option>
              <option value="single_date">특정일 단발 행사</option>
            </select>
          </div>

          {recurrence === 'single_date' && (
            <div>
              <label htmlFor="bk-date" className="block text-xs font-semibold text-slate-700 mb-1">
                행사 날짜
              </label>
              <input
                id="bk-date"
                type="date"
                value={specificDate}
                onChange={(e) => {
                  setSpecificDate(e.target.value);
                  const inferred = getDayOfWeekFromDateStr(e.target.value);
                  if (inferred) setDay(inferred);
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
          )}

          <div>
            <label htmlFor="bk-noise" className="block text-xs font-semibold text-slate-700 mb-1">
              활동 소음 등급
            </label>
            <select
              id="bk-noise"
              value={noiseLevel}
              onChange={(e) => setNoiseLevel(e.target.value as NoiseLevel)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="quiet">정숙 필요 (시험·독서)</option>
              <option value="normal">일반 수업·회의</option>
              <option value="loud">소음 발생 (음악·합창·체육)</option>
            </select>
          </div>
        </div>

        {/* 교시 빠른 선택 */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-700">시간대 (교시 빠른 선택)</div>
          <div className="flex flex-wrap gap-1.5">
            {timeSlots.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setStartStr(minutesToTime(preset.startMin));
                  setEndStr(minutesToTime(preset.endMin));
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                {preset.shortLabel}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="bk-start" className="block text-xs text-slate-600 mb-1">
                시작 시각
              </label>
              <input
                id="bk-start"
                type="time"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-end" className="block text-xs text-slate-600 mb-1">
                종료 시각
              </label>
              <input
                id="bk-end"
                type="time"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="bk-dept" className="block text-xs font-semibold text-slate-700 mb-1">
              담당 부서
            </label>
            <input
              id="bk-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="bk-req" className="block text-xs font-semibold text-slate-700 mb-1">
              담당자/교사
            </label>
            <input
              id="bk-req"
              type="text"
              value={requester}
              onChange={(e) => setRequester(e.target.value)}
              placeholder="예: 정유진"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="bk-att" className="block text-xs font-semibold text-slate-700 mb-1">
              참여 인원 (명)
            </label>
            <input
              id="bk-att"
              type="number"
              min={1}
              max={2000}
              value={attendees}
              onChange={(e) => setAttendees(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold text-slate-700">필수 장비 조건</legend>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT_PRESETS.map((tag) => {
              const active = requiredEquipment.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleEquip(tag)}
                  aria-pressed={active}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </fieldset>

        {sharedResources.length > 0 && (
          <fieldset className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <legend className="px-1 text-xs font-semibold text-slate-700">
              이동식 공유 기자재 대여 (동시 수량 초과 자동 감지)
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sharedResources.map((res) => {
                const qty = resourceAllocs.find((a) => a.resourceId === res.id)?.quantity ?? 0;
                return (
                  <div
                    key={res.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium text-slate-800">
                      {res.name} <span className="text-slate-400">(총 {res.totalUnits})</span>
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={res.totalUnits + 5}
                      aria-label={`${res.name} 대여 수량`}
                      value={qty}
                      onChange={(e) => setResourceQty(res.id, Math.max(0, Number(e.target.value) || 0))}
                      className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center text-xs font-bold"
                    />
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}

        {liveCompat && !liveCompat.compatible && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>선택한 공간({selectedRoom?.name})에 제약 위반이 감지되었습니다</span>
            </div>
            {liveCompat.capacityExceeded && (
              <p>· 정원 초과: 참여 {attendees}명 &gt; 최대 {selectedRoom?.maxCapacity}명</p>
            )}
            {liveCompat.missingEquipment.length > 0 && (
              <p>· 필수 장비 미보유: {liveCompat.missingEquipment.join(', ')}</p>
            )}
            {liveCompat.externalRestricted && (
              <p>· 외부 개방(P4) 비허용 특별실입니다. 등록 후 자동 조정안으로 개방 가능 공간으로 이동할 수 있습니다.</p>
            )}
          </div>
        )}

        <div>
          <label htmlFor="bk-notes" className="block text-xs font-semibold text-slate-700 mb-1">
            비고 / 협의 메모
          </label>
          <input
            id="bk-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="특이사항이나 외부 강사 장비 요청 사항"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3">
          {isEditing && initialBooking && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(initialBooking.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
              일정 삭제
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {isEditing ? '변경 저장' : '일정 등록'}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
};
