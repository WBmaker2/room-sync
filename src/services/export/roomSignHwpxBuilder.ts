import JSZip from 'jszip';
import { BookingItem, RoomSpec, SemesterMeta } from '../../types/roomSync';
import { buildContainerXml, buildManifestXml, buildVersionXml } from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import { buildSignSectionXml } from './templates/signSectionXml';

export const HWPX_MIMETYPE = 'application/hwp+zip';

export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
}

/**
 * 단일 특별실 문 앞 부착용 A4 가로 주간 시간표 .hwpx 바이너리 생성
 * - OWPML 규격에 따라 'mimetype'을 반드시 최우선(첫 엔트리) + 무압축(STORE)으로 패키징
 */
export async function buildRoomSignHwpx(
  room: RoomSpec,
  allBookings: BookingItem[],
  semesterMeta: SemesterMeta,
): Promise<Uint8Array> {
  const roomBookings = allBookings.filter((b) => b.roomId === room.id);
  const zip = new JSZip();

  // 1. mimetype 최우선, 무압축(STORE)
  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });

  // 2. OCF & OWPML 메타/본문 XML
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file(
    'Contents/content.hpf',
    buildContentHpf(`${room.name} 주간 통합 사용 시간표 (${semesterMeta.semesterLabel})`),
    { compression: 'DEFLATE' },
  );
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file(
    'Contents/section0.xml',
    buildSignSectionXml(room, roomBookings, semesterMeta),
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
): Promise<{ zipBytes: Uint8Array; fileNames: string[] }> {
  const bundleZip = new JSZip();
  const fileNames: string[] = [];

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const hwpxBytes = await buildRoomSignHwpx(room, allBookings, semesterMeta);
    const fileName = `${String(i + 1).padStart(2, '0')}_${sanitizeFileName(room.name)}_${sanitizeFileName(semesterMeta.semesterLabel)}_주간시간표.hwpx`;
    fileNames.push(fileName);
    // 내부 .hwpx 자체는 이미 ZIP이므로 STORE로 빠르게 패키징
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
