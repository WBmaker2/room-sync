import Papa from 'papaparse';
import {
  BookingItem,
  DAY_LABELS,
  DayOfWeek,
  PriorityLevel,
  RoomSpec,
  TIME_SLOT_PRESETS,
  TimeSlotPreset,
  minutesToTime,
  timeToMinutes,
} from '../../types/roomSync';

const REVERSE_DAY_MAP: Record<string, DayOfWeek> = {
  월: 'mon',
  월요일: 'mon',
  mon: 'mon',
  화: 'tue',
  화요일: 'tue',
  tue: 'tue',
  수: 'wed',
  수요일: 'wed',
  wed: 'wed',
  목: 'thu',
  목요일: 'thu',
  thu: 'thu',
  금: 'fri',
  금요일: 'fri',
  fri: 'fri',
  토: 'sat',
  토요일: 'sat',
  sat: 'sat',
};

export interface CsvImportResult {
  bookings: BookingItem[];
  skippedRows: number;
  warnings: string[];
}

export interface CsvColumnMapping {
  room: string;
  day: string;
  period: string;     // 컴시간/나이스 '교시' 컬럼 (있으면 시작/종료 자동 매핑)
  startTime: string;
  endTime: string;
  title: string;
  priority: string;
  department: string;
  requester: string;
  attendees: string;
  equipment: string;
  notes: string;
}

export interface ParsedCsvPreview {
  headers: string[];
  rows: Record<string, string>[];
  detectedPreset: 'roomsync' | 'comcigan' | 'neis' | 'custom';
  suggestedMapping: CsvColumnMapping;
}

export function exportBookingsToCsv(rooms: RoomSpec[], bookings: BookingItem[]): string {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const rows = bookings.map((b) => ({
    예약ID: b.id,
    공간명: roomMap.get(b.roomId)?.name ?? b.roomId,
    요일: DAY_LABELS[b.day],
    시작시각: minutesToTime(b.startMin),
    종료시각: minutesToTime(b.endMin),
    우선순위: `P${b.priority}`,
    일정명: b.title,
    담당부서: b.department,
    담당자: b.requester,
    참여인원: b.attendees,
    필수장비: b.requiredEquipment.join('|'),
    비고: b.notes ?? '',
  }));

  return '\uFEFF' + Papa.unparse(rows);
}

function findMatchingHeader(headers: string[], candidates: string[]): string {
  for (const cand of candidates) {
    const exact = headers.find((h) => h.trim().toLowerCase() === cand.toLowerCase());
    if (exact) return exact;
  }
  for (const cand of candidates) {
    const partial = headers.find((h) => h.trim().toLowerCase().includes(cand.toLowerCase()));
    if (partial) return partial;
  }
  return '';
}

/**
 * 컴시간알리미 / 나이스(NEIS) / RoomSync / 구글 시트 CSV 헤더 자동 감지
 */
export function inspectCsvForMapping(csvText: string): ParsedCsvPreview {
  const parsed = Papa.parse<Record<string, string>>(csvText.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: true,
  });

  const headers = (parsed.meta.fields ?? []).map((h) => h.trim()).filter(Boolean);
  const rows = parsed.data;

  const suggestedMapping: CsvColumnMapping = {
    room: findMatchingHeader(headers, ['공간명', '특별실', '강의실', '실명', '장소', 'room', 'roomId']),
    day: findMatchingHeader(headers, ['요일', 'day', '주차요일']),
    period: findMatchingHeader(headers, ['교시', '시간대', 'period', '차시']),
    startTime: findMatchingHeader(headers, ['시작시각', '시작시간', '시작', 'start']),
    endTime: findMatchingHeader(headers, ['종료시각', '종료시간', '종료', 'end']),
    title: findMatchingHeader(headers, ['일정명', '과목명', '과목', '수업명', '행사명', '활동명', 'title']),
    priority: findMatchingHeader(headers, ['우선순위', '구분', '유형', 'priority']),
    department: findMatchingHeader(headers, ['담당부서', '부서', '학년반', '학급', 'department']),
    requester: findMatchingHeader(headers, ['담당자', '교사명', '교사', '성명', '신청자', 'requester']),
    attendees: findMatchingHeader(headers, ['참여인원', '인원', '학생수', 'attendees']),
    equipment: findMatchingHeader(headers, ['필수장비', '장비', '기자재', 'equipment']),
    notes: findMatchingHeader(headers, ['비고', '메모', '특이사항', 'notes']),
  };

  let detectedPreset: ParsedCsvPreview['detectedPreset'] = 'custom';
  if (headers.includes('예약ID') && headers.includes('시작시각')) {
    detectedPreset = 'roomsync';
  } else if (suggestedMapping.period && (headers.some((h) => h.includes('교사')) || headers.some((h) => h.includes('과목')))) {
    detectedPreset = headers.some((h) => h.includes('학급') || h.includes('학년반')) ? 'comcigan' : 'neis';
  }

  return {
    headers,
    rows,
    detectedPreset,
    suggestedMapping,
  };
}

