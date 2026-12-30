import {
  BookingItem,
  DAY_FULL_LABELS,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  ResolutionMove,
  ResolutionOption,
  RoomSpec,
  SolverConstraints,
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

  add(booking.startMin, booking.endMin);

  for (const preset of TIME_SLOT_PRESETS) {
    add(preset.startMin, preset.startMin + duration);
    if (preset.endMin - preset.startMin === duration) {
      add(preset.startMin, preset.endMin);
    }
  }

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
  constraints?: SolverConstraints,
): CandidatePlacement | null {
  const excludedDays = new Set(constraints?.excludedDaysByBooking?.[booking.id] ?? []);
  const preferredRoomId = constraints?.preferredRoomByBooking?.[booking.id];
  const preferredDay = constraints?.preferredDayByBooking?.[booking.id];

  const baseDays: DayOfWeek[] =
    booking.priority === 4 ? DAY_ORDER : booking.day === 'sat' ? DAY_ORDER : WEEKDAY_ORDER;
  const candidateDays = baseDays.filter((d) => !excludedDays.has(d));
  const effectiveDays = candidateDays.length > 0 ? candidateDays : baseDays;

  const timeWindows = buildCandidateTimeWindows(booking);
  let best: CandidatePlacement | null = null;

  const blockedRooms = new Set(constraints?.blockedRoomIds ?? []);
  for (const room of rooms) {
    if (blockedRooms.has(room.id)) continue;
    const compat = checkRoomCompatibility(booking, room);
    if (!compat.compatible) continue;

    const isSameRoom = room.id === booking.roomId;
    const capacityWastePenalty = Math.min(80, Math.floor((room.maxCapacity - booking.attendees) / 10));
    const preferredRoomBonus = preferredRoomId ? (room.id === preferredRoomId ? -3200 : 800) : 0;

    for (const day of effectiveDays) {
      const dDist = dayDistance(booking.day, day);
      const preferredDayBonus = preferredDay ? (day === preferredDay ? -2400 : 800) : 0;

      for (const win of timeWindows) {
        if (booking.priority === 4 && day !== 'sat' && win.startMin < 960) {
          continue;
        }
        const latePenalty = booking.priority !== 4 && win.endMin > 1140 ? 450 : 0;

        if (!isSlotFree(currentBookings, booking.id, room.id, day, win.startMin, win.endMin)) {
          continue;
        }

        const timeDiff = Math.abs(win.startMin - booking.startMin);
        const isSameDay = day === booking.day;
        const isSameTime = isSameDay && timeDiff === 0;

        // 제약 조건에 의해 특정 선호 공간/요일이 지정된 경우 외에는 원래 위치 건너뜀
        if (isSameRoom && isSameTime && !preferredRoomId && !preferredDay) continue;

        let cost = preferredRoomBonus + preferredDayBonus;
        let reason = '';

        if (strategy === 'room_first') {
          cost += isSameRoom ? 0 : 120;
          cost += isSameDay ? 0 : 900 + dDist * 180;
          cost += timeDiff * 8;
          cost += capacityWastePenalty + latePenalty;

          if (preferredRoomId && room.id === preferredRoomId) {
            reason = `추가 조건 반영: 요청하신 선호 공간(${room.name})의 빈 슬롯으로 배정`;
          } else if (preferredDay && day === preferredDay) {
            reason = `추가 조건 반영: 요청하신 ${DAY_LABELS[day]}요일 빈 슬롯으로 배정`;
          } else if (!isSameRoom && isSameTime) {
            reason = `기존 시간대(${DAY_LABELS[day]} ${formatTimeRange(win.startMin, win.endMin)})를 유지하고 조건 충족 대체 공간으로 이동`;
          } else if (!isSameRoom) {
            reason = `조건 충족 대체 공간 및 인접 빈 시간대로 조정`;
          } else {
            reason = `동일 공간 내 인접 빈 시간대로 이동`;
          }
        } else {
          cost += isSameRoom ? 0 : 2400;
          cost += isSameDay ? 0 : 320 + dDist * 110;
          cost += timeDiff * 2.5;
          cost += capacityWastePenalty + latePenalty;

          if (preferredDay && day === preferredDay) {
            reason = `추가 조건 반영: 요청하신 ${DAY_LABELS[day]}요일 빈 슬롯으로 배정`;
          } else if (preferredRoomId && room.id === preferredRoomId) {
            reason = `추가 조건 반영: 요청하신 선호 공간(${room.name})으로 배정`;
          } else if (isSameRoom && isSameDay) {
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
 * 한국어 대화형 미세조정 지시문에서 로컬 솔버 제약 조건 자동 추출
 * 예: "배드민턴부는 목요일 말고 금요일로 옮겨줘", "방송반은 다목적실로 배정해줘"
 */
export function parseRefinementInstructionToConstraints(
  instruction: string,
  rooms: RoomSpec[],
  bookings: BookingItem[],
): { constraints: SolverConstraints; matchedSummary: string[] } {
  const constraints: SolverConstraints = {
    pinnedBookingIds: [],
    excludedDaysByBooking: {},
    preferredRoomByBooking: {},
    preferredDayByBooking: {},
  };
  const matchedSummary: string[] = [];

  const clauses = instruction
    .split(/[,.\n]|그리고|하고/)
    .map((c) => c.trim())
    .filter(Boolean);

  const dayPatterns: Array<[RegExp, DayOfWeek, string]> = [
    [/월요일|월\s*방과후|월\s*\d|\b월\b/, 'mon', '월요일'],
    [/화요일|화\s*방과후|화\s*\d|\b화\b/, 'tue', '화요일'],
    [/수요일|수\s*방과후|수\s*\d|\b수\b/, 'wed', '수요일'],
    [/목요일|목\s*방과후|목\s*\d|\b목\b/, 'thu', '목요일'],
    [/금요일|금\s*방과후|금\s*\d|\b금\b/, 'fri', '금요일'],
    [/토요일|\b토\b/, 'sat', '토요일'],
  ];

  const genericStopwords = new Set([
    '방과후',
    '늘봄',
    '동아리',
    '교실',
    '특강',
    '수업',
    '정기',
    '개방',
    '지역',
    '학교',
    '학년',
    '자율',
    '창체',
  ]);

  for (const clause of clauses) {
    // 1. 대상 예약 매칭 (유의미한 키워드 매칭 점수가 가장 높은 비고정 예약 선택)
    const movableBookings = bookings.filter((b) => b.priority !== 1 && !b.locked);
    let matchedBooking: BookingItem | undefined;
    let bestScore = 0;

    for (const b of movableBookings) {
      let score = 0;
      if (clause.includes(b.title)) {
        score += 100;
      } else {
        const tokens = b.title
          .replace(/[()·\-]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 2);
        for (const tok of tokens) {
          if (clause.includes(tok)) {
            score += genericStopwords.has(tok) ? 1 : 10 + tok.length;
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        matchedBooking = b;
      }
    }

    if (!matchedBooking || bestScore < 10) continue;

    // 2. 고정(pin) 요청
    if (/고정|옮기지\s*말|이동\s*금지|유지/.test(clause) && !/말고/.test(clause)) {
      constraints.pinnedBookingIds!.push(matchedBooking.id);
      matchedSummary.push(`'${matchedBooking.title}' 현재 위치 우선 고정`);
      continue;
    }

    // 3. 선호 공간 매칭
    const targetRoom = rooms.find(
      (r) => clause.includes(r.name) || clause.includes(r.name.replace(/\(.*\)/, '')),
    );
    if (targetRoom) {
      constraints.preferredRoomByBooking![matchedBooking.id] = targetRoom.id;
      matchedSummary.push(`'${matchedBooking.title}' → 선호 공간 [${targetRoom.name}] 지정`);
    }

    // 4. 제외 요일 ("X요일 말고/제외") 및 선호 요일 ("Y요일로/Y요일에")
    for (const [rx, dayCode, label] of dayPatterns) {
      if (!rx.test(clause)) continue;
      const exclRx = new RegExp(`${label.slice(0, 1)}(?:요일)?\\s*(?:말고|제외|안|불가|피해)`);
      if (exclRx.test(clause)) {
        const prev = constraints.excludedDaysByBooking![matchedBooking.id] ?? [];
        if (!prev.includes(dayCode)) prev.push(dayCode);
        constraints.excludedDaysByBooking![matchedBooking.id] = prev;
        matchedSummary.push(`'${matchedBooking.title}' → ${label} 제외`);
      } else {
        constraints.preferredDayByBooking![matchedBooking.id] = dayCode;
        matchedSummary.push(`'${matchedBooking.title}' → 선호 요일 [${label}] 지정`);
      }
    }
  }

  return { constraints, matchedSummary };
}

/**
 * 단일 전략(room_first 또는 time_first)에 대해 100% 결정론적 오프라인 무충돌 솔버 실행
 */
export function solveConflictsLocally(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  strategy: 'room_first' | 'time_first',
  constraints?: SolverConstraints,
): ResolutionOption {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const pinnedSet = new Set(constraints?.pinnedBookingIds ?? []);
  const working: BookingItem[] = bookings.map((b) => ({
    ...b,
    locked: b.priority === 1 ? true : b.locked,
  }));
  const originalMap = new Map(bookings.map((b) => [b.id, b]));
  const moveReasonMap = new Map<string, { conflictReason: string; placementReason: string }>();
  const unresolvedSet = new Set<string>();

  // 0단계: 사용자가 명시적 선호 공간/선호 요일을 지정한 예약이 있다면 먼저 희망 위치로 이동 시도
  const explicitTargetIds = new Set<string>([
    ...Object.keys(constraints?.preferredRoomByBooking ?? {}),
    ...Object.keys(constraints?.preferredDayByBooking ?? {}),
  ]);

  for (const bookingId of explicitTargetIds) {
    const idx = working.findIndex((b) => b.id === bookingId);
    if (idx === -1) continue;
    const booking = working[idx];
    if (booking.priority === 1 || booking.locked) continue;

    const best = findBestPlacement(booking, rooms, working, strategy, constraints);
    if (best) {
      working[idx] = {
        ...booking,
        roomId: best.roomId,
        day: best.day,
        startMin: best.startMin,
        endMin: best.endMin,
      };
      moveReasonMap.set(booking.id, {
        conflictReason: '담당자 추가 조정 조건 반영',
        placementReason: best.reason,
      });
    }
  }

  const MAX_ITERATIONS = bookings.length * 3 + 20;

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    const conflicts = detectRoomConflicts(rooms, working);
    if (conflicts.length === 0) break;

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

      const movable = pair
        .filter((b) => b.priority !== 1 && !b.locked && !unresolvedSet.has(b.id))
        .sort((a, b) => {
          // 사용자가 pin 한 예약은 가급적 이동 후순위
          const aPin = pinnedSet.has(a.id) ? 1 : 0;
          const bPin = pinnedSet.has(b.id) ? 1 : 0;
          if (aPin !== bPin) return aPin - bPin;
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

    const best = findBestPlacement(booking, rooms, working, strategy, constraints);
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

export function solveAllOptionsLocally(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  constraints?: SolverConstraints,
): {
  optionRoomFirst: ResolutionOption;
  optionTimeFirst: ResolutionOption;
} {
  return {
    optionRoomFirst: solveConflictsLocally(rooms, bookings, 'room_first', constraints),
    optionTimeFirst: solveConflictsLocally(rooms, bookings, 'time_first', constraints),
  };
}
