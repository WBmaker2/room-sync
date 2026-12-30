export type PriorityLevel = 1 | 2 | 3 | 4;

export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export type RoomCategory = 'special' | 'hall' | 'outdoor' | 'multipurpose';

export type BookingRecurrence = 'weekly' | 'single_date';

export type NoiseLevel = 'quiet' | 'normal' | 'loud';

export type SchoolLevel = 'elementary' | 'middle' | 'high' | 'shortened' | 'custom';

export const DAY_ORDER: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const WEEKDAY_ORDER: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

export const DAY_LABELS: Record<DayOfWeek, string> = {
  mon: '월',
  tue: '화',
  wed: '수',
  thu: '목',
  fri: '금',
  sat: '토',
};

export const DAY_FULL_LABELS: Record<DayOfWeek, string> = {
  mon: '월요일',
  tue: '화요일',
  wed: '수요일',
  thu: '목요일',
  fri: '금요일',
  sat: '토요일',
};

export const PRIORITY_META: Record<
  PriorityLevel,
  {
    code: string;
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    cardClass: string;
    accentHex: string;
    bgHex: string;
  }
> = {
  1: {
    code: 'P1',
    label: 'P1 정규수업 (절대 고정)',
    shortLabel: '정규수업',
    description: '재배정 알고리즘이 절대 이동 불가 (locked)',
    badgeClass: 'bg-slate-800 text-white border-slate-800',
    cardClass: 'bg-slate-100 border-slate-400 text-slate-900',
    accentHex: '#1E293B',
    bgHex: '#F1F5F9',
  },
  2: {
    code: 'P2',
    label: 'P2 학사행사·공식시험',
    shortLabel: '학사행사',
    description: 'P1과 비충돌, P3·P4 대비 우선권 보유',
    badgeClass: 'bg-indigo-600 text-white border-indigo-600',
    cardClass: 'bg-indigo-50 border-indigo-300 text-indigo-950',
    accentHex: '#4F46E5',
    bgHex: '#EEF2FF',
  },
  3: {
    code: 'P3',
    label: 'P3 방과후·늘봄·동아리',
    shortLabel: '방과후/동아리',
    description: '동일 장비·수용인원 충족 대체 공간 우선 탐색',
    badgeClass: 'bg-teal-600 text-white border-teal-600',
    cardClass: 'bg-teal-50 border-teal-300 text-teal-950',
    accentHex: '#0D9488',
    bgHex: '#F0FDFA',
  },
  4: {
    code: 'P4',
    label: 'P4 외부기관·지역개방',
    shortLabel: '외부개방',
    description: '교내 빈 시간대 및 외부 개방 허용 공간에만 배정',
    badgeClass: 'bg-amber-600 text-white border-amber-600',
    cardClass: 'bg-amber-50 border-amber-300 text-amber-950',
    accentHex: '#D97706',
    bgHex: '#FFFBEB',
  },
};

export const EQUIPMENT_PRESETS: string[] = [
  '빔프로젝터',
  '전자칠판',
  'PC실습',
  '음향·마이크',
  '피아노',
  '실험대',
  '미술작업대',
  '체육시설',
  '무대조명',
  '화상회의',
  '냉난방',
];

export interface TimeSlotPreset {
  id: string;
  label: string;
  shortLabel: string;
  startMin: number;
  endMin: number;
  group: 'regular' | 'afterschool' | 'evening';
}

// 학교급별 표준 시정표 프리셋 (초40분 · 중45분 · 고50분 · 단축35분)
export const BELL_SCHEDULE_PRESETS: Record<
  Exclude<SchoolLevel, 'custom'>,
  { name: string; description: string; slots: TimeSlotPreset[] }
