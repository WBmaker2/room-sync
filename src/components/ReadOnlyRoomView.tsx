import React from 'react';
import { ArrowLeft, Building2, Clock, QrCode, Users, Wrench } from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  PRIORITY_META,
  RoomSpec,
  SemesterMeta,
  WEEKDAY_ORDER,
  formatTimeRange,
  getActiveTimeSlots,
} from '../types/roomSync';
import { intervalsOverlap } from '../services/scheduler/roomConflictDetector';

interface ReadOnlyRoomViewProps {
  room: RoomSpec;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  semesterMeta: SemesterMeta;
  isServerlessQrSnapshot?: boolean;
  onChangeRoom: (roomId: string) => void;
  onExitReadOnly: () => void;
}

/**
 * 문 앞 시간표 QR 스캔 전용 모바일/태블릿 최적화 실시간 조회 화면
 * - 백엔드 없이 URL 해시(#d=...) 압축 페이로드로 어느 스마트폰에서나 실제 최신 시간표 표시
 */
export const ReadOnlyRoomView: React.FC<ReadOnlyRoomViewProps> = ({
  room,
  rooms,
  bookings,
  semesterMeta,
  isServerlessQrSnapshot = false,
  onChangeRoom,
  onExitReadOnly,
}) => {
  const roomBookings = bookings.filter((b) => b.roomId === room.id);
  const timeSlots = getActiveTimeSlots(semesterMeta);
  const hasSat = roomBookings.some((b) => b.day === 'sat');
  const activeDays = hasSat ? DAY_ORDER : WEEKDAY_ORDER;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-10">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-extrabold">{room.name} 실시간 시간표</h1>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <QrCode className="h-3 w-3" />
                  {isServerlessQrSnapshot ? '무서버 QR 스냅샷' : 'QR 조회 모드'}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                {semesterMeta.schoolName} ({semesterMeta.semesterLabel}) · {room.location}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isServerlessQrSnapshot && rooms.length > 1 && (
              <select
                aria-label="다른 특별실 보기"
                value={room.id}
                onChange={(e) => onChangeRoom(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onExitReadOnly}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              관리자 화면
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-5 space-y-4">
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
            <Users className="h-4 w-4 text-indigo-600" />
            최대 {room.maxCapacity}명
          </span>
          <span className="inline-flex items-center gap-1">
            <Wrench className="h-4 w-4 text-slate-400" />
            {room.equipment.join(' · ')}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-4 w-4 text-slate-400" />
            관리: {room.managerDept} {room.managerName} ({room.contactExt})
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-800">
                <th className="w-24 border-b border-r border-slate-200 px-2 py-2.5 font-bold">교시</th>
                {activeDays.map((d) => (
                  <th key={d} className="border-b border-r border-slate-200 px-2 py-2.5 font-bold last:border-r-0">
                    {DAY_LABELS[d]}요일
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {timeSlots.map((slot) => (
                <tr key={slot.id}>
                  <th className="border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-center font-semibold">
                    <div>{slot.shortLabel}</div>
                    <div className="text-[10px] font-normal text-slate-500">
                      {formatTimeRange(slot.startMin, slot.endMin)}
                    </div>
                  </th>
                  {activeDays.map((d) => {
                    const matched = roomBookings.filter(
                      (b) =>
                        b.day === d &&
                        intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
                    );
                    return (
                      <td
                        key={d}
                        className="border-b border-r border-slate-200 p-1.5 align-top last:border-r-0"
                      >
                        {matched.length === 0 ? (
                          <div className="py-3 text-center text-[11px] text-emerald-600/70 font-medium">
                            비어있음
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {matched.map((b) => (
                              <div
                                key={b.id}
                                className={`rounded-lg border px-2 py-1.5 ${PRIORITY_META[b.priority].cardClass}`}
                              >
                                <div className="font-bold leading-tight">
                                  [{PRIORITY_META[b.priority].code}] {b.title}
                                </div>
                                <div className="mt-0.5 text-[10px] opacity-80">
                                  {b.department} · {b.requester} ({b.attendees}명)
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs space-y-1.5 shadow-xs">
          <h2 className="font-bold text-slate-900">■ {room.name} 사용 수칙</h2>
          <ul className="list-disc pl-4 space-y-1 text-slate-700">
            {room.usageRules.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
};
