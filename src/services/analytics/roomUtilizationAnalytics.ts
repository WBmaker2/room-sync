import Papa from 'papaparse';
import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PriorityLevel,
  RoomSpec,
  TIME_SLOT_PRESETS,
  TimeSlotPreset,
} from '../../types/roomSync';
import { intervalsOverlap } from '../scheduler/roomConflictDetector';

export interface RoomUtilizationRow {
  roomId: string;
  roomName: string;
  location: string;
  maxCapacity: number;
  bookingCount: number;
  occupiedSlotCount: number;
  totalSlotCount: number;
  utilizationRate: number; // 0~100
  byPriority: Record<PriorityLevel, number>;
  avgCapacityRatio: number; // 평균 정원 활용률 %
  status: 'overloaded' | 'balanced' | 'underutilized';
}

export interface SlotHeatmapCell {
  day: DayOfWeek;
  slotId: string;
  slotLabel: string;
  activeRoomsCount: number;
  totalRoomsCount: number;
  occupancyRate: number; // 0~100
}

export interface DepartmentShare {
  department: string;
  count: number;
  totalHours: number;
  sharePercent: number;
}

export interface UtilizationAnalyticsReport {
  overallUtilizationRate: number;
  totalScheduledHours: number;
  roomRows: RoomUtilizationRow[];
  heatmap: SlotHeatmapCell[];
  peakHotspots: SlotHeatmapCell[];
  departmentShares: DepartmentShare[];
  underutilizedRecommendations: RoomUtilizationRow[];
}

export function computeUtilizationAnalytics(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  timeSlots: TimeSlotPreset[] = TIME_SLOT_PRESETS,
): UtilizationAnalyticsReport {
  const totalSlotsPerRoom = DAY_ORDER.length * timeSlots.length;

  const roomRows: RoomUtilizationRow[] = rooms.map((room) => {
    const roomBookings = bookings.filter((b) => b.roomId === room.id);
    let occupiedSlotCount = 0;

    for (const day of DAY_ORDER) {
      for (const slot of timeSlots) {
        const busy = roomBookings.some(
          (b) => b.day === day && intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
        );
        if (busy) occupiedSlotCount++;
      }
    }

    const byPriority: Record<PriorityLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let capRatioSum = 0;
    for (const b of roomBookings) {
      byPriority[b.priority]++;
      capRatioSum += Math.min(1.5, b.attendees / Math.max(1, room.maxCapacity));
    }

    const utilizationRate = Math.round((occupiedSlotCount / totalSlotsPerRoom) * 100);
    const avgCapacityRatio =
      roomBookings.length > 0 ? Math.round((capRatioSum / roomBookings.length) * 100) : 0;

    const status: RoomUtilizationRow['status'] =
      utilizationRate >= 40 ? 'overloaded' : utilizationRate <= 18 ? 'underutilized' : 'balanced';

    return {
      roomId: room.id,
      roomName: room.name,
      location: room.location,
      maxCapacity: room.maxCapacity,
      bookingCount: roomBookings.length,
      occupiedSlotCount,
      totalSlotCount: totalSlotsPerRoom,
      utilizationRate,
      byPriority,
      avgCapacityRatio,
      status,
    };
  });

  // 요일 x 교시 전체 공간 혼잡도 히트맵
  const heatmap: SlotHeatmapCell[] = [];
  for (const slot of timeSlots) {
    for (const day of DAY_ORDER) {
      const activeRooms = new Set<string>();
      for (const b of bookings) {
        if (b.day === day && intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin)) {
          activeRooms.add(b.roomId);
        }
      }
      const rate = rooms.length > 0 ? Math.round((activeRooms.size / rooms.length) * 100) : 0;
      heatmap.push({
        day,
        slotId: slot.id,
        slotLabel: slot.shortLabel,
        activeRoomsCount: activeRooms.size,
        totalRoomsCount: rooms.length,
        occupancyRate: rate,
      });
    }
  }

  const peakHotspots = [...heatmap]
    .sort((a, b) => b.occupancyRate - a.occupancyRate || b.activeRoomsCount - a.activeRoomsCount)
    .slice(0, 5);

  // 부서별 점유율
  const deptMap = new Map<string, { count: number; minutes: number }>();
  let totalMinutes = 0;
  for (const b of bookings) {
    const mins = Math.max(0, b.endMin - b.startMin);
    totalMinutes += mins;
    const entry = deptMap.get(b.department) ?? { count: 0, minutes: 0 };
    entry.count++;
    entry.minutes += mins;
    deptMap.set(b.department, entry);
  }

  const departmentShares: DepartmentShare[] = Array.from(deptMap.entries())
    .map(([department, stat]) => ({
      department,
      count: stat.count,
      totalHours: Math.round((stat.minutes / 60) * 10) / 10,
      sharePercent: bookings.length > 0 ? Math.round((stat.count / bookings.length) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const totalOccupied = roomRows.reduce((acc, r) => acc + r.occupiedSlotCount, 0);
  const totalPossible = rooms.length * totalSlotsPerRoom;
  const overallUtilizationRate =
    totalPossible > 0 ? Math.round((totalOccupied / totalPossible) * 100) : 0;

  const underutilizedRecommendations = [...roomRows]
    .sort((a, b) => a.utilizationRate - b.utilizationRate)
    .slice(0, 3);

  return {
    overallUtilizationRate,
    totalScheduledHours: Math.round((totalMinutes / 60) * 10) / 10,
    roomRows: roomRows.sort((a, b) => b.utilizationRate - a.utilizationRate),
    heatmap,
    peakHotspots,
    departmentShares,
    underutilizedRecommendations,
  };
}

export function exportAnalyticsToCsv(report: UtilizationAnalyticsReport): string {
  const rows = report.roomRows.map((r) => ({
    공간명: r.roomName,
    위치: r.location,
    최대수용인원: r.maxCapacity,
    주간예약건수: r.bookingCount,
    주간가동률_퍼센트: r.utilizationRate,
    P1정규수업: r.byPriority[1],
    P2학사행사: r.byPriority[2],
    P3방과후동아리: r.byPriority[3],
    P4외부개방: r.byPriority[4],
    평균정원활용률_퍼센트: r.avgCapacityRatio,
    혼잡도등급:
      r.status === 'overloaded' ? '과밀' : r.status === 'underutilized' ? '여유' : '적정',
  }));
  return '\uFEFF' + Papa.unparse(rows);
}

export function formatHotspotLabel(cell: SlotHeatmapCell): string {
  return `${DAY_LABELS[cell.day]}요일 ${cell.slotLabel} (${cell.activeRoomsCount}/${cell.totalRoomsCount}개실 · ${cell.occupancyRate}%)`;
}
