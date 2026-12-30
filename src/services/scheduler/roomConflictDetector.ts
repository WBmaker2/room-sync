import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  RoomConflict,
  RoomSpec,
  TIME_SLOT_PRESETS,
  WEEKDAY_ORDER,
  addDaysToDateStr,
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
 * 특정 주차(weekStartMonday: YYYY-MM-DD) 기준으로 실제 유효한 일정만 필터링
 * - weekStartMonday === null 이면 '대표 주간표' 모드로 모든 일정 표시
 * - 특정 주차 지정 시:
 *   - weekly 일정: 해당 요일 날짜가 exceptionDates에 없으면 포함
 *   - single_date 일정: specificDate가 해당 주 [월~토] 범위 안에 있을 때만 포함
 */
export function filterBookingsForWeek(
  bookings: BookingItem[],
  weekStartMonday: string | null,
): BookingItem[] {
  if (!weekStartMonday) return bookings;

  const weekDatesByDay = new Map<DayOfWeek, string>();
  DAY_ORDER.forEach((d, idx) => {
    weekDatesByDay.set(d, addDaysToDateStr(weekStartMonday, idx));
  });
  const weekEndSat = addDaysToDateStr(weekStartMonday, 5);

  return bookings.filter((b) => {
    if (b.recurrence === 'single_date' && b.specificDate) {
      return b.specificDate >= weekStartMonday && b.specificDate <= weekEndSat;
    }
    const thisDayDate = weekDatesByDay.get(b.day);
    if (thisDayDate && b.exceptionDates?.includes(thisDayDate)) {
      return false;
    }
    return true;
  });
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
 * 100% 결정론적 하드 충돌(critical) 감지기:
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

  const byRoomDay = new Map<string, BookingItem[]>();
  for (const booking of bookings) {
    if (!roomMap.has(booking.roomId)) continue;
    const key = `${booking.roomId}::${booking.day}`;
    const list = byRoomDay.get(key);
    if (list) list.push(booking);
    else byRoomDay.set(key, [booking]);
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
        if (b.startMin >= a.endMin) break;

        // 두 일정 모두 서로 다른 날짜의 single_date라면 충돌 아님
        if (
          a.recurrence === 'single_date' &&
          b.recurrence === 'single_date' &&
          a.specificDate &&
          b.specificDate &&
          a.specificDate !== b.specificDate
        ) {
          continue;
        }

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
 * v1.1 운영 경고(warning) 감지기:
 * 1) buffer_violation: 동일 공간에서 앞뒤 일정 간격이 turnaroundBufferMin 미만(단, 비겹침)
 * 2) noise_interference: 동일 noiseZone 내 loud 일정과 isQuietRoom(정숙실) 일정이 동시간대 겹침
 */
export function detectOperationalWarnings(
  rooms: RoomSpec[],
  bookings: BookingItem[],
): RoomConflict[] {
  const roomMap = new Map<string, RoomSpec>(rooms.map((r) => [r.id, r]));
  const warnings: RoomConflict[] = [];

  // 1) 전환 버퍼 위반 체크
  const byRoomDay = new Map<string, BookingItem[]>();
  for (const b of bookings) {
    if (!roomMap.has(b.roomId)) continue;
    const key = `${b.roomId}::${b.day}`;
    const list = byRoomDay.get(key);
    if (list) list.push(b);
    else byRoomDay.set(key, [b]);
  }

  for (const [, list] of byRoomDay) {
    if (list.length < 2) continue;
    const room = roomMap.get(list[0].roomId)!;
    const buffer = room.turnaroundBufferMin ?? 0;
    if (buffer <= 0) continue;

    const sorted = [...list].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
    for (let i = 0; i < sorted.length - 1; i++) {
      const prev = sorted[i];
      const next = sorted[i + 1];
      const gap = next.startMin - prev.endMin;
      if (gap >= 0 && gap < buffer) {
        const pairIds = [prev.id, next.id].sort();
        warnings.push({
          id: `buffer:${pairIds[0]}:${pairIds[1]}`,
          type: 'buffer_violation',
          severity: 'warning',
          roomId: room.id,
          day: prev.day,
          bookingIds: pairIds,
          summary: `${room.name} ${DAY_LABELS[prev.day]} 전환 여유 부족 (${gap}분 < 권장 ${buffer}분): [${prev.title}] → [${next.title}]`,
        });
      }
    }
  }

  // 2) 인접 구역 소음 간섭 경고
  const byDay = new Map<DayOfWeek, BookingItem[]>();
  for (const b of bookings) {
    const list = byDay.get(b.day);
    if (list) list.push(b);
    else byDay.set(b.day, [b]);
  }

  for (const [day, list] of byDay) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const roomA = roomMap.get(a.roomId);
      if (!roomA || !roomA.noiseZone) continue;

      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (a.roomId === b.roomId) continue;
        const roomB = roomMap.get(b.roomId);
        if (!roomB || roomB.noiseZone !== roomA.noiseZone) continue;

        const aIsLoud = a.noiseLevel === 'loud';
        const bIsLoud = b.noiseLevel === 'loud';
        const aNeedsQuiet = Boolean(roomA.isQuietRoom) || a.noiseLevel === 'quiet';
        const bNeedsQuiet = Boolean(roomB.isQuietRoom) || b.noiseLevel === 'quiet';

        const interference = (aIsLoud && bNeedsQuiet) || (bIsLoud && aNeedsQuiet);
        if (!interference) continue;

        const overlap = getOverlapRange(a.startMin, a.endMin, b.startMin, b.endMin);
        if (!overlap) continue;

        const quietBooking = aNeedsQuiet ? a : b;
        const loudBooking = aNeedsQuiet ? b : a;
        const quietRoom = roomMap.get(quietBooking.roomId)!;
        const loudRoom = roomMap.get(loudBooking.roomId)!;
        const pairIds = [a.id, b.id].sort();

        warnings.push({
          id: `noise:${pairIds[0]}:${pairIds[1]}`,
          type: 'noise_interference',
          severity: 'warning',
          roomId: quietRoom.id,
          day,
          bookingIds: pairIds,
          overlapRange: overlap,
          summary: `소음 간섭 주의 (${DAY_LABELS[day]} ${formatTimeRange(overlap.startMin, overlap.endMin)}): 인접 ${loudRoom.name} [${loudBooking.title}] ↔ 정숙 공간 ${quietRoom.name} [${quietBooking.title}]`,
        });
      }
    }
  }

  return warnings;
}

