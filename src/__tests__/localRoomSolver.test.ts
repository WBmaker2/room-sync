import { describe, expect, it } from 'vitest';
import { SAMPLE_ROOMS, createSampleBookings } from '../data/sampleSchoolData';
import { solveAllOptionsLocally } from '../services/scheduler/localRoomSolver';
import {
  detectRoomConflicts,
  verifyResolutionIntegrity,
} from '../services/scheduler/roomConflictDetector';

describe('localRoomSolver', () => {
  it('표준 학교 샘플의 모든 충돌(8건)을 대안 A·B 모두 충돌 0건 및 P1 100% 고정으로 해결한다', () => {
    const bookings = createSampleBookings();
    const initialConflicts = detectRoomConflicts(SAMPLE_ROOMS, bookings);
    expect(initialConflicts.length).toBeGreaterThan(0);

    const { optionRoomFirst, optionTimeFirst } = solveAllOptionsLocally(
      SAMPLE_ROOMS,
      bookings,
    );

    // 대안 A 검증 (대체 특별실 우선)
    expect(optionRoomFirst.remainingConflicts).toHaveLength(0);
    expect(optionRoomFirst.p1Intact).toBe(true);
    expect(optionRoomFirst.moves.length).toBeGreaterThanOrEqual(7);

    const verifyA = verifyResolutionIntegrity(
      SAMPLE_ROOMS,
      bookings,
      optionRoomFirst.resolvedBookings,
    );
    expect(verifyA.valid).toBe(true);
    expect(verifyA.p1Intact).toBe(true);
    expect(verifyA.remainingConflicts).toHaveLength(0);

    // 대안 B 검증 (시간 슬롯 최소 이동)
    expect(optionTimeFirst.remainingConflicts).toHaveLength(0);
    expect(optionTimeFirst.p1Intact).toBe(true);
    expect(optionTimeFirst.moves.length).toBeGreaterThanOrEqual(7);

    const verifyB = verifyResolutionIntegrity(
      SAMPLE_ROOMS,
      bookings,
      optionTimeFirst.resolvedBookings,
    );
    expect(verifyB.valid).toBe(true);
    expect(verifyB.p1Intact).toBe(true);
    expect(verifyB.remainingConflicts).toHaveLength(0);

    // 모든 P1 예약 좌표 불변성 전수 확인
    const p1Originals = bookings.filter((b) => b.priority === 1 || b.locked);
    for (const opt of [optionRoomFirst, optionTimeFirst]) {
      const map = new Map(opt.resolvedBookings.map((b) => [b.id, b]));
      for (const p1 of p1Originals) {
        const after = map.get(p1.id)!;
        expect(after.roomId).toBe(p1.roomId);
        expect(after.day).toBe(p1.day);
        expect(after.startMin).toBe(p1.startMin);
        expect(after.endMin).toBe(p1.endMin);
      }
    }

    // 모든 이동 건에 대해 정중한 부서 안내 문구(noticeText) 생성 확인
    for (const move of [...optionRoomFirst.moves, ...optionTimeFirst.moves]) {
      expect(move.noticeText).toContain('공간 대관 조정 협의 안내');
      expect(move.noticeText).toContain(move.bookingTitle);
    }

    // 전략 차이 확인: 대안 A는 공간 이동 비중이 높거나 같고, 대안 B는 시간 이동 비중이 높음
    expect(optionRoomFirst.stats.roomChanges).toBeGreaterThanOrEqual(
      optionTimeFirst.stats.roomChanges,
    );
    expect(optionTimeFirst.stats.timeChanges).toBeGreaterThanOrEqual(
      optionRoomFirst.stats.timeChanges,
    );
  });
});
