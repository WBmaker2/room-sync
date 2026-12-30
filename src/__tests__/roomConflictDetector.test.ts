import { describe, expect, it } from 'vitest';
import {
  detectRoomConflicts,
  intervalsOverlap,
  verifyResolutionIntegrity,
} from '../services/scheduler/roomConflictDetector';
import { SAMPLE_ROOMS, createSampleBookings } from '../data/sampleSchoolData';
import { BookingItem, RoomSpec } from '../types/roomSync';

const TEST_ROOMS: RoomSpec[] = [
  {
    id: 'av',
    name: '시청각실',
    location: '본관 4층',
    category: 'hall',
    maxCapacity: 80,
    equipment: ['빔프로젝터', '음향·마이크'],
    managerName: '정유진',
    managerDept: '교무기획부',
    contactExt: '401',
    allowExternalOpen: true,
    usageRules: ['정리정돈'],
  },
  {
    id: 'lab',
    name: '과학실1',
    location: '과학관 2층',
    category: 'special',
    maxCapacity: 30,
    equipment: ['실험대'],
    managerName: '이현아',
    managerDept: '자연과학부',
    contactExt: '201',
    allowExternalOpen: false,
    usageRules: ['안전수칙'],
  },
];

describe('roomConflictDetector', () => {
  it('반열린구간 [13:00,14:00) 과 [14:00,15:00) 은 비충돌로 판정한다', () => {
    expect(intervalsOverlap(780, 840, 840, 900)).toBe(false);

    const bookings: BookingItem[] = [
      {
        id: 'b1',
        roomId: 'av',
        day: 'wed',
        startMin: 780, // 13:00
        endMin: 840,   // 14:00
        title: '선행 특강',
        department: '교무부',
        requester: '김교사',
        priority: 2,
        locked: false,
        attendees: 50,
        requiredEquipment: ['빔프로젝터'],
      },
      {
        id: 'b2',
        roomId: 'av',
        day: 'wed',
        startMin: 840, // 14:00
        endMin: 900,   // 15:00
        title: '후속 동아리',
        department: '동아리부',
        requester: '이교사',
        priority: 3,
        locked: false,
        attendees: 40,
        requiredEquipment: ['빔프로젝터'],
      },
    ];

    const conflicts = detectRoomConflicts(TEST_ROOMS, bookings);
    expect(conflicts).toHaveLength(0);
  });

  it('반열린구간 [13:50,14:30) 과 [14:00,15:00) 은 시간 중복 충돌로 정확히 판정한다', () => {
    expect(intervalsOverlap(830, 870, 840, 900)).toBe(true);

    const bookings: BookingItem[] = [
      {
        id: 'b1',
        roomId: 'av',
        day: 'wed',
        startMin: 830, // 13:50
        endMin: 870,   // 14:30
        title: '진로특강',
        department: '진로부',
        requester: '김교사',
        priority: 2,
        locked: false,
        attendees: 60,
        requiredEquipment: [],
      },
      {
        id: 'b2',
        roomId: 'av',
        day: 'wed',
        startMin: 840, // 14:00
        endMin: 900,   // 15:00
        title: '방송반 회의',
        department: '창체부',
        requester: '박교사',
        priority: 3,
        locked: false,
        attendees: 20,
        requiredEquipment: [],
      },
    ];

    const conflicts = detectRoomConflicts(TEST_ROOMS, bookings);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].type).toBe('time_overlap');
    expect(conflicts[0].overlapRange).toEqual({ startMin: 840, endMin: 870 });
  });

  it('수용인원 초과, 필수 장비 미충족, 외부 개방 비허용 위반을 모두 탐지한다', () => {
    const bookings: BookingItem[] = [
      {
        id: 'b-cap',
        roomId: 'lab',
        day: 'mon',
        startMin: 540,
        endMin: 590,
        title: '대규모 세미나',
        department: '교무부',
        requester: '홍교사',
        priority: 2,
        locked: false,
        attendees: 45, // maxCapacity 30 초과
        requiredEquipment: ['PC실습'], // 미보유
      },
      {
        id: 'b-ext',
        roomId: 'lab',
        day: 'tue',
        startMin: 1110,
        endMin: 1200,
        title: '지역 주민 모임',
        department: '행정실',
        requester: '송주무관',
        priority: 4,
        locked: false,
        attendees: 20,
        requiredEquipment: [],
      },
    ];

    const conflicts = detectRoomConflicts(TEST_ROOMS, bookings);
    const types = conflicts.map((c) => c.type).sort();
    expect(types).toEqual(['capacity_exceeded', 'equipment_missing', 'external_restricted']);
  });

  it('verifyResolutionIntegrity 는 P1 정규수업 이동 시 즉시 실패(p1Intact=false)로 판정한다', () => {
    const orig: BookingItem[] = [
      {
        id: 'p1-class',
        roomId: 'lab',
        day: 'mon',
        startMin: 540,
        endMin: 590,
        title: '1-1 과학실험',
        department: '과학부',
        requester: '이현아',
        priority: 1,
        locked: true,
        attendees: 28,
        requiredEquipment: ['실험대'],
      },
    ];

    const mutated = [{ ...orig[0], day: 'tue' as const }];
    const check = verifyResolutionIntegrity(TEST_ROOMS, orig, mutated);
    expect(check.p1Intact).toBe(false);
    expect(check.valid).toBe(false);
    expect(check.violatedP1Ids).toEqual(['p1-class']);
  });

  it('표준 학교 샘플(10개 특별실 · 120건 예약)은 의도적 시간 중복 6건 + 정원/장비 위반 2건(총 8건)을 정확히 감지한다', () => {
    const bookings = createSampleBookings();
    expect(SAMPLE_ROOMS).toHaveLength(10);
    expect(bookings).toHaveLength(120);

    const conflicts = detectRoomConflicts(SAMPLE_ROOMS, bookings);
    const overlapCount = conflicts.filter((c) => c.type === 'time_overlap').length;
    const capCount = conflicts.filter((c) => c.type === 'capacity_exceeded').length;
    const equipCount = conflicts.filter((c) => c.type === 'equipment_missing').length;

    expect(overlapCount).toBe(6);
    expect(capCount).toBe(1);
    expect(equipCount).toBe(1);
    expect(conflicts).toHaveLength(8);
  });
});
