import {
  BookingItem,
  DAY_FULL_LABELS,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  ResolutionMove,
  ResolutionOption,
  RoomSpec,
  TIME_SLOT_PRESETS,
  WEEKDAY_ORDER,
  formatTimeRange,
} from '../../types/roomSync';
import {
  checkRoomCompatibility,
  detectRoomConflicts,
  intervalsOverlap,
  verifyResolutionIntegrity,
} from './roomConflictDetector';

interface CandidatePlacement {
  roomId: string;
  day: DayOfWeek;
  startMin: number;
  endMin: number;
  cost: number;
  reason: string;
}

/**
 * 담당 부서 메신저 전달용 정중한 변경 협의 문구 생성
 */
export function generateDepartmentNotice(
  booking: BookingItem,
  fromRoomName: string,
  toRoomName: string,
  toDay: DayOfWeek,
  toStartMin: number,
  toEndMin: number,
  reason: string,
): string {
  const fromTime = `${DAY_FULL_LABELS[booking.day]} ${formatTimeRange(booking.startMin, booking.endMin)}`;
  const toTime = `${DAY_FULL_LABELS[toDay]} ${formatTimeRange(toStartMin, toEndMin)}`;
  const sameRoom = fromRoomName === toRoomName;
  const sameTime =
    booking.day === toDay && booking.startMin === toStartMin && booking.endMin === toEndMin;

  let changeDetail = '';
  if (!sameRoom && sameTime) {
    changeDetail = `사용 공간만 [${fromRoomName} → ${toRoomName}]으로 조정(시간 동일: ${toTime})`;
  } else if (sameRoom && !sameTime) {
    changeDetail = `공간(${toRoomName})은 유지하고 시간만 [${fromTime} → ${toTime}]으로 조정`;
  } else {
    changeDetail = `[${fromRoomName} ${fromTime}] → [${toRoomName} ${toTime}]으로 조정`;
  }

  return `[공간 대관 조정 협의 안내] 안녕하세요, ${booking.department} ${booking.requester} 선생님. '${booking.title}' 일정이 ${reason} 사유로 중복/제한이 확인되어 ${changeDetail}안을 제안드립니다. 수용인원(${booking.attendees}명)과 필수 장비 조건을 모두 충족하는 빈 슬롯으로 확인되었으니 검토 후 회신 부탁드립니다. 감사합니다.`;
}

function isSlotFree(
  bookings: BookingItem[],
  excludeId: string,
  roomId: string,
  day: DayOfWeek,
  startMin: number,
  endMin: number,
): boolean {
  for (const b of bookings) {
    if (b.id === excludeId) continue;
    if (b.roomId !== roomId || b.day !== day) continue;
    if (intervalsOverlap(b.startMin, b.endMin, startMin, endMin)) {
      return false;
    }
  }
  return true;
}

/**
 * 예약의 우선순위와 성격에 따라 탐색할 후보 시간 슬롯 목록 생성
 */
function buildCandidateTimeWindows(booking: BookingItem): Array<{ startMin: number; endMin: number }> {
  const duration = Math.max(30, booking.endMin - booking.startMin);
  const seen = new Set<string>();
  const windows: Array<{ startMin: number; endMin: number }> = [];

  const add = (s: number, e: number) => {
    if (s < 480 || e > 1320 || e <= s) return;
    const key = `${s}-${e}`;
    if (!seen.has(key)) {
      seen.add(key);
      windows.push({ startMin: s, endMin: e });
    }
  };

  // 1) 원래 시각 유지 후보
  add(booking.startMin, booking.endMin);

  // 2) 표준 교시·방과후·야간 프리셋 (원래 duration 유지 또는 프리셋 구간)
  for (const preset of TIME_SLOT_PRESETS) {
    // 외부개방(P4)은 정규수업 시간대(1~6교시 평일)를 피하도록 뒤쪽 가중치로 처리하되 후보에는 포함
    add(preset.startMin, preset.startMin + duration);
    if (preset.endMin - preset.startMin === duration) {
      add(preset.startMin, preset.endMin);
    }
  }

  // 3) 원래 시각 기준 ±30분, ±60분, ±90분, ±120분 미세 이동
  for (const delta of [30, -30, 60, -60, 90, -90, 120, -120]) {
    add(booking.startMin + delta, booking.endMin + delta);
  }

  return windows;
}

