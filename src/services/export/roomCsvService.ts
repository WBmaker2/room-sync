import Papa from 'papaparse';
import {
  BookingItem,
  DAY_LABELS,
  DayOfWeek,
  PriorityLevel,
  RoomSpec,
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

export function parseBookingsFromCsv(
  csvText: string,
  rooms: RoomSpec[],
): CsvImportResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const roomById = new Map(rooms.map((r) => [r.id.toLowerCase(), r]));
  const roomByName = new Map(rooms.map((r) => [r.name.trim(), r]));

  const bookings: BookingItem[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;

  parsed.data.forEach((row, idx) => {
    const rawRoom = (row['공간명'] || row['공간ID'] || row['room'] || row['roomId'] || '').trim();
    const rawDay = (row['요일'] || row['day'] || '').trim().toLowerCase();
    const rawStart = (row['시작시각'] || row['start'] || '').trim();
    const rawEnd = (row['종료시각'] || row['end'] || '').trim();
    const rawTitle = (row['일정명'] || row['수업명'] || row['title'] || '').trim();

    if (!rawRoom || !rawDay || !rawTitle) {
      skippedRows++;
      return;
    }

    const room =
      roomByName.get(rawRoom) ??
      roomById.get(rawRoom.toLowerCase()) ??
      rooms.find((r) => r.name.includes(rawRoom) || rawRoom.includes(r.name));

    const day = REVERSE_DAY_MAP[rawDay];
    if (!room || !day) {
      skippedRows++;
      warnings.push(`${idx + 2}행: 알 수 없는 공간(${rawRoom}) 또는 요일(${rawDay})을 건너뛰었습니다.`);
      return;
    }

    const startMin = timeToMinutes(rawStart || '09:00');
    const endMin = Math.max(startMin + 30, timeToMinutes(rawEnd || '09:50'));

    const rawPriority = (row['우선순위'] || row['priority'] || '3').replace(/[^1-4]/g, '');
    const priority = (Number(rawPriority) || 3) as PriorityLevel;

    const attendees = Math.max(1, Number(row['참여인원'] || row['attendees'] || 28) || 28);
    const rawEquip = (row['필수장비'] || row['equipment'] || '').trim();
    const requiredEquipment = rawEquip
      ? rawEquip
          .split(/[|,;/]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    bookings.push({
      id: (row['예약ID'] || `csv-${Date.now()}-${idx}`).trim(),
      roomId: room.id,
      day,
      startMin,
      endMin,
      title: rawTitle,
      department: (row['담당부서'] || row['department'] || '교무기획부').trim(),
      requester: (row['담당자'] || row['requester'] || '담당 교사').trim(),
      priority,
      locked: priority === 1,
      attendees,
      requiredEquipment,
      notes: (row['비고'] || row['notes'] || '').trim() || undefined,
    });
  });

  return { bookings, skippedRows, warnings };
}
