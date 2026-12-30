import { describe, expect, it } from 'vitest';
import {
  BELL_SCHEDULE_PRESETS,
  BookingItem,
  remapBookingsToNewBellSchedule,
} from '../types/roomSync';
import {
  DEFAULT_SEMESTER_META,
  SAMPLE_BLOCKOUTS,
  SAMPLE_ROOMS,
  SAMPLE_SHARED_RESOURCES,
  createSampleBookings,
} from '../data/sampleSchoolData';
import {
  detectSharedResourceConflicts,
  detectTeacherDoubleBookings,
} from '../services/scheduler/roomConflictDetector';
import {
  buildMaintenanceRelocationPlan,
  evaluateBlockoutsForWeek,
} from '../services/scheduler/blockoutEngine';
import {
  decodeRoomQrPayload,
  encodeRoomQrPayload,
} from '../services/export/qrPayloadCodec';
import {
  buildMultiSheetExcelWorkbook,
  inspectExcelWorkbook,
} from '../services/export/roomExcelService';

describe('RoomSync v3.0 차세대 기능 (Track 1 ~ Track 6) 검증', () => {
  it('Track 1: 초등학교(40분)·중학교(45분)·고등학교(50분) 시정표 전환 시 기존 일정이 교시에 맞게 정확히 재매핑된다', () => {
    const sample = createSampleBookings().slice(0, 5);
    const p1High = sample.find((b) => b.startMin === 540 && b.endMin === 590)!;
    expect(p1High).toBeDefined();

    // 고교 50분 -> 초등 40분 (1교시 09:00~09:40 = 540~580)
    const remappedElem = remapBookingsToNewBellSchedule(
      [p1High],
      BELL_SCHEDULE_PRESETS.high.slots,
      BELL_SCHEDULE_PRESETS.elementary.slots,
    );
    expect(remappedElem[0].startMin).toBe(540);
    expect(remappedElem[0].endMin).toBe(580);

    // 고교 50분 -> 중학 45분 (1교시 08:50~09:35 = 530~575)
    const remappedMid = remapBookingsToNewBellSchedule(
      [p1High],
      BELL_SCHEDULE_PRESETS.high.slots,
      BELL_SCHEDULE_PRESETS.middle.slots,
    );
    expect(remappedMid[0].startMin).toBe(530);
    expect(remappedMid[0].endMin).toBe(575);
  });

  it('Track 1: 동일 교사가 동시간대에 서로 다른 2개 공간에 배정되면 teacher_double_booking 을 정확히 감지한다', () => {
    const bookings: BookingItem[] = [
      {
        id: 't1',
        roomId: 'ai-lab',
        day: 'wed',
        startMin: 660,
        endMin: 710,
        title: '1-1 정보수업',
        department: '미래정보부',
        requester: '김서준',
        priority: 1,
        locked: true,
        attendees: 28,
        requiredEquipment: ['PC실습'],
      },
      {
        id: 't2',
        roomId: 'lib-seminar',
        day: 'wed',
        startMin: 660,
        endMin: 710,
        title: 'AI 특강 지원',
        department: '미래정보부',
        requester: '김서준',
        priority: 2,
        locked: false,
        attendees: 24,
        requiredEquipment: ['PC실습'],
      },
    ];

    const warnings = detectTeacherDoubleBookings(SAMPLE_ROOMS, bookings);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].type).toBe('teacher_double_booking');
    expect(warnings[0].teacherName).toBe('김서준');
  });

  it('Track 2: 이동식 공유 기자재 스위프 라인 감지기가 보유 수량 초과(resource_shortage)를 정확히 탐지한다', () => {
    // 크롬북 충전카트 보유 수량 2대인데 수요일 3교시에 총 3대 동시 요청
    const bookings: BookingItem[] = [
      {
        id: 'r1',
        roomId: 'multi-room',
        day: 'wed',
        startMin: 660,
        endMin: 710,
        title: '2-1 에듀테크 수업',
        department: '교육연구부',
        requester: '강태현',
        priority: 2,
        locked: false,
        attendees: 30,
        requiredEquipment: [],
        sharedResources: [{ resourceId: 'res-chromebook', quantity: 2 }],
      },
      {
        id: 'r2',
        roomId: 'lib-seminar',
        day: 'wed',
        startMin: 680,
        endMin: 730,
        title: '독서 정보검색',
        department: '도서정보부',
        requester: '윤서연',
        priority: 3,
        locked: false,
        attendees: 25,
        requiredEquipment: [],
        sharedResources: [{ resourceId: 'res-chromebook', quantity: 1 }],
      },
    ];

    const conflicts = detectSharedResourceConflicts(SAMPLE_SHARED_RESOURCES, bookings);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].type).toBe('resource_shortage');
    expect(conflicts[0].resourceShortage?.requested).toBe(3);
    expect(conflicts[0].resourceShortage?.totalUnits).toBe(2);
    expect(conflicts[0].overlapRange).toEqual({ startMin: 680, endMin: 710 });
  });

  it('Track 3: 학사 블랙아웃(중간고사 P3/P4 보류 · 시청각실 공사 충돌 감지 및 대체 재배정)이 정확히 동작한다', () => {
    const bookings = createSampleBookings();

    // 1) 중간고사 주간 (2026-10-12 월 ~ 2026-10-15 목) -> P3/P4 자동 보류 확인
    const examEval = evaluateBlockoutsForWeek(
      SAMPLE_ROOMS,
      bookings,
      SAMPLE_BLOCKOUTS,
      '2026-10-12',
    );
    expect(examEval.activeBlockouts.some((b) => b.type === 'exam')).toBe(true);
    expect(examEval.suppressedBookings.length).toBeGreaterThan(10);
    // 보류된 일정은 모두 P3 또는 P4
    for (const item of examEval.suppressedBookings) {
      expect([3, 4]).toContain(item.booking.priority);
    }

    // 2) 시청각실 음향 공사 주간 (2026-09-21 월 ~ 2026-09-23 수) -> 시청각실 예약 room_maintenance 충돌 감지
    const maintEval = evaluateBlockoutsForWeek(
      SAMPLE_ROOMS,
      bookings,
      SAMPLE_BLOCKOUTS,
      '2026-09-21',
    );
    expect(maintEval.maintenanceConflicts.length).toBeGreaterThan(0);
    expect(maintEval.maintenanceRoomIds).toContain('av-hall');

    // 공사 공간 대체 재배정 시 시청각실 일정이 다른 공간으로 이동됨
    const relocated = buildMaintenanceRelocationPlan(SAMPLE_ROOMS, bookings, ['av-hall']);
    expect(relocated.moves.length).toBeGreaterThan(0);
  });

  it('Track 4: 무서버 압축 QR 페이로드(#d=...)가 백엔드 없이 100% 무손실 인코딩·디코딩된다', async () => {
    const room = SAMPLE_ROOMS[0]; // AI정보실
    const roomBookings = createSampleBookings().filter((b) => b.roomId === room.id);
    const meta = {
      ...DEFAULT_SEMESTER_META,
      schoolName: '테스트초등실험학교',
      semesterLabel: '2027-1학기',
    };

    const token = await encodeRoomQrPayload(room, roomBookings, meta);
    // QR 코드에 안전하게 들어가는 길이(< 2000자) 확인
    expect(token.length).toBeGreaterThan(40);
    expect(token.length).toBeLessThan(2000);

    const decoded = await decodeRoomQrPayload(`#d=${token}`);
    expect(decoded).not.toBeNull();
    expect(decoded!.semesterMeta.schoolName).toBe('테스트초등실험학교');
    expect(decoded!.room.name).toBe(room.name);
    expect(decoded!.bookings).toHaveLength(roomBookings.length);
    expect(decoded!.bookings[0].title).toBe(roomBookings[0].title);
  });

  it('Track 6: 멀티시트 통합 Excel(.xlsx) 워크북 생성 및 재파싱이 무결하게 왕복된다', () => {
    const bookings = createSampleBookings();
    const xlsxBytes = buildMultiSheetExcelWorkbook({
      rooms: SAMPLE_ROOMS,
      bookings,
      semesterMeta: DEFAULT_SEMESTER_META,
      sharedResources: SAMPLE_SHARED_RESOURCES,
    });

    expect(xlsxBytes.byteLength).toBeGreaterThan(5000);

    const sheets = inspectExcelWorkbook(xlsxBytes);
    const sheetNames = sheets.map((s) => s.sheetName);
    expect(sheetNames).toContain('전체일정');
    expect(sheetNames).toContain('공간마스터');
    expect(sheetNames).toContain('가동률분석');
    expect(sheetNames).toContain('외부개방정산');
    expect(sheetNames).toContain('공유기자재');

    const scheduleSheet = sheets.find((s) => s.sheetName === '전체일정')!;
    expect(scheduleSheet.preview.rows).toHaveLength(120);
  });
});
