import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEMESTER_META,
  SAMPLE_ROOMS,
  createSampleBookings,
} from '../data/sampleSchoolData';
import {
  HWPX_MIMETYPE,
  buildAllRoomsHwpxZip,
  buildRoomSignHwpx,
} from '../services/export/roomSignHwpxBuilder';
import { BookingItem, RoomSpec } from '../types/roomSync';

/**
 * ZIP 로컬 파일 헤더(PK\x03\x04)에서 첫 번째 엔트리의 이름과 압축 방식(0=STORE)을 바이너리 레벨로 직접 검증
 */
function inspectFirstZipLocalHeader(bytes: Uint8Array): {
  signatureOk: boolean;
  compressionMethod: number;
  fileName: string;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = view.getUint32(0, true);
  const compressionMethod = view.getUint16(8, true);
  const nameLen = view.getUint16(26, true);
  const fileName = new TextDecoder().decode(bytes.subarray(30, 30 + nameLen));
  return {
    signatureOk: signature === 0x04034b50,
    compressionMethod,
    fileName,
  };
}

describe('roomSignHwpxBuilder', () => {
  it('단일 특별실 .hwpx 는 최우선 무압축(STORE) mimetype 과 유효한 A4 가로 OWPML XML 구조를 갖춘다', async () => {
    const room = SAMPLE_ROOMS[0]; // AI정보실
    const bookings = createSampleBookings();
    const hwpxBytes = await buildRoomSignHwpx(room, bookings, DEFAULT_SEMESTER_META);

    // 1. 바이너리 레벨 최우선 mimetype 무압축(STORE=0) 검증
    const firstHeader = inspectFirstZipLocalHeader(hwpxBytes);
    expect(firstHeader.signatureOk).toBe(true);
    expect(firstHeader.fileName).toBe('mimetype');
    expect(firstHeader.compressionMethod).toBe(0); // STORE

    // 2. ZIP 내부 필수 OWPML 파일 존재 및 내용 검증
    const zip = await JSZip.loadAsync(hwpxBytes);
    const mimeContent = await zip.file('mimetype')?.async('string');
    expect(mimeContent).toBe(HWPX_MIMETYPE);

    expect(zip.file('META-INF/container.xml')).not.toBeNull();
    expect(zip.file('META-INF/manifest.xml')).not.toBeNull();
    expect(zip.file('Contents/content.hpf')).not.toBeNull();
    expect(zip.file('Contents/header.xml')).not.toBeNull();
    expect(zip.file('Contents/section0.xml')).not.toBeNull();

    const sectionXml = (await zip.file('Contents/section0.xml')?.async('string')) ?? '';
    // A4 가로 (297mm x 210mm)
    expect(sectionXml).toContain('landscape="WIDELY"');
    expect(sectionXml).toContain('width="84188"');
    expect(sectionXml).toContain('height="59528"');
    // 상단 배너 및 표 구조
    expect(sectionXml).toContain(`[ ${room.name} 주간 통합 사용 시간표 (${DEFAULT_SEMESTER_META.semesterLabel}) ]`);
    expect(sectionXml).toContain('<hp:tbl');
    expect(sectionXml).toContain('■ AI정보실 사용 수칙 및 안전 안내');
  });

  it('XML 특수문자(&, <, >, ")가 포함된 공간명·일정명도 안전하게 이스케이프된다', async () => {
    const specialRoom: RoomSpec = {
      ...SAMPLE_ROOMS[0],
      id: 'xml-test',
      name: 'AI & SW <특화실>',
    };
    const specialBookings: BookingItem[] = [
      {
        id: 'bk-xml',
        roomId: 'xml-test',
        day: 'mon',
        startMin: 540,
        endMin: 590,
        title: 'C++ & "알고리즘" <기초>',
        department: '정보부',
        requester: '김교사',
        priority: 1,
        locked: true,
        attendees: 25,
        requiredEquipment: ['PC실습'],
      },
    ];

    const bytes = await buildRoomSignHwpx(specialRoom, specialBookings, DEFAULT_SEMESTER_META);
    const zip = await JSZip.loadAsync(bytes);
    const sectionXml = (await zip.file('Contents/section0.xml')?.async('string')) ?? '';

    expect(sectionXml).toContain('AI &amp; SW &lt;특화실&gt;');
    expect(sectionXml).toContain('C++ &amp; &quot;알고리즘&quot; &lt;기초&gt;');
  });

  it('전체 특별실(10개) 일괄 ZIP 내부 모든 .hwpx 의 mimetype 무압축(STORE) 최우선 배치를 보장한다', async () => {
    const bookings = createSampleBookings();
    const { zipBytes, fileNames } = await buildAllRoomsHwpxZip(
      SAMPLE_ROOMS,
      bookings,
      DEFAULT_SEMESTER_META,
    );

    expect(fileNames).toHaveLength(10);

    const bundleZip = await JSZip.loadAsync(zipBytes);
    for (const fileName of fileNames) {
      const entry = bundleZip.file(fileName);
      expect(entry).not.toBeNull();
      const innerBytes = await entry!.async('uint8array');
      const header = inspectFirstZipLocalHeader(innerBytes);
      expect(header.signatureOk).toBe(true);
      expect(header.fileName).toBe('mimetype');
      expect(header.compressionMethod).toBe(0);
    }
  });
});