function dayDistance(a: DayOfWeek, b: DayOfWeek): number {
  return Math.abs(DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
}

function findBestPlacement(
  booking: BookingItem,
  rooms: RoomSpec[],
  currentBookings: BookingItem[],
  strategy: 'room_first' | 'time_first',
): CandidatePlacement | null {
  const candidateDays: DayOfWeek[] =
    booking.priority === 4 ? DAY_ORDER : booking.day === 'sat' ? DAY_ORDER : WEEKDAY_ORDER;

  const timeWindows = buildCandidateTimeWindows(booking);
  let best: CandidatePlacement | null = null;

  for (const room of rooms) {
    const compat = checkRoomCompatibility(booking, room);
    if (!compat.compatible) continue;

    const isSameRoom = room.id === booking.roomId;
    // 적정 여유 정원(너무 과도하게 큰 강당보다는 유사 규모 공간 선호)
    const capacityWastePenalty = Math.min(80, Math.floor((room.maxCapacity - booking.attendees) / 10));

    for (const day of candidateDays) {
      const dDist = dayDistance(booking.day, day);
      for (const win of timeWindows) {
        // 외부개방(P4)은 평일 1~6교시(09:00~15:30) 배정 방지 (교내 수업 보호)
        if (booking.priority === 4 && day !== 'sat' && win.startMin < 960) {
          continue;
        }
        // 정규 방과후/동아리(P3)는 가급적 19:00 이전 선호
        const latePenalty = booking.priority !== 4 && win.endMin > 1140 ? 450 : 0;

        if (!isSlotFree(currentBookings, booking.id, room.id, day, win.startMin, win.endMin)) {
          continue;
        }

        const timeDiff = Math.abs(win.startMin - booking.startMin);
        const isSameDay = day === booking.day;
        const isSameTime = isSameDay && timeDiff === 0;

        // 원래 위치 그대로인데 호출되었다면 이미 유효하지 않은 것이므로 skip
        if (isSameRoom && isSameTime) continue;

        let cost = 0;
        let reason = '';

        if (strategy === 'room_first') {
          // 대안 A: 원래 시간대 유지 최우선 -> 빈 대체 특별실 탐색
          // 같은 시간대 다른 공간 = 매우 낮은 비용
          cost += isSameRoom ? 0 : 120;
          cost += isSameDay ? 0 : 900 + dDist * 180;
          cost += timeDiff * 8;
          cost += capacityWastePenalty + latePenalty;

          if (!isSameRoom && isSameTime) {
            reason = `기존 시간대(${DAY_LABELS[day]} ${formatTimeRange(win.startMin, win.endMin)})를 유지하고 조건 충족 대체 공간으로 이동`;
          } else if (!isSameRoom) {
            reason = `조건 충족 대체 공간 및 인접 빈 시간대로 조정`;
          } else {
            reason = `동일 공간 내 인접 빈 시간대로 이동`;
          }
        } else {
          // 대안 B: 원래 요청 공간 유지 최우선 -> 전후 빈 시간대 또는 대체 요일 최소 이동
          cost += isSameRoom ? 0 : 2400;
          cost += isSameDay ? 0 : 320 + dDist * 110;
          cost += timeDiff * 2.5;
          cost += capacityWastePenalty + latePenalty;

          if (isSameRoom && isSameDay) {
            reason = `기존 요청 공간(${room.name})을 유지하고 동일 요일 빈 시간대로 최소 이동`;
          } else if (isSameRoom) {
            reason = `기존 요청 공간(${room.name})을 유지하고 대체 요일(${DAY_LABELS[day]}) 빈 슬롯으로 이동`;
          } else {
            reason = `기존 공간의 조건/슬롯 한계로 조건 충족 대체 공간으로 이동`;
          }
        }

        if (!best || cost < best.cost) {
          best = {
            roomId: room.id,
            day,
            startMin: win.startMin,
            endMin: win.endMin,
            cost,
            reason,
          };
        }
      }
    }
  }

  return best;
}

/**
 * 단일 전략(room_first 또는 time_first)에 대해 100% 결정론적 오프라인 무충돌 솔버 실행
 * - P1 (priority === 1 || locked === true) 절대 이동 불가
 * - 충돌에 연루된 예약 중 낮은 우선순위(P4 -> P3 -> P2)부터 재배정
 */
export function solveConflictsLocally(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  strategy: 'room_first' | 'time_first',
): ResolutionOption {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const working: BookingItem[] = bookings.map((b) => ({
    ...b,
    locked: b.priority === 1 ? true : b.locked,
  }));
  const originalMap = new Map(bookings.map((b) => [b.id, b]));
  const moveReasonMap = new Map<string, { conflictReason: string; placementReason: string }>();
  const unresolvedSet = new Set<string>();

  // 최대 반복 횟수 제한 (무한루프 방지)
  const MAX_ITERATIONS = bookings.length * 3 + 20;

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    const conflicts = detectRoomConflicts(rooms, working);
    if (conflicts.length === 0) break;

    // 1. 정원 초과 / 장비 부족 / 외부개방 위반 / 잘못된 공간 같은 개별 위반 먼저 해결
    const singleConflict = conflicts.find(
      (c) => c.type !== 'time_overlap' && !unresolvedSet.has(c.bookingIds[0]),
    );

    let targetBookingId: string | null = null;
    let conflictReason = '';

    if (singleConflict) {
      const candidateId = singleConflict.bookingIds[0];
      const candidate = working.find((b) => b.id === candidateId);
      if (candidate && candidate.priority !== 1 && !candidate.locked) {
        targetBookingId = candidate.id;
        if (singleConflict.type === 'capacity_exceeded') {
          conflictReason = `수용인원 초과(${singleConflict.capacityDelta?.attendees}명 > ${singleConflict.capacityDelta?.maxCapacity}명)`;
        } else if (singleConflict.type === 'equipment_missing') {
          conflictReason = `필수 장비 미충족(${singleConflict.missingEquipment?.join(', ')})`;
        } else if (singleConflict.type === 'external_restricted') {
          conflictReason = '외부 개방 비허용 특별실 제한';
        } else {
          conflictReason = '공간 배정 오류';
        }
      } else {
        unresolvedSet.add(candidateId);
        continue;
      }
    } else {
      // 2. 시간 겹침 충돌 해결: 연루된 두 예약 중 이동 가능한 낮은 우선순위 선택
      const overlapConflict = conflicts.find(
        (c) =>
          c.type === 'time_overlap' &&
          c.bookingIds.some((id) => {
            const b = working.find((item) => item.id === id);
            return b && b.priority !== 1 && !b.locked && !unresolvedSet.has(id);
          }),
      );

      if (!overlapConflict) break;

      const pair = overlapConflict.bookingIds
        .map((id) => working.find((b) => b.id === id)!)
        .filter(Boolean);

      // 우선순위 숫자 큰 것(P4 > P3 > P2) 우선 이동, 동률이면 인원 적은 것/나중 ID 이동
      const movable = pair
        .filter((b) => b.priority !== 1 && !b.locked && !unresolvedSet.has(b.id))
        .sort((a, b) => {
          if (b.priority !== a.priority) return b.priority - a.priority;
          if (a.attendees !== b.attendees) return a.attendees - b.attendees;
          return b.id.localeCompare(a.id);
        });

      if (movable.length === 0) break;

      const chosen = movable[0];
      const other = pair.find((p) => p.id !== chosen.id);
      targetBookingId = chosen.id;
      conflictReason = other
        ? `상위/선행 일정([P${other.priority}] ${other.title})과의 시간 중복`
        : '동일 공간 시간 중복';
    }

    if (!targetBookingId) break;

    const idx = working.findIndex((b) => b.id === targetBookingId);
    if (idx === -1) break;
    const booking = working[idx];

    const best = findBestPlacement(booking, rooms, working, strategy);
    if (!best) {
      unresolvedSet.add(booking.id);
      continue;
    }

    working[idx] = {
      ...booking,
      roomId: best.roomId,
      day: best.day,
      startMin: best.startMin,
      endMin: best.endMin,
    };

    moveReasonMap.set(booking.id, {
      conflictReason,
      placementReason: best.reason,
    });
  }

  // 변경 diff 및 협의 문구 구성
  const moves: ResolutionMove[] = [];
  let roomChanges = 0;
  let timeChanges = 0;
  let totalShiftMinutes = 0;

  for (const updated of working) {
    const orig = originalMap.get(updated.id);
    if (!orig) continue;
    const changed =
      orig.roomId !== updated.roomId ||
      orig.day !== updated.day ||
      orig.startMin !== updated.startMin ||
      orig.endMin !== updated.endMin;

    if (!changed) continue;

    const fromRoomName = roomMap.get(orig.roomId)?.name ?? orig.roomId;
    const toRoomName = roomMap.get(updated.roomId)?.name ?? updated.roomId;

    if (orig.roomId !== updated.roomId) roomChanges++;
    if (orig.day !== updated.day || orig.startMin !== updated.startMin) {
      timeChanges++;
      totalShiftMinutes +=
        Math.abs(updated.startMin - orig.startMin) + dayDistance(orig.day, updated.day) * 60;
    }

    const meta = moveReasonMap.get(updated.id);
    const conflictReason = meta?.conflictReason ?? '공간 대관 충돌 해소';
    const placementReason = meta?.placementReason ?? '조건 충족 가용 슬롯으로 재배정';

    moves.push({
      bookingId: updated.id,
      bookingTitle: updated.title,
      department: updated.department,
      requester: updated.requester,
      priority: updated.priority,
      from: {
        roomId: orig.roomId,
        roomName: fromRoomName,
        day: orig.day,
        startMin: orig.startMin,
        endMin: orig.endMin,
      },
      to: {
        roomId: updated.roomId,
        roomName: toRoomName,
        day: updated.day,
        startMin: updated.startMin,
        endMin: updated.endMin,
      },
      reason: `${conflictReason} → ${placementReason}`,
      noticeText: generateDepartmentNotice(
        orig,
        fromRoomName,
        toRoomName,
        updated.day,
        updated.startMin,
        updated.endMin,
        conflictReason,
      ),
    });
  }

  const integrity = verifyResolutionIntegrity(rooms, bookings, working);

  const isRoomFirst = strategy === 'room_first';
  return {
    id: isRoomFirst ? 'optionRoomFirst' : 'optionTimeFirst',
    strategy,
    label: isRoomFirst ? '대안 A · 대체 특별실 우선 배정' : '대안 B · 시간 슬롯 최소 이동',
    description: isRoomFirst
      ? '원래 신청 시간대를 최대한 유지하고, 수용인원·장비 조건을 충족하는 빈 대체 특별실로 이동합니다.'
      : '원래 요청 특별실을 최대한 유지하고, 전후 빈 시간대 또는 대체 요일로 최소 이동합니다.',
    moves,
    resolvedBookings: working,
    remainingConflicts: integrity.remainingConflicts,
    p1Intact: integrity.p1Intact,
    unresolvedBookingIds: Array.from(unresolvedSet),
    stats: {
      movedCount: moves.length,
      roomChanges,
      timeChanges,
      totalShiftMinutes,
    },
  };
}

/**
 * 대안 A + 대안 B를 한 번에 생성하는 오프라인 풀 솔버
 */
export function solveAllOptionsLocally(
  rooms: RoomSpec[],
  bookings: BookingItem[],
): {
  optionRoomFirst: ResolutionOption;
  optionTimeFirst: ResolutionOption;
} {
  return {
    optionRoomFirst: solveConflictsLocally(rooms, bookings, 'room_first'),
    optionTimeFirst: solveConflictsLocally(rooms, bookings, 'time_first'),
  };
}
