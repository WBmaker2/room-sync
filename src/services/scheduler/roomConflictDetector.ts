import {
  BookingItem,
  DAY_LABELS,
  RoomConflict,
  RoomSpec,
  formatTimeRange,
} from '../../types/roomSync';

/**
 * 반열린구간 [startA, endA) 와 [startB, endB) 의 겹침 여부 판정.
 * 예: 13:00~14:00 (780~840) 과 14:00~15:00 (840~900) 은 겹치지 않음 (false).
 * 예: 13:50~14:30 (830~870) 과 14:00~15:00 (840~900) 은 겹침 (true).
 */
export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && startB < endA;
}

export function getOverlapRange(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): { startMin: number; endMin: number } | null {
  if (!intervalsOverlap(startA, endA, startB, endB)) return null;
  return {
    startMin: Math.max(startA, startB),
    endMin: Math.min(endA, endB),
  };
}

/**
 * 예약이 특정 특별실의 수용인원·장비·외부개방 정책을 충족하는지 단일 검증
 */
export function checkRoomCompatibility(
  booking: Pick<BookingItem, 'attendees' | 'requiredEquipment' | 'priority'>,
  room: RoomSpec,
): {
  compatible: boolean;
  capacityExceeded: boolean;
  missingEquipment: string[];
  externalRestricted: boolean;
} {
  const capacityExceeded = booking.attendees > room.maxCapacity;
  const roomEquipSet = new Set(room.equipment.map((e) => e.trim()));
  const missingEquipment = booking.requiredEquipment.filter(
    (req) => req.trim().length > 0 && !roomEquipSet.has(req.trim()),
  );
  const externalRestricted = booking.priority === 4 && !room.allowExternalOpen;

  return {
    compatible: !capacityExceeded && missingEquipment.length === 0 && !externalRestricted,
    capacityExceeded,
    missingEquipment,
    externalRestricted,
  };
}

/**
 * 100% 결정론적 전체 충돌 감지기:
 * 1) 동일 공간·동일 요일 반열린구간 [startMin, endMin) 시간 겹침
 * 2) 수용인원 초과 (attendees > room.maxCapacity)
 * 3) 필수 장비 미충족 (requiredEquipment ⊄ room.equipment)
 * 4) 외부 개방(P4) 비허용 공간 배정
 * 5) 존재하지 않는 공간 ID 참조
 */
