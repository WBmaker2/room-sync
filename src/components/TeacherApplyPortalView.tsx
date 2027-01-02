import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  MessageSquareShare,
  Plus,
  Send,
  Ticket,
  Users,
  Wrench,
} from 'lucide-react';
import {
  BookingItem,
  DAY_FULL_LABELS,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PRIORITY_META,
  PriorityLevel,
  RoomSpec,
  TimeSlotPreset,
  WEEKDAY_ORDER,
  formatTimeRange,
  minutesToTime,
  timeToMinutes,
} from '../types/roomSync';
import {
  detectRoomConflicts,
  intervalsOverlap,
} from '../services/scheduler/roomConflictDetector';
import {
  DecodedApplyPortalSnapshot,
  encodeRequestTicket,
} from '../services/collab/serverlessRequestCodec';

interface TeacherApplyPortalViewProps {
  snapshot: DecodedApplyPortalSnapshot;
  onExitToAdmin: () => void;
}

export const TeacherApplyPortalView: React.FC<TeacherApplyPortalViewProps> = ({
  snapshot,
  onExitToAdmin,
}) => {
  const { rooms, bookings, semesterMeta, timeSlots } = snapshot;

  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [day, setDay] = useState<DayOfWeek>('thu');
  const [startStr, setStartStr] = useState(() =>
    minutesToTime(timeSlots[5]?.startMin ?? timeSlots[0]?.startMin ?? 880),
  );
  const [endStr, setEndStr] = useState(() =>
    minutesToTime(timeSlots[5]?.endMin ?? timeSlots[0]?.endMin ?? 930),
  );
  const [priority, setPriority] = useState<PriorityLevel>(3);
  const [department, setDepartment] = useState('교무기획부');
  const [requester, setRequester] = useState('');
  const [attendees, setAttendees] = useState(25);
  const [recurrence, setRecurrence] = useState<'weekly' | 'single_date'>('single_date');
  const [specificDate, setSpecificDate] = useState('2026-09-17');
  const [purpose, setPurpose] = useState('');

  const [generated, setGenerated] = useState<{
    ticketCode: string;
    inboxUrl: string;
    messengerText: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'messenger' | 'ticket' | 'url' | null>(null);

  const activeRoom: RoomSpec | undefined =
    rooms.find((r) => r.id === selectedRoomId) ?? rooms[0];

  const roomBookings = useMemo(
    () => (activeRoom ? bookings.filter((b) => b.roomId === activeRoom.id) : []),
    [bookings, activeRoom],
  );

  const hasSat = useMemo(() => roomBookings.some((b) => b.day === 'sat'), [roomBookings]);
  const activeDays: DayOfWeek[] = hasSat ? DAY_ORDER : WEEKDAY_ORDER;

  const precheckConflicts = useMemo(() => {
    if (!activeRoom) return [];
    const startMin = timeToMinutes(startStr);
    const endMin = Math.max(startMin + 20, timeToMinutes(endStr));
    const candidate: BookingItem = {
      id: '__teacher_apply_preview__',
      roomId: activeRoom.id,
      day,
      startMin,
      endMin,
      title: title.trim() || '신규 신청',
      department: department.trim() || '교무기획부',
      requester: requester.trim() || '신청 교사',
      priority,
      locked: false,
      attendees: Math.max(1, attendees),
      requiredEquipment: [],
      recurrence,
      specificDate: recurrence === 'single_date' ? specificDate : undefined,
    };
    return detectRoomConflicts(rooms, [...bookings, candidate]).filter((c) =>
      c.bookingIds.includes('__teacher_apply_preview__'),
    );
  }, [
    rooms,
    bookings,
    activeRoom,
    day,
    startStr,
    endStr,
    title,
    department,
    requester,
    priority,
    attendees,
    recurrence,
    specificDate,
  ]);

  const handleSelectEmptySlot = (slotDay: DayOfWeek, slot: TimeSlotPreset) => {
    setDay(slotDay);
    setStartStr(minutesToTime(slot.startMin));
    setEndStr(minutesToTime(slot.endMin));
    setGenerated(null);
  };

  const handleGenerateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !title.trim()) return;
    const startMin = timeToMinutes(startStr);
    const endMin = Math.max(startMin + 20, timeToMinutes(endStr));

    const encoded = encodeRequestTicket(
      {
        purpose: purpose.trim() || `${title.trim()} 대관 요청`,
        booking: {
          roomId: activeRoom.id,
          day,
          startMin,
          endMin,
          title: title.trim(),
          department: department.trim() || '교무기획부',
          requester: requester.trim() || '신청 교사',
          priority,
          attendees: Math.max(1, attendees),
          requiredEquipment: [],
          recurrence,
          specificDate: recurrence === 'single_date' ? specificDate : undefined,
        },
      },
      {
        roomName: activeRoom.name,
        schoolName: semesterMeta.schoolName,
      },
    );

    setGenerated({
      ticketCode: encoded.ticketCode,
      inboxUrl: encoded.inboxUrl,
      messengerText: encoded.messengerText,
    });
    setCopiedKey(null);
  };

  const handleCopy = async (kind: 'messenger' | 'ticket' | 'url', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // clipboard fallback ignored in restricted contexts
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-12">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-extrabold">
                  {semesterMeta.schoolName} 특별실·강당 대관 신청 포털
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  무서버 신청 티켓 모드
                </span>
              </div>
              <p className="text-xs text-slate-300">
                {semesterMeta.semesterLabel} · 빈 시간표를 클릭해 신청서를 작성하고 생성된 티켓을 담당자에게 메신저로 보내 주세요.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitToAdmin}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            관리자 보드로 이동
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.95fr]">
        {/* 좌측: 공간 선택 + 실시간 빈 시간표 */}
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-indigo-600" />
                1. 대관할 공간 선택 ({rooms.length}개)
              </h2>
              <span className="text-[11px] text-slate-500">
                초록색 <strong>+ 빈 시간</strong> 칸을 누르면 우측 신청서에 자동 입력됩니다.
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {rooms.map((r) => {
                const selected = r.id === activeRoom?.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedRoomId(r.id);
                      setGenerated(null);
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-indigo-50 hover:border-indigo-200'
                    }`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>

            {activeRoom && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs text-slate-600">
                <span className="font-bold text-slate-900">{activeRoom.name}</span>
                <span>{activeRoom.location}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                  <Users className="h-3.5 w-3.5" />
                  최대 {activeRoom.maxCapacity}명
                </span>
                {activeRoom.equipment.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Wrench className="h-3.5 w-3.5 text-slate-400" />
                    {activeRoom.equipment.join(' · ')}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 공간 빈 시간표 그리드 */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full min-w-[540px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-800">
                  <th className="w-24 border-b border-r border-slate-200 px-2 py-2.5 font-bold">
                    교시
                  </th>
                  {activeDays.map((d) => (
                    <th
                      key={d}
                      className="border-b border-r border-slate-200 px-2 py-2.5 font-bold last:border-r-0"
                    >
                      {DAY_LABELS[d]}요일
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {timeSlots.map((slot) => (
                  <tr key={slot.id}>
                    <th className="border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-center font-semibold">
                      <div>{slot.shortLabel}</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        {formatTimeRange(slot.startMin, slot.endMin)}
                      </div>
                    </th>
                    {activeDays.map((d) => {
                      const matched = roomBookings.filter(
                        (b) =>
                          b.day === d &&
                          intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
                      );
                      const isPicked =
                        day === d &&
                        startStr === minutesToTime(slot.startMin) &&
                        endStr === minutesToTime(slot.endMin);

                      return (
                        <td
                          key={d}
                          className="border-b border-r border-slate-200 p-1 align-top last:border-r-0"
                        >
                          {matched.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => handleSelectEmptySlot(d, slot)}
                              className={`flex w-full items-center justify-center gap-0.5 rounded-lg py-2.5 text-[11px] font-semibold transition-colors ${
                                isPicked
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              <Plus className="h-3 w-3" />
                              {isPicked ? '선택됨' : '빈 시간'}
                            </button>
                          ) : (
                            <div className="space-y-1">
                              {matched.map((b) => (
                                <div
                                  key={b.id}
                                  className="rounded-lg border border-slate-200 bg-slate-100/90 px-2 py-1 text-[11px] text-slate-600"
                                >
                                  <span className="font-bold text-slate-700">
                                    [{PRIORITY_META[b.priority].code}]
                                  </span>{' '}
                                  {b.title}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 우측: 대관 신청 폼 & 생성된 티켓 3종 복사 카드 */}
        <section className="space-y-4">
          <form
            onSubmit={handleGenerateTicket}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5"
          >
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Ticket className="h-4 w-4 text-indigo-600" />
                2. 대관 신청서 작성
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                작성 완료 시 백엔드 없이 담당자에게 바로 보낼 수 있는 신청 티켓이 생성됩니다.
              </p>
            </div>

            {precheckConflicts.length > 0 ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">선택 조건에 충돌이 예상됩니다 ({precheckConflicts.length}건)</div>
                  <div className="mt-0.5 text-rose-800">{precheckConflicts[0].summary}</div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>{activeRoom?.name}</strong> · {DAY_FULL_LABELS[day]} {startStr}~{endStr} — 현재 기준 충돌 0건 신청 가능!
                </span>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="apply-title" className="block text-xs font-semibold text-slate-700">
                활동 / 수업 / 행사명 *
              </label>
              <input
                id="apply-title"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setGenerated(null);
                }}
                placeholder="예: 2학년 융합 프로젝트 발표회"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label htmlFor="apply-day" className="block text-xs font-semibold text-slate-700">
                  요일
                </label>
                <select
                  id="apply-day"
                  value={day}
                  onChange={(e) => setDay(e.target.value as DayOfWeek)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                >
                  {DAY_ORDER.map((d) => (
                    <option key={d} value={d}>
                      {DAY_FULL_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="apply-start" className="block text-xs font-semibold text-slate-700">
                  시작 시각
                </label>
                <input
                  id="apply-start"
                  type="time"
                  value={startStr}
                  onChange={(e) => setStartStr(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="apply-end" className="block text-xs font-semibold text-slate-700">
                  종료 시각
                </label>
                <input
                  id="apply-end"
                  type="time"
                  value={endStr}
                  onChange={(e) => setEndStr(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="apply-dept" className="block text-xs font-semibold text-slate-700">
                  부서 / 학년
                </label>
                <input
                  id="apply-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="예: 2학년부"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="apply-requester" className="block text-xs font-semibold text-slate-700">
                  신청 교사 성명 *
                </label>
                <input
                  id="apply-requester"
                  required
                  value={requester}
                  onChange={(e) => setRequester(e.target.value)}
                  placeholder="예: 김하늘"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label htmlFor="apply-priority" className="block text-xs font-semibold text-slate-700">
                  구분
                </label>
                <select
                  id="apply-priority"
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value) as PriorityLevel)}
                  className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                >
                  <option value={2}>P2 학사행사</option>
                  <option value={3}>P3 방과후·동아리</option>
                  <option value={4}>P4 외부개방</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="apply-attendees" className="block text-xs font-semibold text-slate-700">
                  예상 인원
                </label>
                <input
                  id="apply-attendees"
                  type="number"
                  min={1}
                  max={600}
                  value={attendees}
                  onChange={(e) => setAttendees(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="apply-recurrence" className="block text-xs font-semibold text-slate-700">
                  반복 여부
                </label>
                <select
                  id="apply-recurrence"
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as 'weekly' | 'single_date')}
                  className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                >
                  <option value="single_date">특정일 1회</option>
                  <option value="weekly">매주 반복</option>
                </select>
              </div>
            </div>

            {recurrence === 'single_date' && (
              <div className="space-y-1">
                <label htmlFor="apply-date" className="block text-xs font-semibold text-slate-700">
                  희망 날짜
                </label>
                <input
                  id="apply-date"
                  type="date"
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="apply-purpose" className="block text-xs font-semibold text-slate-700">
                사용 목적 / 비고
              </label>
              <textarea
                id="apply-purpose"
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="예: 빔프로젝터 및 무선마이크 2대 필요"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 shadow-xs transition-colors"
            >
              <Ticket className="h-4 w-4" />
              무서버 신청 티켓 생성하기
            </button>
          </form>

          {/* 생성된 티켓 3종 전달 카드 */}
          {generated && (
            <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/70 p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 text-emerald-950">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-extrabold">신청 티켓이 생성되었습니다!</h3>
                  <p className="text-[11px] text-emerald-800">
                    아래 3가지 방식 중 편한 형식을 복사해 교무기획부 담당자에게 메신저로 전달하세요.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('messenger', generated.messengerText)}
                  className="flex items-center justify-between gap-2 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MessageSquareShare className="h-4 w-4" />
                    1. 메신저 전달용 전체 문구 복사 (요약 + 티켓 + 링크)
                  </span>
                  {copiedKey === 'messenger' ? (
                    <Check className="h-4 w-4 shrink-0" />
                  ) : (
                    <Copy className="h-4 w-4 shrink-0" />
                  )}
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy('ticket', generated.ticketCode)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    {copiedKey === 'ticket' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Ticket className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    2. RSREQ 티켓 코드만 복사
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopy('url', generated.inboxUrl)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    {copiedKey === 'url' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    3. 담당자 1클릭 접수 URL 복사
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-white p-2.5 text-[11px] font-mono text-slate-700 whitespace-pre-wrap break-all max-h-40 overflow-y-auto">
                {generated.messengerText}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
