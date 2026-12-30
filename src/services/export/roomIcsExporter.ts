import {
  BookingItem,
  DayOfWeek,
  PRIORITY_META,
  RoomSpec,
  SemesterMeta,
} from '../../types/roomSync';
import { sanitizeFileName } from './roomSignHwpxBuilder';

const DAY_TO_ICS_BYDAY: Record<DayOfWeek, string> = {
  mon: 'MO',
  tue: 'TU',
  wed: 'WE',
  thu: 'TH',
  fri: 'FR',
  sat: 'SA',
};

const DAY_TO_OFFSET: Record<DayOfWeek, number> = {
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
};

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatDateLocal(date: Date, minutes: number): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mi = String(minutes % 60).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${mi}00`;
}

function formatUntilUtc(endDateStr: string): string {
  const clean = endDateStr.replace(/-/g, '');
  if (/^\d{8}$/.test(clean)) {
    return `${clean}T235959Z`;
  }
  return '20261231T235959Z';
}

function parseMondayBase(startDateStr: string): Date {
  const [y, m, d] = startDateStr.split('-').map(Number);
  const base = new Date(y || 2026, (m || 9) - 1, d || 1);
  // 월요일(1)로 정규화
  const dow = base.getDay();
  const diffToMon = dow === 0 ? 1 : 1 - dow;
  base.setDate(base.getDate() + diffToMon);
  return base;
}

/**
 * RFC 5545 규격 75바이트 라인 폴딩 (멀티바이트 UTF-8 안전 처리)
 */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = chunks.length === 0 ? 75 : 74;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) chunks.push(current);
  return chunks.join('\r\n ');
}

/**
 * 특정 특별실 또는 전체 특별실 주간 반복(.ics) 캘린더 생성
 */
export function buildRoomIcsCalendar(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  semesterMeta: SemesterMeta,
  targetRoomId?: string,
): { icsContent: string; fileName: string } {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const filteredBookings = targetRoomId
    ? bookings.filter((b) => b.roomId === targetRoomId)
    : bookings;

  const targetRoom = targetRoomId ? roomMap.get(targetRoomId) : undefined;
  const calName = targetRoom
    ? `${semesterMeta.schoolName} ${targetRoom.name} (${semesterMeta.semesterLabel})`
    : `${semesterMeta.schoolName} 전체 특별실 통합 대관 (${semesterMeta.semesterLabel})`;

  const mondayBase = parseMondayBase(semesterMeta.semesterStartDate);
  const untilUtc = formatUntilUtc(semesterMeta.semesterEndDate);
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RoomSync//School Facility Scheduler//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    'X-WR-TIMEZONE:Asia/Seoul',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const booking of filteredBookings) {
    const room = roomMap.get(booking.roomId);
    const eventDate = new Date(mondayBase);
    eventDate.setDate(mondayBase.getDate() + DAY_TO_OFFSET[booking.day]);

    const dtStart = formatDateLocal(eventDate, booking.startMin);
    const dtEnd = formatDateLocal(eventDate, booking.endMin);
    const priorityInfo = PRIORITY_META[booking.priority];

    const summary = `[${priorityInfo.code}] ${booking.title}${targetRoom ? '' : ` (${room?.name ?? booking.roomId})`}`;
    const descParts = [
      `우선순위: ${priorityInfo.label}`,
      `부서/담당: ${booking.department} ${booking.requester}`,
      `참여인원: ${booking.attendees}명`,
      booking.requiredEquipment.length > 0
        ? `필수장비: ${booking.requiredEquipment.join(', ')}`
        : '',
      booking.notes ? `비고: ${booking.notes}` : '',
    ].filter(Boolean);

    lines.push(
      'BEGIN:VEVENT',
      `UID:roomsync-${booking.id}@roomsync.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Asia/Seoul:${dtStart}`,
      `DTEND;TZID=Asia/Seoul:${dtEnd}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${DAY_TO_ICS_BYDAY[booking.day]};UNTIL=${untilUtc}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `LOCATION:${escapeIcsText(room ? `${room.name} (${room.location})` : booking.roomId)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
      `CATEGORIES:${escapeIcsText(priorityInfo.shortLabel)}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');

  const folded = lines.map(foldIcsLine).join('\r\n') + '\r\n';
  const fileName = targetRoom
    ? `${sanitizeFileName(targetRoom.name)}_${sanitizeFileName(semesterMeta.semesterLabel)}.ics`
    : `전체특별실_${sanitizeFileName(semesterMeta.semesterLabel)}.ics`;

  return { icsContent: folded, fileName };
}

export function downloadTextFile(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