export function detectRoomConflicts(
  rooms: RoomSpec[],
  bookings: BookingItem[],
): RoomConflict[] {
  const roomMap = new Map<string, RoomSpec>(rooms.map((r) => [r.id, r]));
  const conflicts: RoomConflict[] = [];

  // 1. 개별 예약의 공간 적합성 검사 (존재 여부, 정원, 필수 장비, 외부개방 정책)
  for (const booking of bookings) {
    const room = roomMap.get(booking.roomId);
    if (!room) {
      conflicts.push({
        id: `invalid-room:${booking.id}`,
        type: 'invalid_room',
        severity: 'critical',
        roomId: booking.roomId,
        day: booking.day,
        bookingIds: [booking.id],
        summary: `[${booking.title}] 존재하지 않는 공간(${booking.roomId})에 배정되었습니다.`,
      });
      continue;
    }

    const compat = checkRoomCompatibility(booking, room);

    if (compat.capacityExceeded) {
      conflicts.push({
        id: `capacity:${booking.id}`,
        type: 'capacity_exceeded',
        severity: 'critical',
        roomId: room.id,
        day: booking.day,
        bookingIds: [booking.id],
        capacityDelta: {
          attendees: booking.attendees,
          maxCapacity: room.maxCapacity,
        },
        summary: `${room.name} (${DAY_LABELS[booking.day]} ${formatTimeRange(booking.startMin, booking.endMin)}) [${booking.title}] 정원 초과 (${booking.attendees}명 > 최대 ${room.maxCapacity}명)`,
      });
    }

    if (compat.missingEquipment.length > 0) {
      conflicts.push({
        id: `equipment:${booking.id}`,
        type: 'equipment_missing',
        severity: 'critical',
        roomId: room.id,
        day: booking.day,
        bookingIds: [booking.id],
        missingEquipment: compat.missingEquipment,
        summary: `${room.name} (${DAY_LABELS[booking.day]} ${formatTimeRange(booking.startMin, booking.endMin)}) [${booking.title}] 필수 장비 미충족 (${compat.missingEquipment.join(', ')})`,
      });
    }

    if (compat.externalRestricted) {
      conflicts.push({
        id: `external:${booking.id}`,
        type: 'external_restricted',
        severity: 'critical',
        roomId: room.id,
        day: booking.day,
        bookingIds: [booking.id],
        summary: `${room.name} (${DAY_LABELS[booking.day]} ${formatTimeRange(booking.startMin, booking.endMin)}) [${booking.title}] 외부 개방 비허용 특별실 배정`,
      });
    }
  }

  // 2. 동일 (roomId, day) 그룹 내 쌍별 시간 겹침 검사
  const byRoomDay = new Map<string, BookingItem[]>();
  for (const booking of bookings) {
    if (!roomMap.has(booking.roomId)) continue;
    const key = `${booking.roomId}::${booking.day}`;
    const list = byRoomDay.get(key);
    if (list) {
      list.push(booking);
    } else {
      byRoomDay.set(key, [booking]);
    }
  }

  for (const [, list] of byRoomDay) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(
      (a, b) => a.startMin - b.startMin || a.endMin - b.endMin || a.id.localeCompare(b.id),
    );

    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        // 정렬되어 있으므로 b.startMin >= a.endMin 이면 이후 항목도 겹치지 않음
        if (b.startMin >= a.endMin) break;

        const overlap = getOverlapRange(a.startMin, a.endMin, b.startMin, b.endMin);
        if (overlap) {
          const room = roomMap.get(a.roomId)!;
          const pairIds = [a.id, b.id].sort();
          conflicts.push({
            id: `overlap:${pairIds[0]}:${pairIds[1]}`,
            type: 'time_overlap',
            severity: 'critical',
            roomId: a.roomId,
            day: a.day,
            bookingIds: pairIds,
            overlapRange: overlap,
            summary: `${room.name} ${DAY_LABELS[a.day]} ${formatTimeRange(overlap.startMin, overlap.endMin)} 중복: [P${a.priority} ${a.title}] ↔ [P${b.priority} ${b.title}]`,
          });
        }
      }
    }
  }

  return conflicts;
}

/**
 * 재배정 후보안이 P1 정규수업 불변성과 전체 충돌 0건 조건을 만족하는지 검증
 */
export function verifyResolutionIntegrity(
  rooms: RoomSpec[],
  originalBookings: BookingItem[],
  candidateBookings: BookingItem[],
): {
  valid: boolean;
  p1Intact: boolean;
  violatedP1Ids: string[];
  remainingConflicts: RoomConflict[];
} {
  const candidateMap = new Map(candidateBookings.map((b) => [b.id, b]));
  const violatedP1Ids: string[] = [];

  for (const orig of originalBookings) {
    if (orig.priority === 1 || orig.locked) {
      const cand = candidateMap.get(orig.id);
      if (
        !cand ||
        cand.roomId !== orig.roomId ||
        cand.day !== orig.day ||
        cand.startMin !== orig.startMin ||
        cand.endMin !== orig.endMin
      ) {
        violatedP1Ids.push(orig.id);
      }
    }
  }

  const remainingConflicts = detectRoomConflicts(rooms, candidateBookings);
  const p1Intact = violatedP1Ids.length === 0;

  return {
    valid: p1Intact && remainingConflicts.length === 0,
    p1Intact,
    violatedP1Ids,
    remainingConflicts,
  };
}

/**
 * 특정 예약 ID가 연루된 충돌 목록 매핑 유틸리티
 */
export function indexConflictsByBooking(
  conflicts: RoomConflict[],
): Map<string, RoomConflict[]> {
  const map = new Map<string, RoomConflict[]>();
  for (const c of conflicts) {
    for (const bid of c.bookingIds) {
      const list = map.get(bid);
      if (list) list.push(c);
      else map.set(bid, [c]);
    }
  }
  return map;
}
