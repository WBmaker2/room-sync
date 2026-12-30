import React, { useMemo } from 'react';
import { BarChart3, Download, Flame, Sparkles, TrendingUp } from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  RoomSpec,
  SemesterMeta,
  getActiveTimeSlots,
} from '../types/roomSync';
import {
  computeUtilizationAnalytics,
  exportAnalyticsToCsv,
  formatHotspotLabel,
} from '../services/analytics/roomUtilizationAnalytics';
import { downloadTextFile } from '../services/export/roomIcsExporter';
import { ModalDialog } from './ModalDialog';

interface AnalyticsModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  semesterMeta: SemesterMeta;
  onSelectRoom?: (roomId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  open,
  onClose,
  rooms,
  bookings,
  semesterMeta,
  onSelectRoom,
  onNotify,
}) => {
  const timeSlots = useMemo(() => getActiveTimeSlots(semesterMeta), [semesterMeta]);
  const report = useMemo(
    () => computeUtilizationAnalytics(rooms, bookings, timeSlots),
    [rooms, bookings, timeSlots],
  );

  const heatmapLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const cell of report.heatmap) {
      map.set(`${cell.slotId}:${cell.day}`, cell.occupancyRate);
    }
    return map;
  }, [report.heatmap]);

  const handleDownloadCsv = () => {
    const csv = exportAnalyticsToCsv(report);
    downloadTextFile(
      csv,
      `${semesterMeta.schoolName}_${semesterMeta.semesterLabel}_특별실_가동률분석.csv`,
      'text/csv;charset=utf-8',
    );
    onNotify('특별실 가동률·점유율 분석 리포트(CSV)를 내려받았습니다.', 'success');
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="특별실 가동률 · 병목 시간대 운영 분석 대시보드"
      subtitle="공간별 주간 점유율, 요일×교시 혼잡도 히트맵, 부서별 이용 현황을 한눈에 분석합니다."
      size="xl"
      headerExtra={
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Download className="h-3.5 w-3.5" />
          분석 CSV
        </button>
      }
    >
      <div className="space-y-6">
        {/* 상단 핵심 KPI */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              전 공간 평균 주간 가동률
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
              {report.overallUtilizationRate}%
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              총 {rooms.length}개 공간 · 주간 {report.totalScheduledHours}시간 운영
            </div>
          </div>

          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
              <Flame className="h-4 w-4 text-rose-600" />
              최고 병목(혼잡) 시간대
            </div>
            <div className="mt-1.5 text-sm font-extrabold text-rose-950">
              {report.peakHotspots[0] ? formatHotspotLabel(report.peakHotspots[0]) : '-'}
            </div>
            <div className="mt-0.5 text-xs text-rose-700">
              2위: {report.peakHotspots[1] ? formatHotspotLabel(report.peakHotspots[1]) : '-'}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              유휴 여력 최우수 공간 추천
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {report.underutilizedRecommendations.map((r) => (
                <button
                  key={r.roomId}
                  type="button"
                  onClick={() => {
                    onSelectRoom?.(r.roomId);
                    onClose();
                  }}
                  className="rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                >
                  {r.roomName} ({r.utilizationRate}%)
                </button>
              ))}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">
              클릭 시 해당 공간 주간 시간표로 바로 이동
            </div>
          </div>
        </div>

        {/* 공간별 가동률 막대 테이블 */}
        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-indigo-600" />
            특별실별 주간 가동률 및 P1~P4 비중
          </h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left font-bold">공간명</th>
                  <th className="px-3 py-2 text-left font-bold w-48">주간 가동률</th>
                  <th className="px-2 py-2 text-center font-bold">총 건수</th>
                  <th className="px-2 py-2 text-center font-bold">P1</th>
                  <th className="px-2 py-2 text-center font-bold">P2</th>
                  <th className="px-2 py-2 text-center font-bold">P3</th>
                  <th className="px-2 py-2 text-center font-bold">P4</th>
                  <th className="px-2 py-2 text-center font-bold">평균 정원비</th>
                  <th className="px-2 py-2 text-center font-bold">상태</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {report.roomRows.map((row) => (
                  <tr key={row.roomId} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-bold text-slate-900">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRoom?.(row.roomId);
                          onClose();
                        }}
                        className="hover:text-indigo-600 hover:underline text-left"
                      >
                        {row.roomName}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              row.status === 'overloaded'
                                ? 'bg-rose-500'
                                : row.status === 'underutilized'
                                  ? 'bg-emerald-500'
                                  : 'bg-indigo-500'
                            }`}
                            style={{ width: `${Math.min(100, row.utilizationRate)}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-bold text-slate-800">
                          {row.utilizationRate}%
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-center font-bold">{row.bookingCount}</td>
                    <td className="px-2 py-2 text-center text-slate-700">{row.byPriority[1]}</td>
                    <td className="px-2 py-2 text-center text-indigo-700">{row.byPriority[2]}</td>
                    <td className="px-2 py-2 text-center text-teal-700">{row.byPriority[3]}</td>
                    <td className="px-2 py-2 text-center text-amber-700">{row.byPriority[4]}</td>
                    <td className="px-2 py-2 text-center text-slate-600">{row.avgCapacityRatio}%</td>
                    <td className="px-2 py-2 text-center">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.status === 'overloaded'
                            ? 'bg-rose-100 text-rose-800'
                            : row.status === 'underutilized'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {row.status === 'overloaded'
                          ? '과밀'
                          : row.status === 'underutilized'
                            ? '여유'
                            : '적정'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 하단 2열: 요일×교시 혼잡도 히트맵 + 부서별 점유율 */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.35fr_1fr]">
          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              요일 × 교시 전체 특별실 혼잡도 히트맵 (%)
            </h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-center text-[11px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="px-2 py-1.5 font-bold text-slate-700">교시</th>
                    {DAY_ORDER.map((d) => (
                      <th key={d} className="px-2 py-1.5 font-bold text-slate-700">
                        {DAY_LABELS[d]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {timeSlots.map((slot) => (
                    <tr key={slot.id}>
                      <th className="bg-slate-50 px-2 py-1.5 font-semibold text-slate-700">
                        {slot.shortLabel}
                      </th>
                      {DAY_ORDER.map((d) => {
                        const rate = heatmapLookup.get(`${slot.id}:${d}`) ?? 0;
                        const tone =
                          rate >= 70
                            ? 'bg-rose-500 text-white font-bold'
                            : rate >= 45
                              ? 'bg-amber-300/80 text-amber-950 font-semibold'
                              : rate >= 20
                                ? 'bg-indigo-100 text-indigo-900'
                                : 'bg-slate-50 text-slate-400';
                        return (
                          <td key={d} className={`px-2 py-1.5 border-l border-slate-100 ${tone}`}>
                            {rate}%
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              부서별 대관 점유율 TOP 8
            </h2>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
              {report.departmentShares.slice(0, 8).map((dept) => (
                <div key={dept.department} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{dept.department}</span>
                    <span className="text-slate-600">
                      <strong>{dept.count}건</strong> ({dept.totalHours}h · {dept.sharePercent}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-slate-800"
                      style={{ width: `${Math.max(4, dept.sharePercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