> = {
  elementary: {
    name: '초등학교 (40분 수업)',
    description: '1~6교시 40분 수업 + 늘봄/방과후 1~2부 + 야간 개방',
    slots: [
      { id: 'p1', label: '1교시 (09:00~09:40)', shortLabel: '1교시', startMin: 540, endMin: 580, group: 'regular' },
      { id: 'p2', label: '2교시 (09:50~10:30)', shortLabel: '2교시', startMin: 590, endMin: 630, group: 'regular' },
      { id: 'p3', label: '3교시 (10:40~11:20)', shortLabel: '3교시', startMin: 640, endMin: 680, group: 'regular' },
      { id: 'p4', label: '4교시 (11:30~12:10)', shortLabel: '4교시', startMin: 690, endMin: 730, group: 'regular' },
      { id: 'p5', label: '5교시 (13:00~13:40)', shortLabel: '5교시', startMin: 780, endMin: 820, group: 'regular' },
      { id: 'p6', label: '6교시 (13:50~14:30)', shortLabel: '6교시', startMin: 830, endMin: 870, group: 'regular' },
      { id: 'af1', label: '늘봄·방과후 1부 (14:40~15:40)', shortLabel: '늘봄1', startMin: 880, endMin: 940, group: 'afterschool' },
      { id: 'af2', label: '늘봄·방과후 2부 (15:50~16:50)', shortLabel: '늘봄2', startMin: 950, endMin: 1010, group: 'afterschool' },
      { id: 'af3', label: '늘봄 돌봄연장 (17:00~18:00)', shortLabel: '돌봄연장', startMin: 1020, endMin: 1080, group: 'afterschool' },
      { id: 'ev1', label: '야간 개방 (18:30~20:30)', shortLabel: '야간개방', startMin: 1110, endMin: 1230, group: 'evening' },
    ],
  },
  middle: {
    name: '중학교 (45분 수업)',
    description: '1~7교시 45분 수업 + 방과후 1~2부 + 야간 개방',
    slots: [
      { id: 'p1', label: '1교시 (08:50~09:35)', shortLabel: '1교시', startMin: 530, endMin: 575, group: 'regular' },
      { id: 'p2', label: '2교시 (09:45~10:30)', shortLabel: '2교시', startMin: 585, endMin: 630, group: 'regular' },
      { id: 'p3', label: '3교시 (10:40~11:25)', shortLabel: '3교시', startMin: 640, endMin: 685, group: 'regular' },
      { id: 'p4', label: '4교시 (11:35~12:20)', shortLabel: '4교시', startMin: 695, endMin: 740, group: 'regular' },
      { id: 'p5', label: '5교시 (13:15~14:00)', shortLabel: '5교시', startMin: 795, endMin: 840, group: 'regular' },
      { id: 'p6', label: '6교시 (14:10~14:55)', shortLabel: '6교시', startMin: 850, endMin: 895, group: 'regular' },
      { id: 'p7', label: '7교시 (15:05~15:50)', shortLabel: '7교시', startMin: 905, endMin: 950, group: 'regular' },
      { id: 'af1', label: '방과후 1부 (16:00~17:00)', shortLabel: '방과후1', startMin: 960, endMin: 1020, group: 'afterschool' },
      { id: 'af2', label: '방과후 2부 (17:05~18:05)', shortLabel: '방과후2', startMin: 1025, endMin: 1085, group: 'afterschool' },
      { id: 'ev1', label: '야간 개방 (18:30~20:30)', shortLabel: '야간개방', startMin: 1110, endMin: 1230, group: 'evening' },
    ],
  },
  high: {
    name: '고등학교 / 표준 (50분 수업)',
    description: '1~7교시 50분 수업 + 방과후 1~2부 + 야간 개방',
    slots: [
      { id: 'p1', label: '1교시 (09:00~09:50)', shortLabel: '1교시', startMin: 540, endMin: 590, group: 'regular' },
      { id: 'p2', label: '2교시 (10:00~10:50)', shortLabel: '2교시', startMin: 600, endMin: 650, group: 'regular' },
      { id: 'p3', label: '3교시 (11:00~11:50)', shortLabel: '3교시', startMin: 660, endMin: 710, group: 'regular' },
      { id: 'p4', label: '4교시 (12:00~12:50)', shortLabel: '4교시', startMin: 720, endMin: 770, group: 'regular' },
      { id: 'p5', label: '5교시 (13:40~14:30)', shortLabel: '5교시', startMin: 820, endMin: 870, group: 'regular' },
      { id: 'p6', label: '6교시 (14:40~15:30)', shortLabel: '6교시', startMin: 880, endMin: 930, group: 'regular' },
      { id: 'p7', label: '7교시 (15:40~16:30)', shortLabel: '7교시', startMin: 940, endMin: 990, group: 'regular' },
      { id: 'af1', label: '방과후 1부 (16:30~17:30)', shortLabel: '방과후1', startMin: 990, endMin: 1050, group: 'afterschool' },
      { id: 'af2', label: '방과후 2부 (17:30~18:30)', shortLabel: '방과후2', startMin: 1050, endMin: 1110, group: 'afterschool' },
      { id: 'ev1', label: '야간 개방 (18:30~20:30)', shortLabel: '야간개방', startMin: 1110, endMin: 1230, group: 'evening' },
    ],
  },
  shortened: {
    name: '단축수업 (35분 시정)',
    description: '학교 행사일·시험일 단축 35분 시정표',
    slots: [
      { id: 'p1', label: '1교시 (09:00~09:35)', shortLabel: '1교시', startMin: 540, endMin: 575, group: 'regular' },
      { id: 'p2', label: '2교시 (09:45~10:20)', shortLabel: '2교시', startMin: 585, endMin: 620, group: 'regular' },
      { id: 'p3', label: '3교시 (10:30~11:05)', shortLabel: '3교시', startMin: 630, endMin: 665, group: 'regular' },
      { id: 'p4', label: '4교시 (11:15~11:50)', shortLabel: '4교시', startMin: 675, endMin: 710, group: 'regular' },
      { id: 'p5', label: '5교시 (12:40~13:15)', shortLabel: '5교시', startMin: 760, endMin: 795, group: 'regular' },
      { id: 'p6', label: '6교시 (13:25~14:00)', shortLabel: '6교시', startMin: 805, endMin: 840, group: 'regular' },
      { id: 'p7', label: '7교시 (14:10~14:45)', shortLabel: '7교시', startMin: 850, endMin: 885, group: 'regular' },
      { id: 'af1', label: '방과후 1부 (15:00~16:00)', shortLabel: '방과후1', startMin: 900, endMin: 960, group: 'afterschool' },
      { id: 'af2', label: '방과후 2부 (16:10~17:10)', shortLabel: '방과후2', startMin: 970, endMin: 1030, group: 'afterschool' },
      { id: 'ev1', label: '야간 개방 (18:30~20:30)', shortLabel: '야간개방', startMin: 1110, endMin: 1230, group: 'evening' },
    ],
  },
};

