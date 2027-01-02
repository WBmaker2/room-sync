import React, { useMemo, useState } from 'react';
import {
  Boxes,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Search,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import {
  AcademicBlockout,
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PriorityLevel,
  RoomSpec,
  SharedResource,
  TimeSlotPreset,
  WEEKDAY_ORDER,
  formatTimeRange,
} from '../types/roomSync';
import { findBestEmptySlots } from '../services/scheduler/emptySlotFinder';
import { ModalDialog } from './ModalDialog';

interface EmptySlotFinderModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  timeSlots: TimeSlotPreset[];
  sharedResources: SharedResource[];
  blockouts: AcademicBlockout[];
  activeWeekMonday: string | null;
  onBookSlot: (preset: {
    roomId: string;
    day: DayOfWeek;
    startMin: number;
    endMin: number;
  }) => void;
}

export const EmptySlotFinderModal: React.FC<EmptySlotFinderModalProps> = ({
  open,
  onClose,
  rooms,
  bookings,
  timeSlots,
  sharedResources,
  blockouts,
  activeWeekMonday,
  onBookSlot,
}) => {
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(WEEKDAY_ORDER);
  const [slotGroup, setSlotGroup] = useState<'all' | 'regular' | 'afterschool' | 'evening'>('all');
  const [minCapacity, setMinCapacity] = useState<number>(30);
  const [priority, setPriority] = useState<PriorityLevel>(3);
  const [selectedEquip, setSelectedEquip] = useState<string[]>([]);
  const [requiredResourceId, setRequiredResourceId] = useState<string>('');

  const allEquipment = useMemo(() => {
    const set = new Set<string>();
    rooms.forEach((r) => r.equipment.forEach((eq) => set.add(eq)));
    return Array.from(set).sort();
  }, [rooms]);

  const recommendations = useMemo(
    () =>
      findBestEmptySlots({
        rooms,
        bookings,
        timeSlots,
        sharedResources,
        blockouts,
        activeWeekMonday,
        query: {
          days: selectedDays,
          slotGroup,
          minCapacity: Math.max(1, minCapacity),
          requiredEquipment: selectedEquip,
          requiredResourceId: requiredResourceId || undefined,
          priority,
        },
        limit: 24,
      }),
    [
      rooms,
      bookings,
      timeSlots,
      sharedResources,
      blockouts,
      activeWeekMonday,
      selectedDays,
      slotGroup,
      minCapacity,
      selectedEquip,
      requiredResourceId,
      priority,
    ],
  );

  const toggleDay = (day: DayOfWeek) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const toggleEquip = (eq: string) => {
    setSelectedEquip((prev) =>
      prev.includes(eq) ? prev.filter((e) => e !== eq) : [...prev, eq],
    );
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="스마트 빈 공간 찾기 (충돌 0건 즉시 추천)"
      subtitle="요일·시간대·인원·장비·이동식 공유 기자재 조건을 고르면 지금 비어 있는 최적의 특별실을 즉시 찾아 바로 예약합니다."
      size="xl"
    >
      <div className="space-y-4">
        {/* 조건 필터 패널 */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <span className="block text-xs font-bold text-slate-700">희망 요일</span>
              <div className="flex flex-wrap gap-1">
                {DAY_ORDER.map((d) => {
                  const active = selectedDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDay(d)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {DAY_LABELS[d]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="slot-finder-group" className="block text-xs font-bold text-slate-700">
                시간대 구분
              </label>
              <select
                id="slot-finder-group"
                value={slotGroup}
                onChange={(e) =>
                  setSlotGroup(e.target.value as 'all' | 'regular' | 'afterschool' | 'evening')
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <option value="all">전체 시간대</option>
                <option value="regular">정규 교시</option>
                <option value="afterschool">방과후 · 늘봄</option>
                <option value="evening">야간 개방</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="slot-finder-cap" className="block text-xs font-bold text-slate-700">
                최소 수용 인원 · 우선순위
              </label>
              <div className="flex gap-1.5">
                <input
                  id="slot-finder-cap"
                  type="number"
                  min={1}
                  max={600}
                  value={minCapacity}
                  onChange={(e) => setMinCapacity(Number(e.target.value))}
                  className="w-24 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                />
                <select
                  aria-label="일정 우선순위"
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value) as PriorityLevel)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
                >
                  <option value={2}>P2 학사행사</option>
                  <option value={3}>P3 방과후·동아리</option>
                  <option value={4}>P4 외부개방</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="slot-finder-res" className="block text-xs font-bold text-slate-700">
                필요 이동식 공유 기자재
              </label>
              <select
                id="slot-finder-res"
                value={requiredResourceId}
                onChange={(e) => setRequiredResourceId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="">선택 안 함</option>
                {sharedResources.map((res) => (
                  <option key={res.id} value={res.id}>
                    {res.name} (총 {res.totalUnits}대)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-200">
            <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <Wrench className="h-3.5 w-3.5 text-slate-400" />
              필수 고정 장비 필터
            </span>
            <div className="flex flex-wrap gap-1.5">
              {allEquipment.map((eq) => {
                const active = selectedEquip.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquip(eq)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-teal-600 text-white'
                        : 'border border-slate-300 bg-white text-slate-600 hover:bg-teal-50'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 추천 결과 리스트 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            충돌 0건 추천 빈 슬롯 ({recommendations.length}건 표시)
          </div>
          {requiredResourceId && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
              <Boxes className="h-3.5 w-3.5" />
              공유 기자재 잔여 수량 검증 포함
            </span>
          )}
        </div>

        {recommendations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center space-y-1.5">
            <Search className="mx-auto h-7 w-7 text-slate-400" />
            <div className="text-sm font-bold text-slate-700">
              조건에 맞는 빈 공간이 없습니다.
            </div>
            <p className="text-xs text-slate-500">
              인원 기준이나 필수 장비 조건, 희망 요일을 조금 넓혀 다시 찾아보세요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 max-h-[380px] overflow-y-auto pr-1">
            {recommendations.map((rec) => (
              <div
                key={`${rec.room.id}-${rec.day}-${rec.slot.id}`}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 hover:border-indigo-300 hover:shadow-xs transition-all"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-extrabold text-sm text-slate-900 truncate">
                        <Building2 className="h-4 w-4 text-indigo-600 shrink-0" />
                        {rec.room.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {rec.room.location} ·{' '}
                        <Users className="inline h-3 w-3 align-text-top" /> {rec.room.maxCapacity}명
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                      적합 {rec.score}점
                    </span>
                  </div>

                  <div className="rounded-lg bg-indigo-50/80 px-2.5 py-1.5 text-xs font-bold text-indigo-950">
                    {DAY_LABELS[rec.day]}요일 · {rec.slot.shortLabel} (
                    {formatTimeRange(rec.slot.startMin, rec.slot.endMin)})
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {rec.reasons.map((reason, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                      >
                        <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" />
                        {reason}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onBookSlot({
                      roomId: rec.room.id,
                      day: rec.day,
                      startMin: rec.slot.startMin,
                      endMin: rec.slot.endMin,
                    });
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  이 시간 바로 예약
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