function resolvePeriodToMinutes(
  rawPeriod: string,
  timeSlots: TimeSlotPreset[] = TIME_SLOT_PRESETS,
): { startMin: number; endMin: number } | null {
  const clean = rawPeriod.trim();
  if (!clean) return null;

  const regularSlots = timeSlots.filter((s) => s.group === 'regular');
  const afterSlots = timeSlots.filter((s) => s.group === 'afterschool');
  const eveningSlots = timeSlots.filter((s) => s.group === 'evening');

  // 예: "1", "1교시", "3~4교시" (연강 지원!)
  const rangeMatch = clean.match(/([1-9])\s*[~\-]\s*([1-9])/);
  if (rangeMatch) {
    const startIdx = Number(rangeMatch[1]) - 1;
    const endIdx = Number(rangeMatch[2]) - 1;
    const s = regularSlots[startIdx] ?? timeSlots[startIdx];
    const e = regularSlots[endIdx] ?? timeSlots[endIdx];
    if (s && e && e.endMin > s.startMin) {
      return { startMin: s.startMin, endMin: e.endMin };
    }
  }

  const singleMatch = clean.match(/^([1-9])\s*교시?$/);
  if (singleMatch) {
    const idx = Number(singleMatch[1]) - 1;
    const preset = regularSlots[idx] ?? timeSlots[idx];
    if (preset) return { startMin: preset.startMin, endMin: preset.endMin };
  }

  if (/방과후\s*2|늘봄\s*2/.test(clean) && afterSlots[1]) {
    return { startMin: afterSlots[1].startMin, endMin: afterSlots[1].endMin };
  }
  if (/방과후|늘봄/.test(clean) && afterSlots[0]) {
    return { startMin: afterSlots[0].startMin, endMin: afterSlots[0].endMin };
  }
  if (/야간|저녁/.test(clean) && eveningSlots[0]) {
    return { startMin: eveningSlots[0].startMin, endMin: eveningSlots[0].endMin };
  }

  const hhmmRange = clean.match(/(\d{1,2}:\d{2})\s*[~\-]\s*(\d{1,2}:\d{2})/);
  if (hhmmRange) {
    return { startMin: timeToMinutes(hhmmRange[1]), endMin: timeToMinutes(hhmmRange[2]) };
  }

  return null;
}

