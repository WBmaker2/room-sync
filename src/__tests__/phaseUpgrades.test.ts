import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEMESTER_META,
  SAMPLE_ROOMS,
  createSampleBookings,
} from '../data/sampleSchoolData';
import {
  detectOperationalWarnings,
  filterBookingsForWeek,
  findRecommendedFreeSlots,
} from '../services/scheduler/roomConflictDetector';
import { buildWeatherFallbackPlan } from '../services/scheduler/weatherFallbackPlanner';
import {
  parseRefinementInstructionToConstraints,
  solveAllOptionsLocally,
} from '../services/scheduler/localRoomSolver';
import { computeUtilizationAnalytics } from '../services/analytics/roomUtilizationAnalytics';
import {
  SAMPLE_COMCIGAN_CSV,
  inspectCsvForMapping,
  parseBookingsWithColumnMapping,
} from '../services/export/roomCsvService';
import { buildRoomSignHwpx } from '../services/export/roomSignHwpxBuilder';
import { buildExternalPermitHwpx } from '../services/export/externalPermitHwpxBuilder';
import { BookingItem } from '../types/roomSync';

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

describe('RoomSync v1.1~v2.0 업그레이드 기능 통합 검증', () => {
  it('전환 버퍼 미확보(buffer_violation)와 인접 정숙실 소음 간섭(noise_interference) 경고를 정확히 감지한다', () => {
    const bookings: BookingItem[] = [
      {
        id: 'buf-1',
        roomId: 'av-hall', // turnaroundBufferMin: 10
        day: 'mon',
        startMin: 540,
        endMin: 600,
        title: '1부 강연',
        department: '교무부',
        requester: '김교사',
        priority: 2,
        locked: false,
        attendees: 80,
        requiredEquipment: [],
      },
      {
        id: 'buf-2',
        roomId: 'av-hall',
        day: 'mon',
        startMin: 605, // 5분 간격 < 10분 버퍼
        endMin: 660,
        title: '2부 강연',
        department: '교무부',
        requester: '이교사',
        priority: 2,
        locked: false,
        attendees: 80,
        requiredEquipment: [],
      },
      {
        id: 'noise-loud',
        roomId: 'music-room', // noiseZone: 'annex-arts'
        day: 'tue',
        startMin: 600,
        endMin: 650,
        title: '타악기 합주',
        department: '예술부',
        requester: '최교사',
        priority: 1,
        locked: true,
        attendees: 30,
        requiredEquipment: ['피아노'],
        noiseLevel: 'loud',
      },
      {
        id: 'noise-quiet',
        roomId: 'lib-seminar', // noiseZone: 'annex-arts', isQuietRoom: true
        day: 'tue',
        startMin: 600,
        endMin: 650,
        title: '독서 논술 평가',
        department: '도서부',
        requester: '윤교사',
        priority: 2,
        locked: false,
        attendees: 25,
        requiredEquipment: [],
        noiseLevel: 'quiet',
      },
    ];

    const warnings = detectOperationalWarnings(SAMPLE_ROOMS, bookings);
    expect(warnings.some((w) => w.type === 'buffer_violation')).toBe(true);
    expect(warnings.some((w) => w.type === 'noise_interference')).toBe(true);
  });

  it('주차별 일정 필터링은 단발 행사(specificDate)와 공휴일 제외일(exceptionDates)을 정확히 반영한다', () => {
    const list: BookingItem[] = [
      {
        id: 'w1',
        roomId: 'ai-lab',
        day: 'mon',
        startMin: 540,
        endMin: 590,
        title: '정기 정보수업',
        department: '정보부',
        requester: '김교사',
        priority: 1,
        locked: true,
        attendees: 28,
        requiredEquipment: [],
        recurrence: 'weekly',
        exceptionDates: ['2026-09-07'], // 2주차 월요일 휴일
      },
      {
        id: 's1',
        roomId: 'av-hall',
        day: 'thu',
        startMin: 880,
        endMin: 930,
        title: '단발 작가특강',
        department: '도서부',
        requester: '윤교사',
        priority: 2,
        locked: false,
        attendees: 70,
        requiredEquipment: [],
        recurrence: 'single_date',
        specificDate: '2026-09-10', // 2주차 목요일
      },
    ];

    // 1주차(2026-08-31): 정기수업 포함, 단발 행사 미포함
    const week1 = filterBookingsForWeek(list, '2026-08-31');
    expect(week1.map((b) => b.id)).toEqual(['w1']);

    // 2주차(2026-09-07): 정기수업은 예외일로 제외, 단발 행사만 포함
    const week2 = filterBookingsForWeek(list, '2026-09-07');
    expect(week2.map((b) => b.id)).toEqual(['s1']);
  });

  it('우천·미세먼지 실내 전환 시뮬레이터는 운동장 일정을 실내로 이동하고 긴급 공지문을 생성한다', () => {
    const bookings = createSampleBookings();
    const plan = buildWeatherFallbackPlan(SAMPLE_ROOMS, bookings, 'tue', '우천 특보');

    expect(plan.affectedOutdoorCount).toBeGreaterThan(0);
    expect(plan.movedOutdoorIds.length).toBe(plan.affectedOutdoorCount);
    expect(plan.remainingConflicts).toHaveLength(0);
    expect(plan.emergencyNoticeBundle).toContain('우천 특보');

    // 화요일 운동장에 남은 예약이 0건인지 확인
    const leftOutdoorTue = plan.resolvedBookings.filter(
      (b) => b.roomId === 'playground' && b.day === 'tue',
    );
    expect(leftOutdoorTue).toHaveLength(0);
  });

  it('대화형 추가 조건 파서는 제외 요일과 선호 공간/요일을 추출해 충돌 0건으로 재계산한다', () => {
    const bookings = createSampleBookings();
    const { constraints, matchedSummary } = parseRefinementInstructionToConstraints(
      '배드민턴 동아리는 목요일 말고 금요일로 옮겨줘, 방송반은 다목적실로 배정해줘',
      SAMPLE_ROOMS,
      bookings,
    );

    expect(matchedSummary.length).toBeGreaterThanOrEqual(2);
    const { optionRoomFirst } = solveAllOptionsLocally(SAMPLE_ROOMS, bookings, constraints);
    expect(optionRoomFirst.remainingConflicts).toHaveLength(0);
    expect(optionRoomFirst.p1Intact).toBe(true);

    const badminton = optionRoomFirst.resolvedBookings.find((b) =>
      b.title.includes('배드민턴 동아리'),
    );
    const hbs = optionRoomFirst.resolvedBookings.find((b) => b.title.includes('방송반'));
    expect(badminton?.day).not.toBe('thu');
    expect(hbs?.roomId).toBe('multi-room');
  });

  it('가동률 분석 및 키보드용 빈 슬롯 추천이 정상 수치를 반환한다', () => {
    const bookings = createSampleBookings();
    const report = computeUtilizationAnalytics(SAMPLE_ROOMS, bookings);
    expect(report.roomRows).toHaveLength(10);
    expect(report.overallUtilizationRate).toBeGreaterThan(0);
    expect(report.peakHotspots).toHaveLength(5);
    expect(report.departmentShares.length).toBeGreaterThan(3);

    const target = bookings.find((b) => b.title.includes('방송반'))!;
    const recs = findRecommendedFreeSlots(target, SAMPLE_ROOMS, bookings, 4);
    expect(recs.length).toBeGreaterThan(0);
  });

  it('컴시간알리미(연강 포함) CSV 자동 감지 및 컬럼 매핑이 3~4교시 연강을 정확히 분 단위로 변환한다', () => {
    const inspected = inspectCsvForMapping(SAMPLE_COMCIGAN_CSV);
    expect(inspected.detectedPreset).toBe('comcigan');
    expect(inspected.suggestedMapping.period).toBe('교시');

    const res = parseBookingsWithColumnMapping(
      inspected.rows,
      inspected.suggestedMapping,
      SAMPLE_ROOMS,
      1,
    );
    expect(res.bookings).toHaveLength(3);
    const blockClass = res.bookings.find((b) => b.title.includes('연강실험'))!;
    // 3교시 시작(660) ~ 4교시 종료(770)
    expect(blockClass.startMin).toBe(660);
    expect(blockClass.endMin).toBe(770);
  });

  it('문 앞 시간표 .hwpx 는 연강 rowSpan 병합과 BinData/qr.png 를 포함하면서도 mimetype 무압축 최우선 배치를 유지한다', async () => {
    const room = SAMPLE_ROOMS[0];
    const blockBooking: BookingItem = {
      id: 'block-1',
      roomId: room.id,
      day: 'wed',
      startMin: 660, // 3교시
      endMin: 770,   // 4교시 연강
      title: '파이썬 해커톤 연강',
      department: '미래정보부',
      requester: '김서준',
      priority: 2,
      locked: false,
      attendees: 30,
      requiredEquipment: ['PC실습'],
    };

    const bytes = await buildRoomSignHwpx(room, [blockBooking], DEFAULT_SEMESTER_META, {
      includeQr: true,
      baseUrl: 'https://wbmaker2.github.io/room-sync/',
    });

    const header = inspectFirstZipLocalHeader(bytes);
    expect(header.signatureOk).toBe(true);
    expect(header.fileName).toBe('mimetype');
    expect(header.compressionMethod).toBe(0);

    const zip = await JSZip.loadAsync(bytes);
    expect(zip.file('BinData/qr.png')).not.toBeNull();
    const hpf = (await zip.file('Contents/content.hpf')?.async('string')) ?? '';
    expect(hpf).toContain('BinData/qr.png');

    const section = (await zip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(section).toContain('rowSpan="2"');
    expect(section).toContain('(2연강)');
    expect(section).toContain('binaryItemIDRef="qrImage"');
  });

  it('행정실 외부개방 대관 대장 및 사용 허가서 .hwpx 를 유효한 OWPML(mimetype STORE)과 사용료 집계로 생성한다', async () => {
    const bookings = createSampleBookings();
    const { bytes, summary } = await buildExternalPermitHwpx(
      SAMPLE_ROOMS,
      bookings,
      DEFAULT_SEMESTER_META,
    );

    expect(summary.rows.length).toBeGreaterThanOrEqual(7);
    expect(summary.totalWeeklyFeeWon).toBeGreaterThan(0);

    const header = inspectFirstZipLocalHeader(bytes);
    expect(header.signatureOk).toBe(true);
    expect(header.fileName).toBe('mimetype');
    expect(header.compressionMethod).toBe(0);

    const zip = await JSZip.loadAsync(bytes);
    const section = (await zip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(section).toContain('학교시설 외부 개방 대관 대장 및 사용 허가서');
    expect(section).toContain('행정실장');
  });
});
