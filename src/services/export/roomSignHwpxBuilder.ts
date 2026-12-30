import JSZip from 'jszip';
import QRCode from 'qrcode';
import { BookingItem, RoomSpec, SemesterMeta } from '../../types/roomSync';
import { buildContainerXml, buildManifestXml, buildVersionXml } from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import { buildSignSectionXml } from './templates/signSectionXml';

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

export async function generateRoomQrDataUrl(roomId: string, baseUrl?: string): Promise<string> {
  const targetUrl = buildRoomQrUrl(roomId, baseUrl);
  return QRCode.toDataURL(targetUrl, {
    width: 180,
    margin: 1,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
}

/**
 * 단일 특별실 문 앞 부착용 A4 가로 주간 시간표 .hwpx 바이너리 생성
 * - OWPML 규격: 'mimetype' 최우선(첫 엔트리) + 무압축(STORE)
 * - v1.5: 실시간 조회 QR 코드(BinData/qr.png) 임베드 및 연강 rowSpan 병합 지원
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
      const qrDataUrl = await generateRoomQrDataUrl(room.id, options?.baseUrl);
      const qrBytes = dataUrlToUint8Array(qrDataUrl);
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

/**
 * 전체 특별실(10~15개) 문 앞 부착용 시간표 .hwpx 일괄 ZIP 생성
 */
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