export function parseBookingsWithColumnMapping(
  rows: Record<string, string>[],
  mapping: CsvColumnMapping,
  rooms: RoomSpec[],
  defaultPriority: PriorityLevel = 1,
  timeSlots: TimeSlotPreset[] = TIME_SLOT_PRESETS,
): CsvImportResult {
  const roomById = new Map(rooms.map((r) => [r.id.toLowerCase(), r]));
  const roomByName = new Map(rooms.map((r) => [r.name.trim(), r]));

  const bookings: BookingItem[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;

  rows.forEach((row, idx) => {
    const rawRoom = (mapping.room ? row[mapping.room] : '')?.trim() ?? '';
    const rawDay = (mapping.day ? row[mapping.day] : '')?.trim().toLowerCase() ?? '';
    const rawTitle = (mapping.title ? row[mapping.title] : '')?.trim() ?? '';

    if (!rawRoom || !rawDay || !rawTitle) {
      skippedRows++;
      return;
    }

    const room =
      roomByName.get(rawRoom) ??
      roomById.get(rawRoom.toLowerCase()) ??
      rooms.find((r) => r.name.includes(rawRoom) || rawRoom.includes(r.name.replace(/\(.*\)/, '')));

    const day = REVERSE_DAY_MAP[rawDay];
    if (!room || !day) {
      skippedRows++;
      warnings.push(`${idx + 2}행: 알 수 없는 공간(${rawRoom}) 또는 요일(${rawDay})을 건너뛰었습니다.`);
      return;
    }

    let startMin = 540;
    let endMin = 590;

    const rawStart = mapping.startTime ? (row[mapping.startTime] ?? '').trim() : '';
    const rawEnd = mapping.endTime ? (row[mapping.endTime] ?? '').trim() : '';
    const rawPeriod = mapping.period ? (row[mapping.period] ?? '').trim() : '';

    if (rawStart && rawEnd) {
      startMin = timeToMinutes(rawStart);
      endMin = Math.max(startMin + 30, timeToMinutes(rawEnd));
    } else if (rawPeriod) {
      const resolved = resolvePeriodToMinutes(rawPeriod, timeSlots);
      if (resolved) {
        startMin = resolved.startMin;
        endMin = resolved.endMin;
      }
    }

    const rawPriorityStr = mapping.priority ? (row[mapping.priority] ?? '').trim() : '';
    let priority: PriorityLevel = defaultPriority;
    if (/P?1|정규|수업/.test(rawPriorityStr)) priority = 1;
    else if (/P?2|행사|시험|특강/.test(rawPriorityStr)) priority = 2;
    else if (/P?3|방과후|늘봄|동아리/.test(rawPriorityStr)) priority = 3;
    else if (/P?4|외부|개방|지역/.test(rawPriorityStr)) priority = 4;

    const rawAttendees = mapping.attendees ? (row[mapping.attendees] ?? '').trim() : '';
    const attendees = Math.max(1, Number(rawAttendees.replace(/[^0-9]/g, '')) || 28);

    const rawEquip = mapping.equipment ? (row[mapping.equipment] ?? '').trim() : '';
    const requiredEquipment = rawEquip
      ? rawEquip
          .split(/[|,;/]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const department =
      (mapping.department ? (row[mapping.department] ?? '').trim() : '') || '교무기획부';
    const requester =
      (mapping.requester ? (row[mapping.requester] ?? '').trim() : '') || '담당 교사';
    const notes =
      (mapping.notes ? (row[mapping.notes] ?? '').trim() : '') || undefined;

    bookings.push({
      id: (row['예약ID'] || `csv-${Date.now()}-${idx}`).trim(),
      roomId: room.id,
      day,
      startMin,
      endMin,
      title: rawTitle,
      department,
      requester,
      priority,
      locked: priority === 1,
      attendees,
      requiredEquipment,
      notes,
      recurrence: 'weekly',
    });
  });

  return { bookings, skippedRows, warnings };
}

export function parseBookingsFromCsv(
  csvText: string,
  rooms: RoomSpec[],
): CsvImportResult {
  const preview = inspectCsvForMapping(csvText);
  return parseBookingsWithColumnMapping(
    preview.rows,
    preview.suggestedMapping,
    rooms,
    3,
  );
}

export const SAMPLE_COMCIGAN_CSV = `특별실,요일,교시,과목명,학년반,교사명,학생수
AI정보실,월,3교시,정보(코딩실습),1-4반,김서준,28
과학실1,수,3~4교시,물리탐구 연강실험,2-2반,이현아,29
시청각실,금,6교시,2학년 진로특강,진로진학부,정유진,95`;