// 하위 호환 기본 프리셋 (고등학교/표준 50분)
export const TIME_SLOT_PRESETS: TimeSlotPreset[] = BELL_SCHEDULE_PRESETS.high.slots;

export interface RoomSpec {
  id: string;
  name: string;
  location: string;
  category: RoomCategory;
  maxCapacity: number;
  equipment: string[];
  managerName: string;
  managerDept: string;
  contactExt: string;
  allowExternalOpen: boolean;
  usageRules: string[];
  turnaroundBufferMin?: number;
  noiseZone?: string;
  isQuietRoom?: boolean;
  weatherFallbackRoomIds?: string[];
  hourlyFeeWon?: number;
}

// Track 2: 이동식 공유 기자재 재고 풀
export interface SharedResource {
  id: string;
  name: string;
  totalUnits: number;
  managerDept: string;
  notes?: string;
}

export interface ResourceAllocation {
  resourceId: string;
  quantity: number;
}

// Track 3: 학사 블랙아웃(시험·공휴일) & 시설 공사 통제
export type BlockoutType = 'exam' | 'holiday' | 'maintenance';

export interface AcademicBlockout {
  id: string;
  title: string;
  type: BlockoutType;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  roomIds: string[] | 'all';
  blockedPriorities: PriorityLevel[];
  notes?: string;
}

// Track 5: 변경 감사 로그 (Audit Trail)
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action:
    | 'booking_add'
    | 'booking_edit'
    | 'booking_move'
    | 'booking_delete'
    | 'auto_resolve'
    | 'weather_fallback'
    | 'import'
    | 'request_approve'
    | 'request_reject'
    | 'settings_change'
    | 'semester_switch'
    | 'undo_redo';
  summary: string;
  affectedCount?: number;
}

export interface BookingItem {
  id: string;
  roomId: string;
  day: DayOfWeek;
  startMin: number;
  endMin: number;
  title: string;
  department: string;
  requester: string;
  priority: PriorityLevel;
  locked: boolean;
  attendees: number;
  requiredEquipment: string[];
  notes?: string;
  recurrence?: BookingRecurrence;
  specificDate?: string;
  exceptionDates?: string[];
  noiseLevel?: NoiseLevel;
  // Track 2: 이동식 공유 기자재 예약
  sharedResources?: ResourceAllocation[];
}

export type ConflictType =
  | 'time_overlap'
  | 'capacity_exceeded'
  | 'equipment_missing'
  | 'external_restricted'
  | 'invalid_room'
  | 'resource_shortage'
  | 'room_maintenance'
  | 'buffer_violation'
  | 'noise_interference'
  | 'teacher_double_booking';

export interface RoomConflict {
  id: string;
  type: ConflictType;
  severity: 'critical' | 'warning';
  roomId: string;
  day: DayOfWeek;
  bookingIds: string[];
  overlapRange?: {
    startMin: number;
    endMin: number;
  };
  missingEquipment?: string[];
  capacityDelta?: {
    attendees: number;
    maxCapacity: number;
  };
  resourceShortage?: {
    resourceId: string;
    resourceName: string;
    requested: number;
    totalUnits: number;
  };
  teacherName?: string;
  blockoutTitle?: string;
  summary: string;
}

export interface ResolutionSlotRef {
  roomId: string;
  roomName: string;
  day: DayOfWeek;
  startMin: number;
  endMin: number;
}

