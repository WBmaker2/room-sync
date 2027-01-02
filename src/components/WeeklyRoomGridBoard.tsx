import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Building2,
  Calendar,
  CalendarDays,
  CheckSquare,
  GripVertical,
  LayoutGrid,
  Lock,
  Plus,
  Search,
  Square,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PRIORITY_META,
  PriorityLevel,
  RoomConflict,
  RoomSpec,
  SemesterMeta,
  TimeSlotPreset,
  WEEKDAY_ORDER,
  addDaysToDateStr,
  formatTimeRange,
} from '../types/roomSync';
import { intervalsOverlap } from '../services/scheduler/roomConflictDetector';

export type BoardViewMode = 'room-week' | 'day-matrix' | 'teacher-week';

interface WeeklyRoomGridBoardProps {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  conflicts: RoomConflict[];
  conflictsByBookingId: Map<string, RoomConflict[]>;
  semesterMeta: SemesterMeta;
  timeSlots: TimeSlotPreset[];
  activeWeekMonday: string | null;
  onChangeActiveWeek: (weekMonday: string | null) => void;
  selectedRoomId: string;
  onSelectRoom: (roomId: string) => void;
  viewMode: BoardViewMode;
  onChangeViewMode: (mode: BoardViewMode) => void;
  selectedDay: DayOfWeek;
  onSelectDay: (day: DayOfWeek) => void;
  onMoveBooking: (
    bookingId: string,
    target: { roomId: string; day: DayOfWeek; startMin: number; endMin: number },
  ) => void;
  onEditBooking: (booking: BookingItem) => void;
  onCreateAtSlot: (preset: {
    roomId: string;
    day: DayOfWeek;
    startMin: number;
    endMin: number;
  }) => void;
  onBulkUpdate?: (
    ids: string[],
    op:
      | { type: 'delete' }
      | { type: 'lock'; locked: boolean }
      | { type: 'department'; department: string }
      | { type: 'move_day'; day: DayOfWeek },
  ) => void;
}

const CONFLICT_TYPE_SHORT: Record<RoomConflict['type'], string> = {
  time_overlap: '시간 중복',
  capacity_exceeded: '정원 초과',
  equipment_missing: '장비 부족',
  external_restricted: '개방 제한',
  invalid_room: '공간 오류',
  resource_shortage: '기자재 부족',
  room_maintenance: '공사 통제',
  buffer_violation: '버퍼 부족',
  noise_interference: '소음 주의',
  teacher_double_booking: '교사 중복',
};

