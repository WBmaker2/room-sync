import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Loader2,
  Megaphone,
  Printer,
  QrCode,
} from 'lucide-react';
import {
  AcademicBlockout,
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PRIORITY_META,
  RoomSpec,
  SemesterMeta,
  WEEKDAY_ORDER,
  formatTimeRange,
  getActiveTimeSlots,
} from '../types/roomSync';
import { intervalsOverlap } from '../services/scheduler/roomConflictDetector';
import {
  HWPX_MIMETYPE,
  buildAllRoomsHwpxZip,
  buildRoomSignHwpx,
  generateRoomQrDataUrl,
  sanitizeFileName,
  triggerBinaryDownload,
} from '../services/export/roomSignHwpxBuilder';
import {
  buildExternalPermitHwpx,
  computeExternalPermitSummary,
} from '../services/export/externalPermitHwpxBuilder';
import {
  buildWeeklyNoticeHwpx,
  buildWeeklyNoticeSummary,
} from '../services/export/weeklyNoticeHwpxBuilder';
import {
  buildRoomIcsCalendar,
  downloadTextFile,
} from '../services/export/roomIcsExporter';
import { ModalDialog } from './ModalDialog';

interface DoorSignPreviewModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  blockouts?: AcademicBlockout[];
  activeWeekMonday?: string | null;
  semesterMeta: SemesterMeta;
  onUpdateSemesterMeta: (meta: SemesterMeta) => void;
  initialRoomId: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const DoorSignPreviewModal: React.FC<DoorSignPreviewModalProps> = ({
  open,
  onClose,
  rooms,
  bookings,
  blockouts = [],
  activeWeekMonday = null,
  semesterMeta,
  onUpdateSemesterMeta,
  initialRoomId,
  onNotify,
}) => {
  const [selectedRoomId, setSelectedRoomId] = useState(initialRoomId || rooms[0]?.id || '');
  const [includeQr, setIncludeQr] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrTargetUrl, setQrTargetUrl] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const activeRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0];
  const timeSlots = useMemo(() => getActiveTimeSlots(semesterMeta), [semesterMeta]);

  const roomBookings = useMemo(
    () => (activeRoom ? bookings.filter((b) => b.roomId === activeRoom.id) : []),
    [bookings, activeRoom],
  );

  const externalSummary = useMemo(
    () => computeExternalPermitSummary(rooms, bookings),
    [rooms, bookings],
  );

  useEffect(() => {
    if (!open || !activeRoom || !includeQr) {
      setQrDataUrl('');
      setQrTargetUrl('');
      return;
    }
    let mounted = true;
    generateRoomQrDataUrl(activeRoom, { roomBookings, semesterMeta })
      .then(({ dataUrl, targetUrl }) => {
        if (mounted) {
          setQrDataUrl(dataUrl);
          setQrTargetUrl(targetUrl);
        }
      })
      .catch(() => {
        if (mounted) {
          setQrDataUrl('');
          setQrTargetUrl('');
        }
      });
    return () => {
      mounted = false;
    };
  }, [open, activeRoom, includeQr, roomBookings, semesterMeta]);

  const hasSat = useMemo(() => roomBookings.some((b) => b.day === 'sat'), [roomBookings]);
  const activeDays: DayOfWeek[] = hasSat ? DAY_ORDER : WEEKDAY_ORDER;

  const handleDownloadSingleHwpx = async () => {
    if (!activeRoom) return;
    setBusyAction('single');
    try {
      const bytes = await buildRoomSignHwpx(activeRoom, bookings, semesterMeta, {
        includeQr,
      });
      const fileName = `${sanitizeFileName(activeRoom.name)}_${sanitizeFileName(semesterMeta.semesterLabel)}_주간시간표.hwpx`;
      triggerBinaryDownload(bytes, fileName, HWPX_MIMETYPE);
      onNotify(`'${fileName}' 문 앞 시간표(.hwpx)를 내려받았습니다.`, 'success');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadAllZip = async () => {
    setBusyAction('zip');
    try {
      const { zipBytes, fileNames } = await buildAllRoomsHwpxZip(
        rooms,
        bookings,
        semesterMeta,
        { includeQr },
      );
      const zipName = `${sanitizeFileName(semesterMeta.schoolName)}_전체특별실_${sanitizeFileName(semesterMeta.semesterLabel)}_문앞시간표_HWPX.zip`;
      triggerBinaryDownload(zipBytes, zipName, 'application/zip');
      onNotify(
        `총 ${fileNames.length}개 특별실 문 앞 시간표(.hwpx${includeQr ? ' · QR 포함' : ''}) 일괄 ZIP을 생성했습니다.`,
        'success',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadExternalPermit = async () => {
    setBusyAction('permit');
    try {
      const { bytes, summary } = await buildExternalPermitHwpx(
        rooms,
        bookings,
        semesterMeta,
      );
      const fileName = `${sanitizeFileName(semesterMeta.schoolName)}_${sanitizeFileName(semesterMeta.semesterLabel)}_외부개방_대관대장_허가서.hwpx`;
      triggerBinaryDownload(bytes, fileName, HWPX_MIMETYPE);
      onNotify(
        `행정실 외부개방 대관 대장·허가서(.hwpx · ${summary.rows.length}건 · 주간 ${summary.totalWeeklyFeeWon.toLocaleString('ko-KR')}원)를 내려받았습니다.`,
        'success',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadIcs = (scope: 'room' | 'all') => {
    const { icsContent, fileName } = buildRoomIcsCalendar(
      rooms,
      bookings,
      semesterMeta,
      scope === 'room' ? activeRoom?.id : undefined,
    );
    downloadTextFile(icsContent, fileName, 'text/calendar;charset=utf-8');
    onNotify(`'${fileName}' 캘린더(.ics)를 내려받았습니다.`, 'success');
  };

  const handleCopyWeeklyNoticeText = async () => {
    const summary = buildWeeklyNoticeSummary({
      rooms,
      bookings,
      blockouts,
      semesterMeta,
      activeWeekMonday,
    });
    try {
      await navigator.clipboard.writeText(summary.messengerText);
      onNotify('교직원 메신저용 주간 대관 확정 안내문을 클립보드에 복사했습니다.', 'success');
    } catch {
      downloadTextFile(
        summary.messengerText,
        `${sanitizeFileName(semesterMeta.schoolName)}_주간대관안내문.txt`,
        'text/plain;charset=utf-8',
      );
      onNotify('주간 대관 확정 안내문 텍스트 파일을 내려받았습니다.', 'success');
    }
  };

  const handleDownloadWeeklyNoticeHwpx = async () => {
    setBusyAction('notice');
    try {
      const { bytes } = await buildWeeklyNoticeHwpx({
        rooms,
        bookings,
        blockouts,
        semesterMeta,
        activeWeekMonday,
      });
      const fileName = `${sanitizeFileName(semesterMeta.schoolName)}_${sanitizeFileName(semesterMeta.semesterLabel)}_주간대관확정안내문.hwpx`;
      triggerBinaryDownload(bytes, fileName, HWPX_MIMETYPE);
      onNotify(`'${fileName}' 주간 대관 확정 안내문(.hwpx)을 내려받았습니다.`, 'success');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="문 앞 시간표 (.hwpx / QR) · 외부개방 허가서 · .ics 출력 센터"
      subtitle="A4 가로 1장 맞춤형 연강 병합·실시간 조회 QR 포함 .hwpx 및 행정실 외부개방 대관 대장 자동 생성"
      size="xl"
    >
      <div className="space-y-4">
        {/* 상단 메타 및 다운로드 액션 바 */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="export-room-select" className="sr-only">
                미리볼 특별실 선택
              </label>
              <select
                id="export-room-select"
                value={activeRoom?.id ?? ''}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({bookings.filter((b) => b.roomId === r.id).length}건)
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="학교명"
                value={semesterMeta.schoolName}
                onChange={(e) =>
                  onUpdateSemesterMeta({ ...semesterMeta, schoolName: e.target.value })
                }
                className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
              />
              <input
                type="text"
                aria-label="학기명"
                value={semesterMeta.semesterLabel}
                onChange={(e) =>
                  onUpdateSemesterMeta({ ...semesterMeta, semesterLabel: e.target.value })
                }
                className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
              />
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeQr}
                  onChange={(e) => setIncludeQr(e.target.checked)}
                  className="accent-indigo-600"
                />
                <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                무서버 실데이터 QR 삽입
              </label>
              {includeQr && qrTargetUrl && (
                <a
                  href={qrTargetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  QR 링크 열기 ↗
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadAllZip()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {busyAction === 'zip' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Archive className="h-3.5 w-3.5 text-amber-300" />
                )}
                전체 {rooms.length}개 .hwpx 일괄 ZIP
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadSingleHwpx()}
                disabled={busyAction !== null || !activeRoom}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {busyAction === 'single' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                선택 공간 .hwpx
              </button>

              <button
                type="button"
                onClick={() => handleDownloadIcs('room')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Calendar className="h-3.5 w-3.5 text-teal-600" />
                선택 .ics
              </button>

              <button
                type="button"
                onClick={() => handleDownloadIcs('all')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-slate-600" />
                전체 .ics
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Printer className="h-3.5 w-3.5" />
                A4 인쇄
              </button>
            </div>
          </div>

          {/* 행정실 외부 개방(P4) 사용 허가서·대관 대장 바 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-amber-950">
              <FileCheck2 className="h-4 w-4 text-amber-700 shrink-0" />
              <span className="font-bold">행정실 외부 개방(P4) 대관 대장 · 사용 허가서</span>
              <span className="text-amber-800">
                현재 P4 외부개방 <strong>{externalSummary.rows.length}건</strong> · 주간{' '}
                <strong>{externalSummary.totalWeeklyHours}시간</strong> · 예상 사용료{' '}
                <strong>{externalSummary.totalWeeklyFeeWon.toLocaleString('ko-KR')}원/주</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleDownloadExternalPermit()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
            >
              {busyAction === 'permit' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              외부개방 허가서·대장 .hwpx 다운로드
            </button>
          </div>

          {/* 교직원 주간 대관 확정 안내문 (.hwpx & 메신저 공지 복사) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-indigo-950">
              <Megaphone className="h-4 w-4 text-indigo-600 shrink-0" />
              <span className="font-bold">교직원 주간 대관 확정 안내문 (공지·기안용)</span>
              <span className="text-indigo-800">
                P2 학사행사 · P3 방과후 · P4 외부개방 · 학사 통제를 한 번에 요약합니다.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyWeeklyNoticeText()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
              >
                <Copy className="h-3.5 w-3.5" />
                메신저 공지문 복사
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadWeeklyNoticeHwpx()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {busyAction === 'notice' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                주간 확정 안내문 .hwpx
              </button>
            </div>
          </div>
        </div>

        {/* A4 가로 문 앞 시간표 미리보기 시트 */}
        {activeRoom && (
          <div
            id="door-sign-print-sheet"
            className="rounded-xl border-2 border-slate-300 bg-white p-5 shadow-sm space-y-3"
          >
            {/* 배너 + 우측 QR */}
            <div className="flex items-center justify-between gap-4 rounded-lg bg-slate-900 px-5 py-3.5 text-white">
              <div className="flex-1 text-center">
                <div className="text-lg font-extrabold tracking-tight">
                  [ {activeRoom.name} 주간 통합 사용 시간표 ({semesterMeta.semesterLabel}) ]
                </div>
                <div className="mt-1 text-xs text-slate-200">
                  {semesterMeta.schoolName} · 위치: {activeRoom.location} · 최대 수용인원:{' '}
                  {activeRoom.maxCapacity}명 · 보유장비: {activeRoom.equipment.join(', ')} · 관리:{' '}
                  {activeRoom.managerDept} {activeRoom.managerName} ({activeRoom.contactExt})
                </div>
              </div>
              {includeQr && qrDataUrl && (
                <div className="flex flex-col items-center rounded-lg bg-white p-1.5 text-slate-900 shrink-0">
                  <img
                    src={qrDataUrl}
                    alt={`${activeRoom.name} 실시간 시간표 QR코드`}
                    className="h-14 w-14"
                  />
                  <span className="mt-0.5 text-[9px] font-bold">실시간 QR조회</span>
                </div>
              )}
            </div>

            {/* 주간 표 */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-200/80 text-slate-900">
                    <th className="w-28 border border-slate-300 px-2 py-2 font-bold">교시 / 시간</th>
                    {activeDays.map((day) => (
                      <th key={day} className="border border-slate-300 px-2 py-2 font-bold">
                        {DAY_LABELS[day]}요일
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {timeSlots.map((slot) => (
                    <tr key={slot.id}>
                      <th className="border border-slate-300 bg-slate-100 px-2 py-2 text-center font-semibold text-slate-800">
                        <div>{slot.shortLabel}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {formatTimeRange(slot.startMin, slot.endMin)}
                        </div>
                      </th>
                      {activeDays.map((day) => {
                        const matched = roomBookings
                          .filter(
                            (b) =>
                              b.day === day &&
                              intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
                          )
                          .sort((a, b) => a.priority - b.priority || a.startMin - b.startMin);

                        if (matched.length === 0) {
                          return (
                            <td
                              key={day}
                              className="border border-slate-300 px-2 py-2 text-center text-slate-300"
                            >
                              -
                            </td>
                          );
                        }

                        const topPriority = matched[0].priority;
                        const bgClass =
                          topPriority === 1
                            ? 'bg-slate-100/90'
                            : topPriority === 2
                              ? 'bg-indigo-50/90'
                              : topPriority === 3
                                ? 'bg-teal-50/90'
                                : 'bg-amber-50/90';

                        return (
                          <td
                            key={day}
                            className={`border border-slate-300 px-2 py-1.5 text-center align-middle ${bgClass}`}
                          >
                            <div className="space-y-1">
                              {matched.map((b) => (
                                <div key={b.id}>
                                  <div className="font-bold text-slate-900 leading-tight">
                                    [{PRIORITY_META[b.priority].code}] {b.title}
                                  </div>
                                  <div className="text-[10px] text-slate-600">
                                    {b.department} {b.requester} ({b.attendees}명)
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 하단 사용 수칙 */}
            <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-xs space-y-1">
              <div className="font-bold text-slate-800">■ {activeRoom.name} 사용 수칙 및 안전 안내</div>
              <div className="text-slate-700 leading-relaxed">
                {activeRoom.usageRules.map((rule, idx) => (
                  <span key={idx} className="mr-4 inline-block">
                    {idx + 1}. {rule}
                  </span>
                ))}
              </div>
              <div className="pt-1 text-[11px] text-slate-500 border-t border-slate-200 flex flex-wrap justify-between gap-2">
                <span>
                  ※ 범례: [P1] 정규수업(고정) · [P2] 학사행사 · [P3] 방과후·늘봄·동아리 · [P4] 외부개방
                </span>
                <span>
                  대관 변경 문의: {activeRoom.managerDept} {activeRoom.managerName} ({activeRoom.contactExt})
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
