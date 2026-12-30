import JSZip from 'jszip';
import {
  BookingItem,
  DAY_ORDER,
  PriorityLevel,
  RoomSpec,
  SemesterMeta,
  TimeSlotPreset,
  getActiveTimeSlots,
} from '../../types/roomSync';

interface CompactQrPayload {
  v: 1;
  s: string; // schoolName
  l: string; // semesterLabel
  r: {
    id: string;
    n: string;
    loc: string;
    cap: number;
    eq: string[];
    mg: string;
    dp: string;
    ex: string;
    rl: string[];
  };
  t: Array<[string, number, number]>; // [shortLabel, startMin, endMin]
  b: Array<[number, number, number, PriorityLevel, string, string, string, number]>;
}

export interface DecodedQrRoomSnapshot {
  room: RoomSpec;
  bookings: BookingItem[];
  semesterMeta: SemesterMeta;
}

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

/**
 * 백엔드 없이 QR 코드 URL 해시(#d=...)에 특정 특별실 최신 시간표를 초경량 압축 인코딩
 */
export async function encodeRoomQrPayload(
  room: RoomSpec,
  roomBookings: BookingItem[],
  semesterMeta: SemesterMeta,
): Promise<string> {
  const slots = getActiveTimeSlots(semesterMeta);
  const compact: CompactQrPayload = {
    v: 1,
    s: semesterMeta.schoolName,
    l: semesterMeta.semesterLabel,
    r: {
      id: room.id,
      n: room.name,
      loc: room.location,
      cap: room.maxCapacity,
      eq: room.equipment.slice(0, 6),
      mg: room.managerName,
      dp: room.managerDept,
      ex: room.contactExt,
      rl: room.usageRules.slice(0, 3),
    },
    t: slots.map((s) => [s.shortLabel, s.startMin, s.endMin]),
    b: roomBookings.map((b) => [
      Math.max(0, DAY_ORDER.indexOf(b.day)),
      b.startMin,
      b.endMin,
      b.priority,
      b.title.slice(0, 26),
      b.department.slice(0, 12),
      b.requester.slice(0, 10),
      b.attendees,
    ]),
  };

  const zip = new JSZip();
  zip.file('p', JSON.stringify(compact));
  const compressed = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  return uint8ToBase64Url(compressed);
}

/**
 * QR URL 해시(#d=...)에서 특별실 실시간 시간표 복원
 */
export async function decodeRoomQrPayload(
  hashOrToken: string,
): Promise<DecodedQrRoomSnapshot | null> {
  try {
    const raw = hashOrToken.trim();
    const token = raw.startsWith('#')
      ? new URLSearchParams(raw.slice(1)).get('d') ?? ''
      : raw.startsWith('d=')
        ? raw.slice(2)
        : raw;

    if (!token) return null;

    const bytes = base64UrlToUint8(token);
    const zip = await JSZip.loadAsync(bytes);
    const jsonStr = await zip.file('p')?.async('string');
    if (!jsonStr) return null;

    const parsed = JSON.parse(jsonStr) as CompactQrPayload;
    if (parsed.v !== 1 || !parsed.r) return null;

    const timeSlots: TimeSlotPreset[] = parsed.t.map(([shortLabel, startMin, endMin], idx) => ({
      id: `slot-${idx}`,
      label: shortLabel,
      shortLabel,
      startMin,
      endMin,
      group: startMin >= 1100 ? 'evening' : startMin >= 960 ? 'afterschool' : 'regular',
    }));

    const room: RoomSpec = {
      id: parsed.r.id,
      name: parsed.r.n,
      location: parsed.r.loc,
      category: 'special',
      maxCapacity: parsed.r.cap,
      equipment: parsed.r.eq,
      managerName: parsed.r.mg,
      managerDept: parsed.r.dp,
      contactExt: parsed.r.ex,
      allowExternalOpen: true,
      usageRules: parsed.r.rl,
    };

    const bookings: BookingItem[] = parsed.b.map((tuple, idx) => ({
      id: `qr-bk-${idx}`,
      roomId: room.id,
      day: DAY_ORDER[tuple[0]] ?? 'mon',
      startMin: tuple[1],
      endMin: tuple[2],
      priority: tuple[3],
      locked: tuple[3] === 1,
      title: tuple[4],
      department: tuple[5],
      requester: tuple[6],
      attendees: tuple[7],
      requiredEquipment: [],
    }));

    return {
      room,
      bookings,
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