export interface ResolutionMove {
  bookingId: string;
  bookingTitle: string;
  department: string;
  requester: string;
  priority: PriorityLevel;
  from: ResolutionSlotRef;
  to: ResolutionSlotRef;
  reason: string;
  noticeText: string;
}

export interface ResolutionOption {
  id: 'optionRoomFirst' | 'optionTimeFirst';
  strategy: 'room_first' | 'time_first';
  label: string;
  description: string;
  moves: ResolutionMove[];
  resolvedBookings: BookingItem[];
  remainingConflicts: RoomConflict[];
  p1Intact: boolean;
  unresolvedBookingIds: string[];
  stats: {
    movedCount: number;
    roomChanges: number;
    timeChanges: number;
    totalShiftMinutes: number;
  };
}

export interface SolverConstraints {
  pinnedBookingIds?: string[];
  excludedDaysByBooking?: Record<string, DayOfWeek[]>;
  preferredRoomByBooking?: Record<string, string>;
  preferredDayByBooking?: Record<string, DayOfWeek>;
  blockedRoomIds?: string[];
}

export interface ResolutionPipelineResult {
  source: 'gemini_code_execution' | 'local_solver' | 'gemini_repaired';
  model?: string;
  interactionId?: string;
  optionRoomFirst: ResolutionOption;
  optionTimeFirst: ResolutionOption;
  pythonCode?: string;
  pythonOutput?: string;
  generatedAt: string;
  note?: string;
  refinementHistory?: string[];
}

export interface SemesterMeta {
  schoolName: string;
  semesterLabel: string;
  semesterStartDate: string; // YYYY-MM-DD (Monday of week 1)
  semesterEndDate: string;   // YYYY-MM-DD
  schoolLevel?: SchoolLevel;
  timeSlots?: TimeSlotPreset[];
}

export type BookingRequestStatus = 'pending' | 'approved' | 'rejected';

export interface BookingRequest {
  id: string;
  status: BookingRequestStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewNote?: string;
  booking: Omit<BookingItem, 'id' | 'locked'>;
  purpose: string;
}

export interface FirebaseSyncConfig {
  enabled: boolean;
  schoolCode: string;
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

// Track 4: 다학기 아카이브 & 명명 스냅샷
export interface SemesterWorkspaceRecord {
  id: string;
  name: string;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests: BookingRequest[];
  sharedResources: SharedResource[];
  blockouts: AcademicBlockout[];
  auditLogs: AuditLogEntry[];
  semesterMeta: SemesterMeta;
  updatedAt: string;
}

export interface NamedSnapshot {
  id: string;
  label: string;
  createdAt: string;
  semesterId: string;
  bookingCount: number;
  bookings: BookingItem[];
  rooms: RoomSpec[];
}

export function getActiveTimeSlots(meta?: SemesterMeta): TimeSlotPreset[] {
  if (meta?.timeSlots && meta.timeSlots.length > 0) {
    return meta.timeSlots;
  }
  return TIME_SLOT_PRESETS;
}

export function minutesToTime(min: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(min)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function timeToMinutes(timeStr: string): number {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 540;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function formatTimeRange(startMin: number, endMin: number): string {
  return `${minutesToTime(startMin)}~${minutesToTime(endMin)}`;
}

export function getDayOfWeekFromDateStr(dateStr: string): DayOfWeek | null {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const dow = d.getDay();
  const map: Record<number, DayOfWeek | null> = {
    0: null,
    1: 'mon',
    2: 'tue',
    3: 'wed',
    4: 'thu',
    5: 'fri',
    6: 'sat',
  };
  return map[dow] ?? null;
}

export function addDaysToDateStr(dateStr: string, offsetDays: number): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 시정표 변경 시 기존 예약의 교시 매핑을 새 시정표 시각으로 일괄 변환
 */
export function remapBookingsToNewBellSchedule(
  bookings: BookingItem[],
  oldSlots: TimeSlotPreset[],
  newSlots: TimeSlotPreset[],
): BookingItem[] {
  const newById = new Map(newSlots.map((s) => [s.id, s]));
  return bookings.map((b) => {
    const startMatch = oldSlots.find((s) => Math.abs(s.startMin - b.startMin) <= 5);
    const endMatch = oldSlots.find((s) => Math.abs(s.endMin - b.endMin) <= 5);
    if (startMatch && endMatch) {
      const nextStart = newById.get(startMatch.id);
      const nextEnd = newById.get(endMatch.id);
      if (nextStart && nextEnd && nextEnd.endMin > nextStart.startMin) {
        return {
          ...b,
          startMin: nextStart.startMin,
          endMin: nextEnd.endMin,
        };
      }
    }
    return b;
  });
}
