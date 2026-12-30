import JSZip from 'jszip';
import QRCode from 'qrcode';
import { BookingItem, RoomSpec, SemesterMeta } from '../../types/roomSync';
import { buildContainerXml, buildManifestXml, buildVersionXml } from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import { buildSignSectionXml } from './templates/signSectionXml';
import { encodeRoomQrPayload } from './qrPayloadCodec';

export const HWPX_MIMETYPE = 'application/hwp+zip';

export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
}

export function buildRoomQrUrl(roomId: string, baseUrl?: string): string {
  const originBase =
    baseUrl ??
    (typeof window !== 'undefined' && window.location?.origin?.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://wbmaker2.github.io/room-sync/');
  const url = new URL(originBase);
  url.searchParams.set('view', 'readonly');
  url.searchParams.set('room', roomId);
  return url.toString();
}

/**
 * 무서버 압축 QR URL 생성 (#d=<compressed_room_snapshot>)
 * 백엔드 없이도 스마트폰으로 스캔하면 해당 학교·특별실의 실제 최신 시간표가 그대로 열림
 */
export async function buildServerlessRoomQrUrl(
  room: RoomSpec,
  roomBookings: BookingItem[],
  semesterMeta: SemesterMeta,
  baseUrl?: string,
): Promise<string> {
  const base = buildRoomQrUrl(room.id, baseUrl);
  try {
    const token = await encodeRoomQrPayload(room, roomBookings, semesterMeta);
    // QR 버전 용량 안전 한도(약 2200자) 이내일 때 해시 페이로드 포함
    if (base.length + token.length + 3 <= 2200) {
      return `${base}#d=${token}`;
    }
  } catch {
    // fallback to plain url
  }
  return base;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function generateRoomQrDataUrl(
  roomOrId: RoomSpec | string,
  options?: {
    roomBookings?: BookingItem[];
    semesterMeta?: SemesterMeta;
    baseUrl?: string;
  },
): Promise<{ dataUrl: string; targetUrl: string }> {
  let targetUrl: string;
  if (typeof roomOrId === 'string') {
    targetUrl = buildRoomQrUrl(roomOrId, options?.baseUrl);
  } else if (options?.roomBookings && options?.semesterMeta) {
    targetUrl = await buildServerlessRoomQrUrl(
      roomOrId,
      options.roomBookings,
      options.semesterMeta,
      options.baseUrl,
    );
  } else {
    targetUrl = buildRoomQrUrl(roomOrId.id, options?.baseUrl);
  }

  const dataUrl = await QRCode.toDataURL(targetUrl, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: 'L',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  return { dataUrl, targetUrl };
}

/**
 * 단일 특별실 문 앞 부착용 A4 가로 주간 시간표 .hwpx 바이너리 생성
 * - OWPML 규격: 'mimetype' 최우선(첫 엔트리) + 무압축(STORE)
 * - v3.0: 학교급별 동적 시정표 + 연강 rowSpan 병합 + 무서버 실데이터 압축 QR(BinData/qr.png)
 */
export async function buildRoomSignHwpx(
  room: RoomSpec,
  allBookings: BookingItem[],
  semesterMeta: SemesterMeta,
  options?: { includeQr?: boolean; baseUrl?: string },
): Promise<Uint8Array> {
  const includeQr = options?.includeQr ?? true;
  const roomBookings = allBookings.filter((b) => b.roomId === room.id);
  const zip = new JSZip();

  // 1. mimetype 최우선, 무압축(STORE)
  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });

  // 2. OCF & OWPML 메타/본문 XML
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });

  let qrEmbedded = false;
  if (includeQr) {
    try {
      const { dataUrl } = await generateRoomQrDataUrl(room, {
        roomBookings,
        semesterMeta,
        baseUrl: options?.baseUrl,
      });
      const qrBytes = dataUrlToUint8Array(dataUrl);
      zip.file('BinData/qr.png', qrBytes, { compression: 'STORE' });
      qrEmbedded = true;
    } catch {
      qrEmbedded = false;
    }
  }

  zip.file(
    'Contents/content.hpf',
    buildContentHpf(
      `${room.name} 주간 통합 사용 시간표 (${semesterMeta.semesterLabel})`,
      'RoomSync',
      qrEmbedded,
    ),
    { compression: 'DEFLATE' },
  );
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file(
    'Contents/section0.xml',
    buildSignSectionXml(room, roomBookings, semesterMeta, {
      includeQrImage: qrEmbedded,
      qrCaption: '실시간 QR조회',
    }),
    { compression: 'DEFLATE' },
  );

  return zip.generateAsync({
    type: 'uint8array',
    mimeType: HWPX_MIMETYPE,
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function buildAllRoomsHwpxZip(
  rooms: RoomSpec[],
  allBookings: BookingItem[],
  semesterMeta: SemesterMeta,
  options?: { includeQr?: boolean; baseUrl?: string },
): Promise<{ zipBytes: Uint8Array; fileNames: string[] }> {
  const bundleZip = new JSZip();
  const fileNames: string[] = [];

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const hwpxBytes = await buildRoomSignHwpx(room, allBookings, semesterMeta, options);
    const fileName = `${String(i + 1).padStart(2, '0')}_${sanitizeFileName(room.name)}_${sanitizeFileName(semesterMeta.semesterLabel)}_주간시간표.hwpx`;
    fileNames.push(fileName);
    bundleZip.file(fileName, hwpxBytes, { compression: 'STORE' });
  }

  const zipBytes = await bundleZip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
  });

  return { zipBytes, fileNames };
}

export function triggerBinaryDownload(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
