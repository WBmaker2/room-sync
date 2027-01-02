import JSZip from 'jszip';
import {
  BookingItem,
  BookingRequest,
  DAY_FULL_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PRIORITY_META,
  PriorityLevel,
  RoomSpec,
  SemesterMeta,
  TimeSlotPreset,
  formatTimeRange,
  getActiveTimeSlots,
} from '../../types/roomSync';

interface CompactApplyPortalPayload {
  v: 1;
  s: string; // schoolName
  l: string; // semesterLabel
  t: Array<[string, number, number]>; // [shortLabel, startMin, endMin]
  r: Array<[string, string, string, number, string[], 0 | 1]>; // [id, name, loc, cap, equip, allowExt]
  b: Array<[number, number, number, number, PriorityLevel, string]>; // [roomIdx, dayIdx, start, end, pri, title]
}

export interface DecodedApplyPortalSnapshot {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  semesterMeta: SemesterMeta;
  timeSlots: TimeSlotPreset[];
}

export interface RequestTicketDraft {
  purpose: string;
  booking: BookingRequest['booking'];
}

interface CompactRequestTicket {
  v: 1;
  r: string; // roomId
  d: number; // dayIdx
  s: number; // startMin
  e: number; // endMin
  p: PriorityLevel;
  t: string; // title
  dp: string; // department
  rq: string; // requester
  a: number; // attendees
  rc?: 0 | 1; // 1 = single_date
  dt?: string; // specificDate
  pr: string; // purpose
  ts?: number; // epoch seconds
}

export interface DecodedRequestTicket {
  fingerprint: string;
  ticketCode: string;
  draft: RequestTicketDraft;
  createdAt?: string;
}

export interface BulkTicketExtractionResult {
  tickets: DecodedRequestTicket[];
  duplicateCount: number;
  invalidCount: number;
}

const TICKET_PREFIX = 'RSREQ:v1:';

function uint8ToBase64Url(bytes: Uint8Array): string {
  let base64: string;
  if (typeof Buffer !== 'undefined') {
    base64 = Buffer.from(bytes).toString('base64');
  } else {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    base64 = btoa(binary);
  }
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8(token: string): Uint8Array {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(padded, 'base64'));
  }
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function utf8ToBase64Url(str: string): string {
  return uint8ToBase64Url(new TextEncoder().encode(str));
}

function base64UrlToUtf8(token: string): string {
  return new TextDecoder().decode(base64UrlToUint8(token));
}

