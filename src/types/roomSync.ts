export type PriorityLevel = 1 | 2 | 3 | 4;

export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export type RoomCategory = 'special' | 'hall' | 'outdoor' | 'multipurpose';

export type BookingRecurrence = 'weekly' | 'single_date';

export type NoiseLevel = 'quiet' | 'normal' | 'loud';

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

export const TIME_SLOT_PRESETS: TimeSlotPreset[] = [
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
];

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
  // v1.1+ 확장 운영 속성
  turnaroundBufferMin?: number;       // 행사/실험 전후 세팅·정리 권장 버퍼(분)
  noiseZone?: string;                 // 인접 소음 구역 ID (예: 'arts-wing', 'main-hall')
  isQuietRoom?: boolean;              // 정숙 필요 공간 여부
  weatherFallbackRoomIds?: string[];  // 우천·미세먼지 시 우선 대체 실내 공간 ID 목록
  hourlyFeeWon?: number;              // 외부 개방 시간당 기준 사용료(원)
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
  // v1.1+ 확장 일정 속성
  recurrence?: BookingRecurrence;     // 'weekly'(기본) | 'single_date'(특정일 단발)
  specificDate?: string;              // YYYY-MM-DD (single_date일 때)
  exceptionDates?: string[];          // YYYY-MM-DD[] (공휴일/시험기간 제외일)
  noiseLevel?: NoiseLevel;            // 'quiet' | 'normal' | 'loud'
}

export type ConflictType =
  | 'time_overlap'
  | 'capacity_exceeded'
  | 'equipment_missing'
  | 'external_restricted'
  | 'invalid_room'
  | 'buffer_violation'
  | 'noise_interference';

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
}

// Phase C: 교직원 대관 신청 및 관리자 승인 워크플로우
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

// Phase C: 선택적 Firebase 실시간 협업 설정
export interface FirebaseSyncConfig {
  enabled: boolean;
  schoolCode: string;
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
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
  const dow = d.getDay(); // 0=Sun..6=Sat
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
