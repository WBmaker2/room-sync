import {
  AcademicBlockout,
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  RoomConflict,
  RoomSpec,
  addDaysToDateStr,
  formatTimeRange,
} from '../../types/roomSync';
import { solveConflictsLocally } from './localRoomSolver';

export interface WeekBlockoutEvaluation {
  activeBlockouts: AcademicBlockout[];
  suppressedBookings: Array<{ booking: BookingItem; blockout: AcademicBlockout }>;
  activeBookings: BookingItem[];
  maintenanceConflicts: RoomConflict[];
  maintenanceRoomIds: string[];
}

function isRoomTargeted(blockout: AcademicBlockout, roomId: string): boolean {
  return blockout.roomIds === 'all' || blockout.roomIds.includes(roomId);
}

/**
 * 특정 주차(weekStartMonday)에 학사 블랙아웃(시험·공휴일·시설공사)을 적용해
 * 1) exam/holiday로 자동 보류되는 일정 분리
 * 2) maintenance(공사/점검) 공간에 잡힌 일정을 room_maintenance 충돌로 감지
 */
export function evaluateBlockoutsForWeek(
  rooms: RoomSpec[],
  weekBookings: BookingItem[],
  blockouts: AcademicBlockout[],
  weekStartMonday: string | null,
): WeekBlockoutEvaluation {
  if (!weekStartMonday || blockouts.length === 0) {
    return {
      activeBlockouts: [],
      suppressedBookings: [],
      activeBookings: weekBookings,
      maintenanceConflicts: [],
      maintenanceRoomIds: [],
    };
  }

  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const dateByDay = new Map<DayOfWeek, string>();
  DAY_ORDER.forEach((d, idx) => {
    dateByDay.set(d, addDaysToDateStr(weekStartMonday, idx));
  });
  const weekEndSat = addDaysToDateStr(weekStartMonday, 5);

  const activeBlockouts = blockouts.filter(
    (blk) => blk.startDate <= weekEndSat && blk.endDate >= weekStartMonday,
  );

  if (activeBlockouts.length === 0) {
    return {
      activeBlockouts: [],
      suppressedBookings: [],
      activeBookings: weekBookings,
      maintenanceConflicts: [],
      maintenanceRoomIds: [],
    };
  }

  const suppressedBookings: Array<{ booking: BookingItem; blockout: AcademicBlockout }> = [];
  const activeBookings: BookingItem[] = [];
  const maintenanceConflicts: RoomConflict[] = [];
  const maintenanceRoomIdSet = new Set<string>();

  for (const blk of activeBlockouts) {
    if (blk.type === 'maintenance') {
      if (blk.roomIds === 'all') {
        rooms.forEach((r) => maintenanceRoomIdSet.add(r.id));
      } else {
        blk.roomIds.forEach((id) => maintenanceRoomIdSet.add(id));
      }
    }
  }

  for (const booking of weekBookings) {
    const dayDate =
      booking.recurrence === 'single_date' && booking.specificDate
        ? booking.specificDate
        : dateByDay.get(booking.day);

    if (!dayDate) {
      activeBookings.push(booking);
      continue;
    }

    // 1) 시험/공휴일 보류 매칭
    const suppressMatch = activeBlockouts.find(
      (blk) =>
        (blk.type === 'exam' || blk.type === 'holiday') &&
        dayDate >= blk.startDate &&
        dayDate <= blk.endDate &&
        isRoomTargeted(blk, booking.roomId) &&
        blk.blockedPriorities.includes(booking.priority),
    );

    if (suppressMatch) {
      suppressedBookings.push({ booking, blockout: suppressMatch });
      continue;
    }

    // 2) 공사/점검 통제 공간 매칭 -> 충돌 감지(대체 공간 이동 유도)
    const maintMatch = activeBlockouts.find(
      (blk) =>
        blk.type === 'maintenance' &&
        dayDate >= blk.startDate &&
        dayDate <= blk.endDate &&
        isRoomTargeted(blk, booking.roomId) &&
        blk.blockedPriorities.includes(booking.priority),
    );

    activeBookings.push(booking);

    if (maintMatch) {
      const roomName = roomMap.get(booking.roomId)?.name ?? booking.roomId;
      maintenanceConflicts.push({
        id: `maint:${maintMatch.id}:${booking.id}`,
        type: 'room_maintenance',
        severity: 'critical',
        roomId: booking.roomId,
        day: booking.day,
        bookingIds: [booking.id],
        blockoutTitle: maintMatch.title,
        summary: `${roomName} (${DAY_LABELS[booking.day]} ${formatTimeRange(booking.startMin, booking.endMin)}) [${booking.title}] 시설 공사·점검 통제 (${maintMatch.title})`,
      });
    }
  }

  return {
    activeBlockouts,
    suppressedBookings,
    activeBookings,
    maintenanceConflicts,
    maintenanceRoomIds: Array.from(maintenanceRoomIdSet),
  };
}

/**
 * 시설 공사·점검 중인 공간의 일정을 다른 가용 대체 공간으로 재배정하는 시뮬레이터
 */
export function buildMaintenanceRelocationPlan(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  blockedRoomIds: string[],
) {
  const blockedSet = new Set(blockedRoomIds);
  const availableRooms = rooms.filter((r) => !blockedSet.has(r.id));
  // 공사 공간에 배정된 일정은 P1이라도 임시 이동 가능하도록 unlocked 복제본으로 솔버 실행
  const tempBookings = bookings.map((b) =>
    blockedSet.has(b.roomId) ? { ...b, locked: false } : { ...b },
  );
  const solved = solveConflictsLocally(availableRooms, tempBookings, 'room_first', {
    blockedRoomIds,
  });
  return {
    ...solved,
    // P1 원본 플래그 복원
    resolvedBookings: solved.resolvedBookings.map((b) => ({
      ...b,
      locked: b.priority === 1 ? true : b.locked,
    })),
  };
}