export function getAppBaseUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://wbmaker2.github.io/room-sync/';
  }
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * 담당자 PC에서 전 교직원에게 배포할 무서버 신청 포털 스냅샷 인코딩 (#apply=...)
 */
export async function encodeApplyPortalPayload(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  semesterMeta: SemesterMeta,
): Promise<string> {
  const slots = getActiveTimeSlots(semesterMeta);
  const roomIndexMap = new Map(rooms.map((r, i) => [r.id, i]));

  const compact: CompactApplyPortalPayload = {
    v: 1,
    s: semesterMeta.schoolName,
    l: semesterMeta.semesterLabel,
    t: slots.map((s) => [s.shortLabel, s.startMin, s.endMin]),
    r: rooms.map((room) => [
      room.id,
      room.name,
      room.location,
      room.maxCapacity,
      room.equipment.slice(0, 6),
      room.allowExternalOpen ? 1 : 0,
    ]),
    b: bookings
      .filter((bk) => roomIndexMap.has(bk.roomId))
      .map((bk) => [
        roomIndexMap.get(bk.roomId) ?? 0,
        Math.max(0, DAY_ORDER.indexOf(bk.day)),
        bk.startMin,
        bk.endMin,
        bk.priority,
        bk.title.slice(0, 18),
      ]),
  };

  const zip = new JSZip();
  zip.file('a', JSON.stringify(compact));
  const compressed = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  return uint8ToBase64Url(compressed);
}

export async function buildTeacherApplyPortalUrl(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  semesterMeta: SemesterMeta,
  baseUrl?: string,
): Promise<string> {
  const token = await encodeApplyPortalPayload(rooms, bookings, semesterMeta);
  const base = baseUrl ?? getAppBaseUrl();
  return `${base}#apply=${token}`;
}

/**
 * URL 해시(#apply=...)에서 교직원 신청 포털 스냅샷 복원
 */
export async function decodeApplyPortalPayload(
  hashOrToken: string,
): Promise<DecodedApplyPortalSnapshot | null> {
  try {
    const raw = hashOrToken.trim();
    const token = raw.startsWith('#')
      ? new URLSearchParams(raw.slice(1)).get('apply') ?? ''
      : raw.startsWith('apply=')
        ? raw.slice(6)
        : raw;

    if (!token) return null;

    const bytes = base64UrlToUint8(token);
    const zip = await JSZip.loadAsync(bytes);
    const jsonStr = await zip.file('a')?.async('string');
    if (!jsonStr) return null;

    const parsed = JSON.parse(jsonStr) as CompactApplyPortalPayload;
    if (parsed.v !== 1 || !Array.isArray(parsed.r) || parsed.r.length === 0) return null;

    const timeSlots: TimeSlotPreset[] = parsed.t.map(([shortLabel, startMin, endMin], idx) => ({
      id: `apply-slot-${idx}`,
      label: shortLabel,
      shortLabel,
      startMin,
      endMin,
      group: startMin >= 1100 ? 'evening' : startMin >= 960 ? 'afterschool' : 'regular',
    }));

    const rooms: RoomSpec[] = parsed.r.map(([id, name, location, maxCapacity, equipment, ext]) => ({
      id,
      name,
      location,
      category: 'special',
      maxCapacity,
      equipment,
      managerName: '담당 교사',
      managerDept: '교무기획부',
      contactExt: '',
      allowExternalOpen: ext === 1,
      usageRules: [],
    }));

    const bookings: BookingItem[] = parsed.b
      .filter((tuple) => rooms[tuple[0]])
      .map((tuple, idx) => ({
        id: `apply-bk-${idx}`,
        roomId: rooms[tuple[0]].id,
        day: DAY_ORDER[tuple[1]] ?? 'mon',
        startMin: tuple[2],
        endMin: tuple[3],
        priority: tuple[4],
        locked: tuple[4] === 1,
        title: tuple[5],
        department: '',
        requester: '',
        attendees: 0,
        requiredEquipment: [],
      }));

    return {
      rooms,
      bookings,
      timeSlots,
      semesterMeta: {
        schoolName: parsed.s,
        semesterLabel: parsed.l,
        semesterStartDate: '2026-08-31',
        semesterEndDate: '2026-12-24',
        timeSlots,
      },
    };
  } catch {
    return null;
  }
}

export function buildRequestFingerprint(draft: RequestTicketDraft): string {
  const b = draft.booking;
  return [
    b.roomId,
    b.day,
    b.startMin,
    b.endMin,
    b.title.trim().toLowerCase(),
    b.requester.trim().toLowerCase(),
    b.specificDate ?? 'weekly',
  ].join('|');
}

/**
 * 단일 교직원 대관 신청서를 무서버 티켓(RSREQ:v1:...), 원클릭 접수 URL(#inbox-add=...), 메신저 전달 문구로 인코딩
 */
export function encodeRequestTicket(
  draft: RequestTicketDraft,
  options?: { roomName?: string; schoolName?: string; baseUrl?: string },
): {
  ticketCode: string;
  inboxUrl: string;
  messengerText: string;
  fingerprint: string;
} {
  const b = draft.booking;
  const compact: CompactRequestTicket = {
    v: 1,
    r: b.roomId,
    d: Math.max(0, DAY_ORDER.indexOf(b.day)),
    s: b.startMin,
    e: b.endMin,
    p: b.priority,
    t: b.title.trim().slice(0, 60),
    dp: b.department.trim().slice(0, 30),
    rq: b.requester.trim().slice(0, 20),
    a: Math.max(1, Math.round(b.attendees)),
    rc: b.recurrence === 'single_date' ? 1 : 0,
    dt: b.recurrence === 'single_date' ? b.specificDate : undefined,
    pr: draft.purpose.trim().slice(0, 120),
    ts: Math.floor(Date.now() / 1000),
  };

  const token = utf8ToBase64Url(JSON.stringify(compact));
  const ticketCode = `${TICKET_PREFIX}${token}`;
  const base = options?.baseUrl ?? getAppBaseUrl();
  const inboxUrl = `${base}#inbox-add=${token}`;

  const roomLabel = options?.roomName || b.roomId;
  const dayLabel = DAY_FULL_LABELS[b.day];
  const datePart = b.recurrence === 'single_date' && b.specificDate ? ` (${b.specificDate} 1회성)` : ' (매주 반복)';
  const priorityLabel = `${PRIORITY_META[b.priority].code} ${PRIORITY_META[b.priority].shortLabel}`;

  const messengerText = [
    `[RoomSync 특별실 대관 신청] ${options?.schoolName ? `${options.schoolName} · ` : ''}${roomLabel}`,
    `- 일시: ${dayLabel} ${formatTimeRange(b.startMin, b.endMin)}${datePart}`,
    `- 일정: [${priorityLabel}] ${b.title.trim()} (${b.attendees}명)`,
    `- 신청: ${b.department.trim()} ${b.requester.trim()}`,
    draft.purpose.trim() ? `- 사유: ${draft.purpose.trim()}` : null,
    `- 신청 티켓: ${ticketCode}`,
    `- 담당자 1클릭 접수: ${inboxUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    ticketCode,
    inboxUrl,
    messengerText,
    fingerprint: buildRequestFingerprint(draft),
  };
}

/**
 * 단일 티켓 코드(RSREQ:v1:...) 또는 접수 링크(#inbox-add=...) 디코딩
 */
export function decodeRequestTicket(rawInput: string): DecodedRequestTicket | null {
  try {
    const trimmed = rawInput.trim();
    let token = '';

    if (trimmed.startsWith(TICKET_PREFIX)) {
      token = trimmed.slice(TICKET_PREFIX.length);
    } else if (trimmed.includes('#inbox-add=')) {
      const hashPart = trimmed.slice(trimmed.indexOf('#') + 1);
      token = new URLSearchParams(hashPart).get('inbox-add') ?? '';
    } else if (trimmed.startsWith('inbox-add=')) {
      token = trimmed.slice('inbox-add='.length);
    } else {
      token = trimmed;
    }

    token = token.replace(/[^A-Za-z0-9_-]/g, '');
    if (!token || token.length < 16) return null;

    const jsonStr = base64UrlToUtf8(token);
    const parsed = JSON.parse(jsonStr) as CompactRequestTicket;
    if (
      parsed.v !== 1 ||
      typeof parsed.r !== 'string' ||
      typeof parsed.t !== 'string' ||
      typeof parsed.s !== 'number' ||
      typeof parsed.e !== 'number'
    ) {
      return null;
    }

    const day: DayOfWeek = DAY_ORDER[parsed.d] ?? 'mon';
    const priority: PriorityLevel = [1, 2, 3, 4].includes(parsed.p) ? parsed.p : 3;
    const draft: RequestTicketDraft = {
      purpose: parsed.pr || `${parsed.t} 대관 신청`,
      booking: {
        roomId: parsed.r,
        day,
        startMin: parsed.s,
        endMin: Math.max(parsed.s + 20, parsed.e),
        title: parsed.t,
        department: parsed.dp || '교무기획부',
        requester: parsed.rq || '신청 교사',
        priority,
        attendees: Math.max(1, Number(parsed.a) || 20),
        requiredEquipment: [],
        recurrence: parsed.rc === 1 ? 'single_date' : 'weekly',
        specificDate: parsed.rc === 1 ? parsed.dt : undefined,
      },
    };

    return {
      fingerprint: buildRequestFingerprint(draft),
      ticketCode: `${TICKET_PREFIX}${token}`,
      draft,
      createdAt: parsed.ts ? new Date(parsed.ts * 1000).toISOString() : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * 메신저 대화·이메일 원문에서 여러 개의 RSREQ:v1:... 티켓 및 #inbox-add=... 링크를 일괄 추출 및 중복 제거
 */
export function extractRequestTicketsFromText(
  bulkText: string,
  existingFingerprints?: Set<string>,
): BulkTicketExtractionResult {
  const tokenList: string[] = [];
  const rsreqTokens = new Set<string>();

  const ticketRegex = /RSREQ:v1:([A-Za-z0-9_-]{16,})/g;
  for (const m of bulkText.matchAll(ticketRegex)) {
    if (m[1]) {
      tokenList.push(m[1]);
      rsreqTokens.add(m[1]);
    }
  }

  const urlRegex = /#inbox-add=([A-Za-z0-9_-]{16,})/g;
  for (const m of bulkText.matchAll(urlRegex)) {
    // 같은 메시지에 RSREQ 코드와 동반 URL이 함께 있으면 1건으로 취급
    if (m[1] && !rsreqTokens.has(m[1])) {
      tokenList.push(m[1]);
    }
  }

  const seenFingerprints = new Set<string>(existingFingerprints ?? []);
  const tickets: DecodedRequestTicket[] = [];
  let duplicateCount = 0;
  let invalidCount = 0;

  for (const token of tokenList) {
    const decoded = decodeRequestTicket(`${TICKET_PREFIX}${token}`);
    if (!decoded) {
      invalidCount++;
      continue;
    }
    if (seenFingerprints.has(decoded.fingerprint)) {
      duplicateCount++;
      continue;
    }
    seenFingerprints.add(decoded.fingerprint);
    tickets.push(decoded);
  }

  return { tickets, duplicateCount, invalidCount };
}