export const WeeklyRoomGridBoard: React.FC<WeeklyRoomGridBoardProps> = ({
  rooms,
  bookings,
  conflicts,
  conflictsByBookingId,
  semesterMeta,
  timeSlots,
  activeWeekMonday,
  onChangeActiveWeek,
  selectedRoomId,
  onSelectRoom,
  viewMode,
  onChangeViewMode,
  selectedDay,
  onSelectDay,
  onMoveBooking,
  onEditBooking,
  onCreateAtSlot,
  onBulkUpdate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | 'all' | 'conflicts'>('all');
  const [includeSaturday, setIncludeSaturday] = useState(true);
  const [selectedTeacher, setSelectedTeacher] = useState<string>('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedBookingIds, setSelectedBookingIds] = useState<Set<string>>(new Set());
  const [bulkDeptInput, setBulkDeptInput] = useState('');
  const [bulkMoveDay, setBulkMoveDay] = useState<DayOfWeek>('fri');

  const toggleSelectBooking = (id: string) => {
    setSelectedBookingIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const activeRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0];
  const visibleDays: DayOfWeek[] = includeSaturday ? DAY_ORDER : WEEKDAY_ORDER;

  // 교사 목록 및 담당 건수 집계
  const teacherStats = useMemo(() => {
    const map = new Map<string, { name: string; dept: string; count: number }>();
    for (const b of bookings) {
      const name = b.requester.trim();
      if (!name) continue;
      const cur = map.get(name);
      if (cur) cur.count++;
      else map.set(name, { name, dept: b.department, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [bookings]);

  const activeTeacherName =
    selectedTeacher && teacherStats.some((t) => t.name === selectedTeacher)
      ? selectedTeacher
      : teacherStats[0]?.name ?? '';

  const weekOptions = useMemo(() => {
    const opts: Array<{ monday: string; label: string }> = [];
    for (let w = 0; w < 16; w++) {
      const mon = addDaysToDateStr(semesterMeta.semesterStartDate, w * 7);
      const sat = addDaysToDateStr(mon, 5);
      opts.push({
        monday: mon,
        label: `${w + 1}주차 (${mon.slice(5)} ~ ${sat.slice(5)})`,
      });
    }
    return opts;
  }, [semesterMeta.semesterStartDate]);

  const conflictCountByRoom = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of conflicts) {
      map.set(c.roomId, (map.get(c.roomId) ?? 0) + 1);
    }
    return map;
  }, [conflicts]);

  const bookingCountByRoom = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of bookings) {
      map.set(b.roomId, (map.get(b.roomId) ?? 0) + 1);
    }
    return map;
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (priorityFilter === 'conflicts') {
        const list = conflictsByBookingId.get(b.id) ?? [];
        if (!list.some((c) => c.severity === 'critical')) return false;
      } else if (priorityFilter !== 'all' && b.priority !== priorityFilter) {
        return false;
      }

      if (q) {
        const hay = `${b.title} ${b.department} ${b.requester} ${b.requiredEquipment.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, priorityFilter, searchQuery, conflictsByBookingId]);

  const handleDragStart = (e: React.DragEvent, booking: BookingItem) => {
    if (booking.priority === 1 || booking.locked) {
      e.preventDefault();
      onMoveBooking(booking.id, {
        roomId: booking.roomId,
        day: booking.day,
        startMin: booking.startMin,
        endMin: booking.endMin,
      });
      return;
    }
    e.dataTransfer.setData('text/plain', booking.id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggingId(booking.id);
  };

  const handleDrop = (
    e: React.DragEvent,
    target: { roomId: string; day: DayOfWeek; startMin: number; endMin: number },
  ) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDropTargetKey(null);
    if (!id) return;
    onMoveBooking(id, target);
  };

  const renderBookingCard = (booking: BookingItem, showRoomBadge = false) => {
    const pMeta = PRIORITY_META[booking.priority];
    const itemIssues = conflictsByBookingId.get(booking.id) ?? [];
    const criticalIssues = itemIssues.filter((c) => c.severity === 'critical');
    const warningIssues = itemIssues.filter((c) => c.severity === 'warning');
    const hasCritical = criticalIssues.length > 0;
    const isLocked = booking.priority === 1 || booking.locked;
    const roomName = roomMap.get(booking.roomId)?.name ?? booking.roomId;
    const isBulkSelected = bulkMode && selectedBookingIds.has(booking.id);

    return (
      <div
        key={booking.id}
        draggable={!isLocked && !bulkMode}
        onDragStart={(e) => handleDragStart(e, booking)}
        onDragEnd={() => {
          setDraggingId(null);
          setDropTargetKey(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (bulkMode) {
            toggleSelectBooking(booking.id);
          } else {
            onEditBooking(booking);
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (bulkMode) toggleSelectBooking(booking.id);
            else onEditBooking(booking);
          }
        }}
        title={
          itemIssues.length > 0
            ? itemIssues.map((c) => c.summary).join('\n')
            : `${booking.title} (${formatTimeRange(booking.startMin, booking.endMin)}) — 클릭하여 편집/빠른 이동`
        }
        className={`group relative rounded-lg border px-2 py-1.5 text-left transition-all select-none cursor-pointer ${
          isBulkSelected
            ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-300 text-indigo-950'
            : hasCritical
              ? 'border-rose-500 bg-rose-50/95 text-rose-950 ring-1 ring-rose-300 conflict-card-pulse'
              : `${pMeta.cardClass} hover:shadow-sm`
        } ${draggingId === booking.id ? 'opacity-45 scale-[0.98]' : ''}`}
      >
        <div className="flex items-start justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            {bulkMode ? (
              isBulkSelected ? (
                <CheckSquare className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              ) : (
                <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              )
            ) : isLocked ? (
              <Lock className="h-3 w-3 shrink-0 text-slate-600" aria-label="P1 고정" />
            ) : (
              <GripVertical className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-slate-600" />
            )}
            <span className={`rounded px-1 py-0.2 text-[10px] font-bold leading-4 shrink-0 ${pMeta.badgeClass}`}>
              {pMeta.code}
            </span>
            <span className="truncate text-xs font-bold leading-tight">
              {booking.title}
            </span>
          </div>
        </div>

        <div className="mt-1 flex items-center justify-between gap-1 text-[10px] opacity-80">
          <span className="truncate">
            {showRoomBadge ? `📍 ${roomName}` : `${booking.department} · ${booking.requester}`}
          </span>
          <span className="shrink-0 font-semibold">{booking.attendees}명</span>
        </div>

        {booking.recurrence === 'single_date' && booking.specificDate && (
          <div className="mt-1">
            <span className="inline-block rounded bg-indigo-100 px-1.5 py-0.2 text-[9px] font-bold text-indigo-800">
              단발 {booking.specificDate.slice(5)}
            </span>
          </div>
        )}

        {(hasCritical || warningIssues.length > 0) && (
          <div className="mt-1 flex flex-wrap gap-1">
            {criticalIssues.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
              >
                <AlertOctagon className="h-2.5 w-2.5 shrink-0" />
                {CONFLICT_TYPE_SHORT[c.type]}
              </span>
            ))}
            {warningIssues.map((w) => (
              <span
                key={w.id}
                className="inline-flex items-center gap-0.5 rounded bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white"
              >
                <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                {CONFLICT_TYPE_SHORT[w.type]}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 보드 툴바: 3종 뷰 전환 + 주차 네비게이터 + 검색 + 우선순위 필터 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="시간표 보기 모드"
            className="inline-flex rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('room-week')}
              aria-pressed={viewMode === 'room-week'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'room-week'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              특별실별 주간표
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('day-matrix')}
              aria-pressed={viewMode === 'day-matrix'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'day-matrix'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              전체 공간 요일 매트릭스
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('teacher-week')}
              aria-pressed={viewMode === 'teacher-week'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'teacher-week'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              교사·담당자별 주간표
            </button>
          </div>

          {/* 주차 선택기 */}
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <Calendar className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
            <label htmlFor="week-navigator-select" className="sr-only">
              학사 주차 선택
            </label>
            <select
              id="week-navigator-select"
              value={activeWeekMonday ?? '__all__'}
              onChange={(e) =>
                onChangeActiveWeek(e.target.value === '__all__' ? null : e.target.value)
              }
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
            >
              <option value="__all__">대표 주간표 (전체 통합)</option>
              {weekOptions.map((opt) => (
                <option key={opt.monday} value={opt.monday}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {viewMode === 'day-matrix' ? (
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              {DAY_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSelectDay(d)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    selectedDay === d
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white/70'
                  }`}
                >
                  {DAY_LABELS[d]}
                </button>
              ))}
            </div>
          ) : (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSaturday}
                onChange={(e) => setIncludeSaturday(e.target.checked)}
                className="accent-indigo-600"
              />
              토요일 포함
            </label>
          )}
        </div>

        <search className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="일정, 부서, 담당자 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="일정·부서·장비 검색..."
              className="w-40 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: '전체' },
                { id: 'conflicts', label: `충돌(${conflicts.length})` },
                { id: 1, label: 'P1' },
                { id: 2, label: 'P2' },
                { id: 3, label: 'P3' },
                { id: 4, label: 'P4' },
              ] as const
            ).map((pill) => {
              const active = priorityFilter === pill.id;
              return (
                <button
                  key={String(pill.id)}
                  type="button"
                  onClick={() => setPriorityFilter(pill.id)}
                  className={`rounded-lg border px-2 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? pill.id === 'conflicts'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {onBulkUpdate && (
            <button
              type="button"
              onClick={() => {
                setBulkMode((v) => !v);
                setSelectedBookingIds(new Set());
              }}
              aria-pressed={bulkMode}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                bulkMode
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {bulkMode ? `일괄 편집 중 (${selectedBookingIds.size})` : '다중 선택'}
            </button>
          )}
        </search>
      </div>

      {/* Track 4: 다중 선택 일괄 편집 액션바 */}
      {bulkMode && onBulkUpdate && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-indigo-300 bg-indigo-50/90 px-4 py-2.5 text-xs shadow-xs">
          <div className="flex items-center gap-2 font-bold text-indigo-950">
            <CheckSquare className="h-4 w-4 text-indigo-600" />
            <span>
              일정 카드를 클릭해 선택하세요 ({selectedBookingIds.size}건 선택됨)
            </span>
            {selectedBookingIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedBookingIds(new Set())}
                className="text-[11px] font-semibold text-indigo-700 underline"
              >
                선택 해제
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={selectedBookingIds.size === 0}
              onClick={() => {
                onBulkUpdate(Array.from(selectedBookingIds), { type: 'lock', locked: true });
                setSelectedBookingIds(new Set());
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-45"
            >
              <Lock className="h-3 w-3" />
              고정 잠금
            </button>
            <button
              type="button"
              disabled={selectedBookingIds.size === 0}
              onClick={() => {
                onBulkUpdate(Array.from(selectedBookingIds), { type: 'lock', locked: false });
                setSelectedBookingIds(new Set());
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-45"
            >
              <Unlock className="h-3 w-3" />
              잠금 해제
            </button>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-1.5 py-0.5">
              <select
                aria-label="일괄 이동 요일"
                value={bulkMoveDay}
                onChange={(e) => setBulkMoveDay(e.target.value as DayOfWeek)}
                className="bg-transparent text-xs font-semibold text-slate-700"
              >
                {DAY_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {DAY_LABELS[d]}요일
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={selectedBookingIds.size === 0}
                onClick={() => {
                  onBulkUpdate(Array.from(selectedBookingIds), {
                    type: 'move_day',
                    day: bulkMoveDay,
                  });
                  setSelectedBookingIds(new Set());
                }}
                className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-45"
              >
                요일 이동
              </button>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-1.5 py-0.5">
              <input
                aria-label="일괄 변경 부서명"
                value={bulkDeptInput}
                onChange={(e) => setBulkDeptInput(e.target.value)}
                placeholder="부서명 입력"
                className="w-24 bg-transparent text-xs text-slate-800 focus:outline-none"
              />
              <button
                type="button"
                disabled={selectedBookingIds.size === 0 || !bulkDeptInput.trim()}
                onClick={() => {
                  onBulkUpdate(Array.from(selectedBookingIds), {
                    type: 'department',
                    department: bulkDeptInput,
                  });
                  setBulkDeptInput('');
                  setSelectedBookingIds(new Set());
                }}
                className="rounded bg-teal-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-teal-700 disabled:opacity-45"
              >
                부서 변경
              </button>
            </div>

            <button
              type="button"
              disabled={selectedBookingIds.size === 0}
              onClick={() => {
                onBulkUpdate(Array.from(selectedBookingIds), { type: 'delete' });
                setSelectedBookingIds(new Set());
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700 disabled:opacity-45"
            >
              <Trash2 className="h-3 w-3" />
              선택 삭제
            </button>
          </div>
        </div>
      )}

      {/* 뷰 1: 특별실별 주간 타임테이블 */}
      {viewMode === 'room-week' && activeRoom && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
          <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs space-y-2 h-fit">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                특별실 · 공용공간 ({rooms.length})
              </h2>
              <span className="text-[11px] text-slate-400">클릭 선택</span>
            </div>

            <div className="flex flex-col gap-1.5 max-h-[68vh] overflow-y-auto pr-0.5">
              {rooms.map((room) => {
                const selected = room.id === activeRoom.id;
                const cCount = conflictCountByRoom.get(room.id) ?? 0;
                const bCount = bookingCountByRoom.get(room.id) ?? 0;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => onSelectRoom(room.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                        : cCount > 0
                          ? 'border-rose-200 bg-rose-50/30 hover:border-rose-300'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-slate-900">
                        {room.name}
                      </span>
                      {cCount > 0 ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shrink-0">
                          충돌 {cCount}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                          {bCount}건
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="h-3 w-3" />
                        {room.maxCapacity}명
                      </span>
                      <span>·</span>
                      <span className="truncate">
                        {room.equipment.slice(0, 2).join(', ')}
                        {room.equipment.length > 2 ? ` +${room.equipment.length - 2}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-600" />
                  <h2 id="weekly-room-table-title" className="text-base font-extrabold text-slate-900">
                    {activeRoom.name}
                  </h2>
                  <span className="text-xs text-slate-500">{activeRoom.location}</span>
                  {activeRoom.allowExternalOpen && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      외부개방 허용
                    </span>
                  )}
                  {activeRoom.isQuietRoom && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                      정숙 보호
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    최대 {activeRoom.maxCapacity}명
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wrench className="h-3.5 w-3.5 text-slate-400" />
                    {activeRoom.equipment.join(' · ')}
                  </span>
                  <span className="text-slate-500">
                    관리: {activeRoom.managerDept} {activeRoom.managerName} ({activeRoom.contactExt})
                  </span>
                </div>
              </div>
              <span className="text-[11px] text-slate-500">
                드래그 또는 카드 클릭(빈 슬롯 추천)으로 이동 · 빈 셀 클릭 시 일정 추가
              </span>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="weekly-room-table-title"
              className="timetable-scroll max-h-[68vh]"
            >
              <table className="w-full min-w-[720px] border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="w-28 border-b border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-bold text-slate-700">
                      교시 / 시간
                    </th>
                    {visibleDays.map((day, idx) => {
                      const dateSuffix = activeWeekMonday
                        ? ` (${addDaysToDateStr(activeWeekMonday, idx).slice(5)})`
                        : '';
                      return (
                        <th
                          key={day}
                          className="border-b border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-bold text-slate-800 last:border-r-0"
                        >
                          {DAY_LABELS[day]}요일{dateSuffix}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {timeSlots.map((slot) => (
                    <tr key={slot.id}>
                      <th className="sticky left-0 z-[5] border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-center align-middle font-semibold text-slate-800">
                        <div className="text-xs font-bold">{slot.shortLabel}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {formatTimeRange(slot.startMin, slot.endMin)}
                        </div>
                      </th>
                      {visibleDays.map((day) => {
                        const cellKey = `${activeRoom.id}:${day}:${slot.id}`;
                        const cellBookings = filteredBookings
                          .filter(
                            (b) =>
                              b.roomId === activeRoom.id &&
                              b.day === day &&
                              intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
                          )
                          .sort((a, b) => a.priority - b.priority || a.startMin - b.startMin);

                        const isDropTarget = dropTargetKey === cellKey;

                        return (
                          <td
                            key={day}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dropTargetKey !== cellKey) setDropTargetKey(cellKey);
                            }}
                            onDragLeave={() => {
                              if (dropTargetKey === cellKey) setDropTargetKey(null);
                            }}
                            onDrop={(e) =>
                              handleDrop(e, {
                                roomId: activeRoom.id,
                                day,
                                startMin: slot.startMin,
                                endMin: slot.endMin,
                              })
                            }
                            onClick={() => {
                              if (cellBookings.length === 0) {
                                onCreateAtSlot({
                                  roomId: activeRoom.id,
                                  day,
                                  startMin: slot.startMin,
                                  endMin: slot.endMin,
                                });
                              }
                            }}
                            className={`group/cell h-[72px] w-[15%] border-b border-r border-slate-200 p-1.5 align-top last:border-r-0 transition-colors ${
                              isDropTarget
                                ? 'bg-indigo-100/70 ring-2 ring-inset ring-indigo-500'
                                : cellBookings.length > 1
                                  ? 'bg-rose-50/40'
                                  : 'bg-white hover:bg-slate-50/70'
                            }`}
                          >
                            {cellBookings.length > 0 ? (
                              <div className="flex flex-col gap-1.5">
                                {cellBookings.map((b) => renderBookingCard(b))}
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`${activeRoom.name} ${DAY_LABELS[day]}요일 ${slot.shortLabel}에 일정 추가`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCreateAtSlot({
                                    roomId: activeRoom.id,
                                    day,
                                    startMin: slot.startMin,
                                    endMin: slot.endMin,
                                  });
                                }}
                                className="flex h-full min-h-[56px] w-full items-center justify-center rounded-lg text-slate-300 opacity-0 group-hover/cell:opacity-100 hover:bg-indigo-50 hover:text-indigo-600 transition-all"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 뷰 2: 전체 특별실 요일별 매트릭스 */}
      {viewMode === 'day-matrix' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h2 id="daily-matrix-table-title" className="text-sm font-extrabold text-slate-900">
              {DAY_LABELS[selectedDay]}요일 전체 특별실 통합 매트릭스 ({rooms.length}개 공간)
            </h2>
            <span className="text-xs text-slate-500">
              충돌 카드를 같은 시간대의 다른 빈 특별실 열로 드래그해 즉시 대체 배정할 수 있습니다.
            </span>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="daily-matrix-table-title"
            className="timetable-scroll max-h-[68vh]"
          >
            <table className="w-full min-w-[1180px] border-separate border-spacing-0 text-xs">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="w-24 border-b border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-bold text-slate-700">
                    교시
                  </th>
                  {rooms.map((room) => {
                    const cCount = conflictCountByRoom.get(room.id) ?? 0;
                    return (
                      <th
                        key={room.id}
                        className="min-w-[130px] border-b border-r border-slate-200 bg-slate-100 px-2 py-2 text-center last:border-r-0"
                      >
                        <div className="font-bold text-slate-900">{room.name}</div>
                        <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[10px] font-normal text-slate-500">
                          <span>{room.maxCapacity}명</span>
                          {cCount > 0 && (
                            <span className="rounded bg-rose-600 px-1 py-0.2 font-bold text-white">
                              충돌 {cCount}
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {timeSlots.map((slot) => (
                  <tr key={slot.id}>
                    <th className="sticky left-0 z-[5] border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-center font-semibold text-slate-800">
                      <div>{slot.shortLabel}</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        {formatTimeRange(slot.startMin, slot.endMin)}
                      </div>
                    </th>
                    {rooms.map((room) => {
                      const cellKey = `mx:${room.id}:${selectedDay}:${slot.id}`;
                      const cellBookings = filteredBookings
                        .filter(
                          (b) =>
                            b.roomId === room.id &&
                            b.day === selectedDay &&
                            intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
                        )
                        .sort((a, b) => a.priority - b.priority || a.startMin - b.startMin);

                      const isDropTarget = dropTargetKey === cellKey;

                      return (
                        <td
                          key={room.id}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dropTargetKey !== cellKey) setDropTargetKey(cellKey);
                          }}
                          onDragLeave={() => {
                            if (dropTargetKey === cellKey) setDropTargetKey(null);
                          }}
                          onDrop={(e) =>
                            handleDrop(e, {
                              roomId: room.id,
                              day: selectedDay,
                              startMin: slot.startMin,
                              endMin: slot.endMin,
                            })
                          }
                          className={`group/cell h-[68px] border-b border-r border-slate-200 p-1.5 align-top last:border-r-0 transition-colors ${
                            isDropTarget
                              ? 'bg-indigo-100/70 ring-2 ring-inset ring-indigo-500'
                              : cellBookings.length > 1
                                ? 'bg-rose-50/40'
                                : 'bg-white hover:bg-slate-50/70'
                          }`}
                        >
                          {cellBookings.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              {cellBookings.map((b) => renderBookingCard(b))}
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`${room.name} ${DAY_LABELS[selectedDay]}요일 ${slot.shortLabel}에 일정 추가`}
                              onClick={() =>
                                onCreateAtSlot({
                                  roomId: room.id,
                                  day: selectedDay,
                                  startMin: slot.startMin,
                                  endMin: slot.endMin,
                                })
                              }
                              className="flex h-full min-h-[52px] w-full items-center justify-center rounded-lg text-slate-300 opacity-0 group-hover/cell:opacity-100 hover:bg-indigo-50 hover:text-indigo-600 transition-all"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 뷰 3: 교사·담당자별 개인 주간 시간표 (동일 교사 타 공간 이중배정 확인) */}
      {viewMode === 'teacher-week' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
          <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs space-y-2 h-fit">
            <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
              담당 교사 / 관리자 ({teacherStats.length}명)
            </h2>
            <div className="flex flex-col gap-1.5 max-h-[68vh] overflow-y-auto pr-0.5">
              {teacherStats.map((t) => {
                const selected = t.name === activeTeacherName;
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setSelectedTeacher(t.name)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{t.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{t.dept}</div>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 shrink-0">
                      {t.count}건
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-teal-600" />
                <h2 id="teacher-week-table-title" className="text-sm font-extrabold text-slate-900">
                  {activeTeacherName || '선택된 교사 없음'} 선생님 주간 특별실 사용 현황
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                동일 시간대에 서로 다른 특별실에 배정된 경우 노란색 [교사 중복] 경고가 표시됩니다.
              </span>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="teacher-week-table-title"
              className="timetable-scroll max-h-[68vh]"
            >
              <table className="w-full min-w-[720px] border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="w-28 border-b border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-bold text-slate-700">
                      교시 / 시간
                    </th>
                    {visibleDays.map((d) => (
                      <th
                        key={d}
                        className="border-b border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-bold text-slate-800 last:border-r-0"
                      >
                        {DAY_LABELS[d]}요일
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {timeSlots.map((slot) => (
                    <tr key={slot.id}>
                      <th className="sticky left-0 z-[5] border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-center font-semibold text-slate-800">
                        <div>{slot.shortLabel}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {formatTimeRange(slot.startMin, slot.endMin)}
                        </div>
                      </th>
                      {visibleDays.map((day) => {
                        const cellBookings = filteredBookings
                          .filter(
                            (b) =>
                              b.requester.trim() === activeTeacherName &&
                              b.day === day &&
                              intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
                          )
                          .sort((a, b) => a.priority - b.priority || a.startMin - b.startMin);

                        return (
                          <td
                            key={day}
                            className={`h-[68px] w-[15%] border-b border-r border-slate-200 p-1.5 align-top last:border-r-0 ${
                              cellBookings.length > 1 ? 'bg-amber-50/70' : 'bg-white'
                            }`}
                          >
                            {cellBookings.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                {cellBookings.map((b) => renderBookingCard(b, true))}
                              </div>
                            ) : (
                              <div className="py-4 text-center text-[10px] text-slate-200">-</div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
