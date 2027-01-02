import {
  AcademicBlockout,
  BookingItem,
  DAY_ORDER,
  DayOfWeek,
  PriorityLevel,
  RoomSpec,
  SharedResource,
  TimeSlotPreset,
} from '../../types/roomSync';
import {
  detectSharedResourceConflicts,
  intervalsOverlap,
} from './roomConflictDetector';
import { evaluateBlockoutsForWeek } from './blockoutEngine';

export interface EmptySlotQuery {
  days: DayOfWeek[];
  slotGroup: 'all' | 'regular' | 'afterschool' | 'evening';
  minCapacity: number;
  requiredEquipment: string[];
  requiredResourceId?: string;
  priority: PriorityLevel;
}

export interface EmptySlotRecommendation {
  room: RoomSpec;
  day: DayOfWeek;
  slot: TimeSlotPreset;
  score: number;
  reasons: string[];
}

/**
 * 요일·시간대·인원·장비·공유기자재·공사통제 조건을 모두 만족하는 충돌 0건 빈 공간 후보 추천
 */
export function findBestEmptySlots(params: {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  timeSlots: TimeSlotPreset[];
  sharedResources: SharedResource[];
  blockouts: AcademicBlockout[];
  activeWeekMonday: string | null;
  query: EmptySlotQuery;
  limit?: number;
}): EmptySlotRecommendation[] {
  const {
    rooms,
    bookings,
    timeSlots,
    sharedResources,
    blockouts,
    activeWeekMonday,
    query,
    limit = 24,
  } = params;

  const blockoutEval = evaluateBlockoutsForWeek(
    rooms,
    bookings,
    blockouts,
    activeWeekMonday,
  );
  const maintenanceSet = new Set(blockoutEval.maintenanceRoomIds);
  const effectiveBookings = blockoutEval.activeBookings;

  const targetDays: DayOfWeek[] =
    query.days.length > 0 ? query.days : DAY_ORDER.filter((d) => d !== 'sat');
  const targetSlots = timeSlots.filter((s) =>
    query.slotGroup === 'all' ? true : s.group === query.slotGroup,
  );

  const candidateRooms = rooms.filter((room) => {
    if (maintenanceSet.has(room.id)) return false;
    if (room.maxCapacity < query.minCapacity) return false;
    if (query.priority === 4 && !room.allowExternalOpen) return false;
    if (query.requiredEquipment.length > 0) {
      const equipSet = new Set(room.equipment);
      if (!query.requiredEquipment.every((eq) => equipSet.has(eq))) return false;
    }
    return true;
  });

  const results: EmptySlotRecommendation[] = [];

  for (const room of candidateRooms) {
    const roomBookings = effectiveBookings.filter((b) => b.roomId === room.id);

    for (const day of targetDays) {
      const dayBookings = roomBookings.filter((b) => b.day === day);

      for (const slot of targetSlots) {
        const occupied = dayBookings.some((b) =>
          intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
        );
        if (occupied) continue;

        // 이동식 공유 기자재 요청 시 수량 잔여 여부 검증
        if (query.requiredResourceId) {
          const probe: BookingItem = {
            id: '__slot_probe__',
            roomId: room.id,
            day,
            startMin: slot.startMin,
            endMin: slot.endMin,
            title: 'probe',
            department: '',
            requester: '',
            priority: query.priority,
            locked: false,
            attendees: query.minCapacity,
            requiredEquipment: query.requiredEquipment,
            sharedResources: [{ resourceId: query.requiredResourceId, quantity: 1 }],
          };
          const resConflicts = detectSharedResourceConflicts(sharedResources, [
            ...effectiveBookings,
            probe,
          ]);
          if (resConflicts.some((c) => c.bookingIds.includes('__slot_probe__'))) {
            continue;
          }
        }

        // 적합도 점수 계산 (적정 정원 우선, 과잉 대형 공간 소폭 감점, 장비 여유 가점)
        const ratio = room.maxCapacity / Math.max(1, query.minCapacity);
        const fitScore =
          ratio <= 1.5 ? 45 : ratio <= 2.5 ? 35 : ratio <= 4 ? 22 : 12;
        const equipScore = Math.min(20, room.equipment.length * 4);
        const externalBonus = query.priority === 4 && room.allowExternalOpen ? 10 : 0;
        const score = 30 + fitScore + equipScore + externalBonus;

        const reasons: string[] = [];
        if (ratio <= 1.6) {
          reasons.push(`정원 최적 (${query.minCapacity}/${room.maxCapacity}명)`);
        } else {
          reasons.push(`수용 여유 (${room.maxCapacity}명)`);
        }
        if (query.requiredEquipment.length > 0) {
          reasons.push(`필수 장비 ${query.requiredEquipment.length}종 충족`);
        }
        if (query.requiredResourceId) {
          const resName = sharedResources.find((r) => r.id === query.requiredResourceId)?.name;
          if (resName) reasons.push(`${resName} 대여 가능`);
        }

        results.push({ room, day, slot, score, reasons });
      }
    }
  }

  return results
    .sort(
      (a, b) =>
        b.score - a.score ||
        DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) ||
        a.slot.startMin - b.slot.startMin,
    )
    .slice(0, limit);
}
