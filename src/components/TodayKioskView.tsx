import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Radio,
  Users,
} from 'lucide-react';
import {
  BookingItem,
  DAY_FULL_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PRIORITY_META,
  RoomSpec,
  SemesterMeta,
  formatTimeRange,
  minutesToTime,
} from '../types/roomSync';

interface TodayKioskViewProps {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  semesterMeta: SemesterMeta;
  onExit: () => void;
}

function getTodayDayOfWeek(): DayOfWeek {
  const jsDay = new Date().getDay(); // 0=Sun, 1=Mon, ... 6=Sat
  const map: Record<number, DayOfWeek> = {
    1: 'mon',
    2: 'tue',
    3: 'wed',
    4: 'thu',
    5: 'fri',
    6: 'sat',
  };
  return map[jsDay] ?? 'wed';
}

function getCurrentMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export const TodayKioskView: React.FC<TodayKioskViewProps> = ({
  rooms,
  bookings,
  semesterMeta,
  onExit,
}) => {
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(() => getTodayDayOfWeek());
  const [simulatedMin, setSimulatedMin] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'free' | 'busy'>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowDate(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const currentMin = simulatedMin ?? getCurrentMinutes();

  const roomCards = useMemo(() => {
    return rooms.map((room) => {
      const dayBookings = bookings
        .filter((b) => b.roomId === room.id && b.day === selectedDay)
        .sort((a, b) => a.startMin - b.startMin);

      const currentBooking =
        dayBookings.find((b) => b.startMin <= currentMin && currentMin < b.endMin) ?? null;
      const nextBooking = dayBookings.find((b) => b.startMin > currentMin) ?? null;
      const startingSoon =
        !currentBooking && nextBooking !== null && nextBooking.startMin - currentMin <= 20;

      const progressPct = currentBooking
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round(
                ((currentMin - currentBooking.startMin) /
                  Math.max(1, currentBooking.endMin - currentBooking.startMin)) *
                  100,
              ),
            ),
          )
        : 0;

      return {
        room,
        dayBookings,
        currentBooking,
        nextBooking,
        startingSoon,
        progressPct,
      };
    });
  }, [rooms, bookings, selectedDay, currentMin]);

  const freeCount = roomCards.filter((c) => !c.currentBooking).length;
  const busyCount = roomCards.length - freeCount;

  const filteredCards = roomCards.filter((c) => {
    if (statusFilter === 'free') return !c.currentBooking;
    if (statusFilter === 'busy') return Boolean(c.currentBooking);
    return true;
  });

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore unsupported fullscreen
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-10">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg">
              <Radio className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  {semesterMeta.schoolName} 오늘의 특별실 라이브 현황판
                </h1>
                <span className="rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                  무서버 키오스크 모드
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {semesterMeta.semesterLabel} · {DAY_FULL_LABELS[selectedDay]} 기준 · 사용 가능{' '}
                <strong className="text-emerald-300">{freeCount}실</strong> · 사용 중{' '}
                <strong className="text-indigo-300">{busyCount}실</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2">
              <Clock className="h-4 w-4 text-amber-400" />
              <span className="font-mono text-lg font-extrabold text-white">
                {simulatedMin !== null
                  ? `${minutesToTime(simulatedMin)} (시뮬)`
                  : nowDate.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
              전체화면
            </button>

            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
              관리자 보드
            </button>
          </div>
        </div>

        {/* 컨트롤 바: 요일, 필터, 시각 시뮬레이션 */}
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {DAY_ORDER.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDay(d)}
                className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                  selectedDay === d
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {DAY_FULL_LABELS[d]}
              </button>
            ))}

            <span className="mx-1 text-slate-600">|</span>

            {([
              ['all', `전체 (${roomCards.length})`],
              ['free', `지금 비어있음 (${freeCount})`],
              ['busy', `사용 중 (${busyCount})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                  statusFilter === key
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400">시각 보기:</span>
            {([
              [null, '실시간'],
              [560, '1교시 09:20'],
              [620, '2교시 10:20'],
              [840, '5교시 14:00'],
              [900, '6교시 15:00'],
              [1010, '방과후 16:50'],
              [1140, '야간 19:00'],
            ] as Array<[number | null, string]>).map(([minVal, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => setSimulatedMin(minVal)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                  simulatedMin === minVal
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pt-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredCards.map(
            ({ room, dayBookings, currentBooking, nextBooking, startingSoon, progressPct }) => {
              const isBusy = Boolean(currentBooking);
              return (
                <article
                  key={room.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                    isBusy
                      ? 'border-indigo-500/60 bg-slate-900 shadow-lg shadow-indigo-950/40'
                      : startingSoon
                        ? 'border-amber-500/60 bg-slate-900'
                        : 'border-emerald-500/40 bg-slate-900/90'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="flex items-center gap-1.5 text-base font-extrabold text-white truncate">
                          <Building2 className="h-4 w-4 text-indigo-400 shrink-0" />
                          {room.name}
                        </h2>
                        <div className="mt-0.5 text-xs text-slate-400 truncate">
                          {room.location} ·{' '}
                          <Users className="inline h-3 w-3 align-text-top" /> 최대 {room.maxCapacity}명
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold shrink-0 ${
                          isBusy
                            ? 'bg-indigo-500 text-white'
                            : startingSoon
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {isBusy ? '사용 중' : startingSoon ? '곧 시작' : '지금 비어있음'}
                      </span>
                    </div>

                    {currentBooking ? (
                      <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/50 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-indigo-300 font-bold">
                          <span>[{PRIORITY_META[currentBooking.priority].code}] 진행 중</span>
                          <span>
                            {formatTimeRange(currentBooking.startMin, currentBooking.endMin)}
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-white leading-snug">
                          {currentBooking.title}
                        </div>
                        <div className="text-xs text-slate-300">
                          {currentBooking.department} · {currentBooking.requester} (
                          {currentBooking.attendees}명)
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-indigo-400 transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/30 p-3 flex items-center gap-2 text-xs text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>
                          현재 비어 있습니다.
                          {nextBooking
                            ? ` (${minutesToTime(nextBooking.startMin)}까지 여유)`
                            : ' (오늘 남은 예약 없음)'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 border-t border-slate-800 pt-2.5 text-xs space-y-1">
                    {nextBooking ? (
                      <div className="flex items-center justify-between gap-2 text-slate-300">
                        <span className="text-slate-400 shrink-0">다음 일정</span>
                        <span className="truncate font-semibold text-amber-200">
                          {minutesToTime(nextBooking.startMin)} {nextBooking.title}
                        </span>
                      </div>
                    ) : (
                      <div className="text-slate-500">오늘 예정된 다음 일정 없음</div>
                    )}
                    <div className="text-[11px] text-slate-500">
                      오늘 총 예약 {dayBookings.length}건 · 관리: {room.managerDept} {room.contactExt}
                    </div>
                  </div>
                </article>
              );
            },
          )}
        </div>
      </main>
    </div>
  );
};
