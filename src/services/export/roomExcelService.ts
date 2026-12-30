import * as XLSX from 'xlsx';
import {
  BookingItem,
  DAY_LABELS,
  RoomSpec,
  SemesterMeta,
  SharedResource,
  getActiveTimeSlots,
  minutesToTime,
} from '../../types/roomSync';
import { computeUtilizationAnalytics } from '../analytics/roomUtilizationAnalytics';
import { computeExternalPermitSummary } from './externalPermitHwpxBuilder';
import { ParsedCsvPreview, inspectCsvForMapping } from './roomCsvService';

export interface ExcelWorkbookSheetData {
  sheetName: string;
  preview: ParsedCsvPreview;
}

/**
 * .xlsx / .xls 엑셀 워크북을 읽어 시트별 컬럼 자동 감지 프리뷰 반환
 */
export function inspectExcelWorkbook(buffer: ArrayBuffer | Uint8Array): ExcelWorkbookSheetData[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const results: ExcelWorkbookSheetData[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const csvText = XLSX.utils.sheet_to_csv(ws, { blankrows: false });
    const preview = inspectCsvForMapping(csvText);
    results.push({ sheetName, preview });
  }

  return results;
}

/**
 * 행정 보고용 멀티시트 통합 Excel (.xlsx) 워크북 생성
 * - 시트 1: 전체 대관 일정
 * - 시트 2: 특별실 공간 마스터
 * - 시트 3: 특별실 가동률 분석
 * - 시트 4: 외부개방(P4) 사용료 정산
 * - 시트 5: 이동식 공유 기자재 목록 (있을 경우)
 */
export function buildMultiSheetExcelWorkbook(params: {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  semesterMeta: SemesterMeta;
  sharedResources?: SharedResource[];
}): Uint8Array {
  const { rooms, bookings, semesterMeta, sharedResources = [] } = params;
  const wb = XLSX.utils.book_new();
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const resourceMap = new Map(sharedResources.map((r) => [r.id, r.name]));
  const timeSlots = getActiveTimeSlots(semesterMeta);

  // 시트 1: 전체 대관 일정
  const scheduleRows = bookings.map((b) => ({
    예약ID: b.id,
    공간명: roomMap.get(b.roomId)?.name ?? b.roomId,
    요일: DAY_LABELS[b.day],
    시작시각: minutesToTime(b.startMin),
    종료시각: minutesToTime(b.endMin),
    우선순위: `P${b.priority}`,
    일정명: b.title,
    담당부서: b.department,
    담당자: b.requester,
    참여인원: b.attendees,
    필수장비: b.requiredEquipment.join(', '),
    공유기자재: (b.sharedResources ?? [])
      .map((a) => `${resourceMap.get(a.resourceId) ?? a.resourceId}×${a.quantity}`)
      .join(', '),
    반복구분: b.recurrence === 'single_date' ? `단발(${b.specificDate ?? ''})` : '매주정기',
    비고: b.notes ?? '',
  }));
  const wsSchedule = XLSX.utils.json_to_sheet(scheduleRows);
  XLSX.utils.book_append_sheet(wb, wsSchedule, '전체일정');

  // 시트 2: 특별실 공간 마스터
  const roomRows = rooms.map((r) => ({
    공간ID: r.id,
    공간명: r.name,
    위치: r.location,
    최대수용인원: r.maxCapacity,
    보유장비: r.equipment.join(', '),
    전환버퍼_분: r.turnaroundBufferMin ?? 0,
    정숙보호: r.isQuietRoom ? '예' : '아니오',
    외부개방허용: r.allowExternalOpen ? '허용' : '비허용',
    외부시간당기준료: r.hourlyFeeWon ?? 0,
    관리부서: r.managerDept,
    담당자: r.managerName,
    연락처: r.contactExt,
  }));
  const wsRooms = XLSX.utils.json_to_sheet(roomRows);
  XLSX.utils.book_append_sheet(wb, wsRooms, '공간마스터');

  // 시트 3: 가동률 분석
  const analytics = computeUtilizationAnalytics(rooms, bookings, timeSlots);
  const utilRows = analytics.roomRows.map((r) => ({
    공간명: r.roomName,
    위치: r.location,
    주간예약건수: r.bookingCount,
    주간가동률_퍼센트: r.utilizationRate,
    P1정규: r.byPriority[1],
    P2행사: r.byPriority[2],
    P3방과후동아리: r.byPriority[3],
    P4외부개방: r.byPriority[4],
    평균정원활용률_퍼센트: r.avgCapacityRatio,
    혼잡도등급:
      r.status === 'overloaded' ? '과밀' : r.status === 'underutilized' ? '여유' : '적정',
  }));
  const wsAnalytics = XLSX.utils.json_to_sheet(utilRows);
  XLSX.utils.book_append_sheet(wb, wsAnalytics, '가동률분석');

  // 시트 4: 외부개방 정산
  const permit = computeExternalPermitSummary(rooms, bookings);
  const permitRows = permit.rows.map((row) => ({
    연번: row.seq,
    개방공간: row.roomName,
    요일: row.dayLabel,
    사용시간: row.timeRange,
    이용단체: row.organization,
    인원: row.attendees,
    주간시간_h: row.durationHours,
    시간당기준료: row.hourlyFeeWon,
    주간예상사용료: row.weeklyFeeWon,
  }));
  if (permitRows.length > 0) {
    const wsPermit = XLSX.utils.json_to_sheet(permitRows);
    XLSX.utils.book_append_sheet(wb, wsPermit, '외부개방정산');
  }

  // 시트 5: 공유 기자재
  if (sharedResources.length > 0) {
    const wsRes = XLSX.utils.json_to_sheet(
      sharedResources.map((res) => ({
        기자재ID: res.id,
        기자재명: res.name,
        보유총수량: res.totalUnits,
        관리부서: res.managerDept,
        비고: res.notes ?? '',
      })),
    );
    XLSX.utils.book_append_sheet(wb, wsRes, '공유기자재');
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}