export function detectAllRoomIssues(
  rooms: RoomSpec[],
  bookings: BookingItem[],
): {
  critical: RoomConflict[];
  warnings: RoomConflict[];
  all: RoomConflict[];
} {
  const critical = detectRoomConflicts(rooms, bookings);
  const warnings = detectOperationalWarnings(rooms, bookings);
  return {
    critical,
    warnings,
    all: [...critical, ...warnings],
  };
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

/**
 * 키보드·모바일 접근성용: 특정 예약이 즉시 이동 가능한 무충돌 빈 슬롯 Top N 추천
 */
export function findRecommendedFreeSlots(
  booking: Pick<BookingItem, 'id' | 'roomId' | 'day' | 'startMin' | 'endMin' | 'attendees' | 'requiredEquipment' | 'priority'>,
  rooms: RoomSpec[],
  allBookings: BookingItem[],
  limit = 4,
): Array<{
  roomId: string;
  roomName: string;
  day: DayOfWeek;
  startMin: number;
  endMin: number;
  tag: string;
  score: number;
}> {
  const duration = Math.max(30, booking.endMin - booking.startMin);
  const days = booking.priority === 4 ? DAY_ORDER : WEEKDAY_ORDER;
  const results: Array<{
    roomId: string;
    roomName: string;
    day: DayOfWeek;
    startMin: number;
    endMin: number;
    tag: string;
    score: number;
  }> = [];

  const isFree = (roomId: string, day: DayOfWeek, s: number, e: number) =>
    !allBookings.some(
      (b) =>
        b.id !== booking.id &&
        b.roomId === roomId &&
        b.day === day &&
        intervalsOverlap(b.startMin, b.endMin, s, e),
    );

  for (const room of rooms) {
    const compat = checkRoomCompatibility(booking, room);
    if (!compat.compatible) continue;

    for (const day of days) {
      for (const preset of TIME_SLOT_PRESETS) {
        const s = preset.startMin;
        const e = s + duration;
        if (booking.priority === 4 && day !== 'sat' && s < 960) continue;
        if (
          room.id === booking.roomId &&
          day === booking.day &&
          s === booking.startMin
        ) {
          continue;
        }
        if (!isFree(room.id, day, s, e)) continue;

        const sameTime = day === booking.day && s === booking.startMin;
        const sameRoom = room.id === booking.roomId;
        const timeDist = Math.abs(s - booking.startMin);
        const dayDist = Math.abs(DAY_ORDER.indexOf(day) - DAY_ORDER.indexOf(booking.day));

        let score = 0;
        let tag = '대체 공간·시간';
        if (sameTime && !sameRoom) {
          score = 10 + Math.floor((room.maxCapacity - booking.attendees) / 20);
          tag = '동일 시간 · 대체 공간';
        } else if (sameRoom && day === booking.day) {
          score = 20 + Math.floor(timeDist / 10);
          tag = '동일 공간 · 인접 교시';
        } else if (sameRoom) {
          score = 45 + dayDist * 10 + Math.floor(timeDist / 30);
          tag = '동일 공간 · 다른 요일';
        } else {
          score = 80 + dayDist * 15 + Math.floor(timeDist / 30);
        }

        results.push({
          roomId: room.id,
          roomName: room.name,
          day,
          startMin: s,
          endMin: e,
          tag,
          score,
        });
      }
    }
  }

  return results.sort((a, b) => a.score - b.score).slice(0, limit);
}
