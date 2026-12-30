import {
  BookingItem,
  DAY_FULL_LABELS,
  DAY_LABELS,
  DayOfWeek,
  ResolutionMove,
  RoomConflict,
  RoomSpec,
  formatTimeRange,
} from '../../types/roomSync';
import {
  checkRoomCompatibility,
  detectRoomConflicts,
  intervalsOverlap,
} from './roomConflictDetector';
import { solveConflictsLocally } from './localRoomSolver';

export interface WeatherFallbackPlan {
  targetDay: DayOfWeek | 'all';
  affectedOutdoorCount: number;
  movedOutdoorIds: string[];
  moves: ResolutionMove[];
  resolvedBookings: BookingItem[];
  remainingConflicts: RoomConflict[];
  emergencyNoticeBundle: string;
}

/**
 * 우천·미세먼지·폭염 특보 시 야외(운동장) 일정을 실내 대체 공간(강당·다목적실 등)으로
 * 일괄 전환하고, 기존 실내 일정과의 충돌까지 자동 해결하는 시뮬레이터
 */
export function buildWeatherFallbackPlan(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  targetDay: DayOfWeek | 'all',
  reasonLabel = '우천·미세먼지 특보',
): WeatherFallbackPlan {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const outdoorRooms = rooms.filter((r) => r.category === 'outdoor');
  const outdoorRoomIds = new Set(outdoorRooms.map((r) => r.id));

  const targetOutdoorBookings = bookings.filter(
    (b) =>
      outdoorRoomIds.has(b.roomId) &&
      (targetDay === 'all' || b.day === targetDay),
  );

  if (targetOutdoorBookings.length === 0) {
    return {
      targetDay,
      affectedOutdoorCount: 0,
      movedOutdoorIds: [],
      moves: [],
      resolvedBookings: bookings.map((b) => ({ ...b })),
      remainingConflicts: detectRoomConflicts(rooms, bookings),
      emergencyNoticeBundle: '전환 대상 야외(운동장) 일정이 없습니다.',
    };
  }

  // 1단계: 야외 일정을 최우선 실내 대체 공간으로 전환 (가능하면 빈 공간, 불가피하면 강당/다목적실에 배정 후 P2~P4 조정)
  const working: BookingItem[] = bookings.map((b) => ({ ...b }));
  const movedOutdoorIds: string[] = [];

  for (const outdoorBooking of targetOutdoorBookings) {
    const srcRoom = roomMap.get(outdoorBooking.roomId);
    const fallbackIds =
      srcRoom?.weatherFallbackRoomIds && srcRoom.weatherFallbackRoomIds.length > 0
        ? srcRoom.weatherFallbackRoomIds
        : rooms
            .filter((r) => r.category !== 'outdoor')
            .sort((a, b) => b.maxCapacity - a.maxCapacity)
            .map((r) => r.id);

    const candidateRooms = fallbackIds
      .map((id) => roomMap.get(id))
      .filter((r): r is RoomSpec => Boolean(r));

    // 수용인원 조건 충족하는 빈 실내 공간 우선 선택
    let chosenRoom = candidateRooms.find((r) => {
      const compat = checkRoomCompatibility(
        { ...outdoorBooking, requiredEquipment: [] }, // 우천 전환 시 야외 체육시설 태그 유연 적용
        r,
      );
      if (!compat.compatible) return false;
      const busy = working.some(
        (other) =>
          other.id !== outdoorBooking.id &&
          other.roomId === r.id &&
          other.day === outdoorBooking.day &&
          intervalsOverlap(
            other.startMin,
            other.endMin,
            outdoorBooking.startMin,
            outdoorBooking.endMin,
          ),
      );
      return !busy;
    });

    // 빈 실내 공간이 없으면, P1 정규수업이 없는 대체 실내 공간을 선택 (P2~P4는 2단계에서 이동)
    if (!chosenRoom) {
      chosenRoom = candidateRooms.find((r) => {
        if (outdoorBooking.attendees > r.maxCapacity) return false;
        const hasP1 = working.some(
          (other) =>
            other.id !== outdoorBooking.id &&
            other.roomId === r.id &&
            other.day === outdoorBooking.day &&
            (other.priority === 1 || other.locked) &&
            intervalsOverlap(
              other.startMin,
              other.endMin,
              outdoorBooking.startMin,
              outdoorBooking.endMin,
            ),
        );
        return !hasP1;
      });
    }

    // 최후의 수단: 강당(최대 수용 실내)
    if (!chosenRoom && candidateRooms.length > 0) {
      chosenRoom = candidateRooms[0];
    }

    if (chosenRoom) {
      const idx = working.findIndex((b) => b.id === outdoorBooking.id);
      if (idx !== -1) {
        working[idx] = {
          ...working[idx],
          roomId: chosenRoom.id,
          // 우천 전환 시 실내 공간에 체육시설 태그가 없어도 대체 가능하도록 notes에 기록
          requiredEquipment: working[idx].requiredEquipment.filter((eq) =>
            chosenRoom!.equipment.includes(eq),
          ),
          notes: `${reasonLabel} 실내 대체 전환(${srcRoom?.name ?? '운동장'}→${chosenRoom.name})`,
        };
        movedOutdoorIds.push(outdoorBooking.id);
      }
    }
  }

  // 2단계: 실내 전환으로 발생한 연쇄 충돌(P2~P4)을 로컬 솔버로 0건 해소
  // (야외에서 전환된 P1은 이미 실내에 배치되었으며, 나머지 실내 P1은 불변 유지)
  const solved = solveConflictsLocally(rooms, working, 'room_first');
  const finalBookings = solved.resolvedBookings;

  // 원본 대비 모든 변경 사항(야외→실내 + 연쇄 실내 조정) diff 산출
  const origMap = new Map(bookings.map((b) => [b.id, b]));
  const moves: ResolutionMove[] = [];

  for (const updated of finalBookings) {
    const orig = origMap.get(updated.id);
    if (!orig) continue;
    const changed =
      orig.roomId !== updated.roomId ||
      orig.day !== updated.day ||
      orig.startMin !== updated.startMin ||
      orig.endMin !== updated.endMin;
    if (!changed) continue;

    const fromName = roomMap.get(orig.roomId)?.name ?? orig.roomId;
    const toName = roomMap.get(updated.roomId)?.name ?? updated.roomId;
    const isOutdoorMove = movedOutdoorIds.includes(updated.id);
    const reason = isOutdoorMove
      ? `${reasonLabel}로 야외(${fromName}) → 실내(${toName}) 긴급 전환`
      : `${reasonLabel} 실내 전환 연쇄 충돌 해소를 위한 대체 배치`;

    const noticeText = `[${reasonLabel} 긴급 공간 변경 안내] ${updated.department} ${updated.requester} 선생님, '${updated.title}' 일정이 ${reason} 사유로 [${fromName} ${DAY_FULL_LABELS[orig.day]} ${formatTimeRange(orig.startMin, orig.endMin)}] → [${toName} ${DAY_FULL_LABELS[updated.day]} ${formatTimeRange(updated.startMin, updated.endMin)}]으로 변경되었습니다. 학생·참여자 안내 부탁드립니다.`;

    moves.push({
      bookingId: updated.id,
      bookingTitle: updated.title,
      department: updated.department,
      requester: updated.requester,
      priority: updated.priority,
      from: {
        roomId: orig.roomId,
        roomName: fromName,
        day: orig.day,
        startMin: orig.startMin,
        endMin: orig.endMin,
      },
      to: {
        roomId: updated.roomId,
        roomName: toName,
        day: updated.day,
        startMin: updated.startMin,
        endMin: updated.endMin,
      },
      reason,
      noticeText,
    });
  }

  const remainingConflicts = detectRoomConflicts(rooms, finalBookings);
  const scopeLabel = targetDay === 'all' ? '전 주간' : `${DAY_LABELS[targetDay]}요일`;
  const emergencyNoticeBundle = [
    `[긴급 학사 공지 · ${reasonLabel} ${scopeLabel} 실내 전환 안내]`,
    ...moves.map(
      (m, i) =>
        `${i + 1}. ${m.bookingTitle} (${m.department} ${m.requester}): ${m.from.roomName} ${DAY_LABELS[m.from.day]} ${formatTimeRange(m.from.startMin, m.from.endMin)} → ${m.to.roomName} ${DAY_LABELS[m.to.day]} ${formatTimeRange(m.to.startMin, m.to.endMin)}`,
    ),
  ].join('\n');

  return {
    targetDay,
    affectedOutdoorCount: targetOutdoorBookings.length,
    movedOutdoorIds,
    moves,
    resolvedBookings: finalBookings,
    remainingConflicts,
    emergencyNoticeBundle,
  };
}
