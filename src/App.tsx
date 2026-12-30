import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Building2,
  CheckCircle2,
  CloudRain,
  Download,
  FileSpreadsheet,
  Inbox,
  KeyRound,
  Lock,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  School,
  Sparkles,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  DayOfWeek,
  PRIORITY_META,
} from './types/roomSync';
import { useRoomSchedule } from './hooks/useRoomSchedule';
import { exportBookingsToCsv } from './services/export/roomCsvService';
import { downloadTextFile } from './services/export/roomIcsExporter';
import {
  BoardViewMode,
  WeeklyRoomGridBoard,
} from './components/WeeklyRoomGridBoard';
import { RoomMasterModal } from './components/RoomMasterModal';
import { BookingEditorModal } from './components/BookingEditorModal';
import { NaturalLanguageModal } from './components/NaturalLanguageModal';
import { ConflictResolutionDrawer } from './components/ConflictResolutionDrawer';
import { DoorSignPreviewModal } from './components/DoorSignPreviewModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AnalyticsModal } from './components/AnalyticsModal';
import { WeatherFallbackModal } from './components/WeatherFallbackModal';
import { CsvMappingModal } from './components/CsvMappingModal';
import { RequestPortalModal } from './components/RequestPortalModal';
import { ReadOnlyRoomView } from './components/ReadOnlyRoomView';

export function App() {
  const schedule = useRoomSchedule();

  const [readOnlyRoomId, setReadOnlyRoomId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'readonly') {
      return params.get('room') || 'ai-lab';
    }
    return null;
  });

  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    schedule.rooms[0]?.id ?? 'ai-lab',
  );
  const [viewMode, setViewMode] = useState<BoardViewMode>('room-week');
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('wed');

  const [roomMasterOpen, setRoomMasterOpen] = useState(false);
  const [apiKeyOpen, setApiKeyOpen] = useState(false);
  const [nlModalOpen, setNlModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [doorSignOpen, setDoorSignOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [csvMappingOpen, setCsvMappingOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [showWarningsList, setShowWarningsList] = useState(false);

  const [bookingEditorOpen, setBookingEditorOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<BookingItem | null>(null);
  const [presetSlot, setPresetSlot] = useState<{
    roomId: string;
    day: DayOfWeek;
    startMin: number;
    endMin: number;
  } | null>(null);

  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'readonly') {
        setReadOnlyRoomId(params.get('room') || 'ai-lab');
      } else {
        setReadOnlyRoomId(null);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // QR 스캔 전용 읽기 모드 (?view=readonly&room=...)
  if (readOnlyRoomId) {
    const targetRoom =
      schedule.rooms.find((r) => r.id === readOnlyRoomId) ?? schedule.rooms[0];
    if (targetRoom) {
      return (
        <ReadOnlyRoomView
          room={targetRoom}
          rooms={schedule.rooms}
          bookings={schedule.visibleBookings}
          semesterMeta={schedule.semesterMeta}
          onChangeRoom={(nextId) => setReadOnlyRoomId(nextId)}
          onExitReadOnly={() => {
            setReadOnlyRoomId(null);
            if (window.location.search.includes('view=readonly')) {
              const cleanUrl = `${window.location.pathname}`;
              window.history.replaceState({}, '', cleanUrl);
            }
          }}
        />
      );
    }
  }

  const p1Count = schedule.visibleBookings.filter(
    (b) => b.priority === 1 || b.locked,
  ).length;
  const roomMap = new Map(schedule.rooms.map((r) => [r.id, r]));

  const handleOpenAutoResolve = async () => {
    setDrawerOpen(true);
    await schedule.generateResolutions(false);
  };

  const handleCsvDownload = () => {
    const csv = exportBookingsToCsv(schedule.rooms, schedule.bookings);
    downloadTextFile(
      csv,
      `${schedule.semesterMeta.schoolName}_${schedule.semesterMeta.semesterLabel}_대관일정.csv`,
      'text/csv;charset=utf-8',
    );
    schedule.notify('현재 전체 대관 일정을 CSV 파일로 내려받았습니다.', 'success');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 상단 고정 헤더 */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <School className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  RoomSync
                </h1>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  {schedule.semesterMeta.schoolName} · {schedule.semesterMeta.semesterLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                특별실·강당·운동장 4계층 우선순위 무충돌 대관 스케줄러
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {schedule.canUndo && (
              <button
                type="button"
                onClick={schedule.undo}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Undo2 className="h-3.5 w-3.5" />
                되돌리기
              </button>
            )}

            <button
              type="button"
              onClick={() => setPortalOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
            >
              <Inbox className="h-3.5 w-3.5 text-indigo-600" />
              신청·승인함
              {schedule.pendingRequestsCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                  {schedule.pendingRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setWeatherOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100"
              title="우천·미세먼지 시 운동장 일정을 강당/다목적실로 일괄 전환"
            >
              <CloudRain className="h-3.5 w-3.5 text-sky-600" />
              우천 전환
            </button>

            <button
              type="button"
              onClick={() => setAnalyticsOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-teal-600" />
              가동률 분석
            </button>

            <button
              type="button"
              onClick={() => setNlModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-indigo-600" />
              자연어 파싱
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingBooking(null);
                setPresetSlot({
                  roomId: selectedRoomId,
                  day: selectedDay,
                  startMin: 880,
                  endMin: 930,
                });
                setBookingEditorOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              일정 등록
            </button>

            <button
              type="button"
              onClick={() => setRoomMasterOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Building2 className="h-3.5 w-3.5 text-slate-600" />
              공간 마스터
            </button>

            <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setCsvMappingOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 border-r border-slate-200"
                title="컴시간/나이스/구글시트 CSV 컬럼 매핑 마법사"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                CSV 매핑
              </button>
              <button
                type="button"
                onClick={handleCsvDownload}
                className="inline-flex items-center gap-1 px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                title="현재 일정 CSV 다운로드"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setDoorSignOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900 bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Archive className="h-3.5 w-3.5 text-amber-300" />
              문 앞 시간표 .hwpx / .ics
            </button>

            <button
              type="button"
              onClick={() => setApiKeyOpen(true)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                schedule.apiKey
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              title="Google AI Studio BYOK API 키 설정"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {schedule.apiKey ? 'Gemini 연결됨' : '오프라인'}
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 space-y-5">
        {/* KPI & 충돌 상태 요약 대시보드 */}
        <section aria-label="대관 현황 및 충돌 상태" className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto]">
          {schedule.conflictStats.total > 0 ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-extrabold text-rose-950">
                        실시간 결정론적 충돌 감지: 총 {schedule.conflictStats.total}건 발견
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        {schedule.conflictStats.timeOverlap > 0 && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">
                            시간 중복 {schedule.conflictStats.timeOverlap}건
                          </span>
                        )}
                        {schedule.conflictStats.capacityExceeded > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
                            정원 초과 {schedule.conflictStats.capacityExceeded}건
                          </span>
                        )}
                        {schedule.conflictStats.equipmentMissing > 0 && (
                          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-orange-800">
                            장비 미충족 {schedule.conflictStats.equipmentMissing}건
                          </span>
                        )}
                        {schedule.conflictStats.warningsTotal > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowWarningsList((v) => !v)}
                            className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-amber-900 hover:bg-amber-100"
                          >
                            운영 경고(버퍼·소음) {schedule.conflictStats.warningsTotal}건 {showWarningsList ? '▲' : '▼'}
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      충돌 항목을 클릭하면 해당 공간·요일로 즉시 이동하며, 우측 버튼으로 P1 정규수업 고정·충돌 0건 대안 A/B를 생성합니다.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleOpenAutoResolve()}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-rose-700 transition-colors shrink-0"
                >
                  <Zap className="h-4 w-4 text-amber-200" />
                  충돌 0건 자동 조정안 생성
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-rose-100">
                {schedule.conflicts.map((conflict) => {
                  const roomName = roomMap.get(conflict.roomId)?.name ?? conflict.roomId;
                  return (
                    <button
                      key={conflict.id}
                      type="button"
                      onClick={() => {
                        setSelectedRoomId(conflict.roomId);
                        setSelectedDay(conflict.day);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-medium text-rose-900 hover:bg-rose-100 transition-colors text-left"
                    >
                      <span className="font-bold text-rose-700">
                        {roomName}({DAY_LABELS[conflict.day]})
                      </span>
                      <span className="truncate max-w-[300px]">
                        {conflict.summary.replace(`${roomName} `, '')}
                      </span>
                    </button>
                  );
                })}
              </div>

              {showWarningsList && schedule.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 space-y-1 text-xs text-amber-950">
                  <div className="font-bold text-amber-900">
                    운영 권고 경고 (전환 버퍼 미확보 · 인접 정숙 공간 소음 간섭)
                  </div>
                  {schedule.warnings.map((w) => (
                    <div key={w.id}>• {w.summary}</div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-emerald-950">
                    전체 {schedule.rooms.length}개 특별실 · {schedule.visibleBookings.length}건 일정 충돌 0건 달성
                  </h2>
                  <p className="text-xs text-emerald-800">
                    시간 중복, 정원 초과, 필수 장비 미충족이 모두 해소되었으며 P1 정규수업 {p1Count}건이 100% 보호되었습니다.
                    {schedule.conflictStats.warningsTotal > 0 && (
                      <span className="ml-2 font-semibold text-amber-800">
                        (참고: 운영 경고 {schedule.conflictStats.warningsTotal}건)
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDoorSignOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
              >
                <Archive className="h-4 w-4" />
                문 앞 시간표 .hwpx ZIP 발행
              </button>
            </div>
          )}

          {/* 우측 4계층 우선순위 요약 + 샘플 초기화 */}
          <div className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs min-w-[270px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                4계층 일정 현황 ({schedule.visibleBookings.length}건)
              </span>
              <button
                type="button"
                onClick={() => void schedule.resetToSampleData()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-indigo-600"
                title="표준 샘플(10개 공간 · 120건 · 의도적 충돌 8건)로 재설정"
              >
                <RotateCcw className="h-3 w-3" />
                샘플 초기화
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {([1, 2, 3, 4] as const).map((lvl) => {
                const count = schedule.visibleBookings.filter((b) => b.priority === lvl).length;
                const meta = PRIORITY_META[lvl];
                return (
                  <div
                    key={lvl}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5"
                  >
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      {lvl === 1 && <Lock className="h-3 w-3 text-slate-600" />}
                      <span className={`inline-block h-2 w-2 rounded-full ${meta.badgeClass}`} />
                      {meta.code} {meta.shortLabel}
                    </span>
                    <span className="font-bold text-slate-900">{count}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-indigo-500" />
                {schedule.apiKey ? 'Gemini 3.5 Flash-Lite' : '오프라인 폴백 솔버'}
              </span>
              <span>{schedule.syncStatus.mode === 'firebase' ? 'Firestore 동기화' : 'IndexedDB 저장'}</span>
            </div>
          </div>
        </section>

        {/* 주간 통합 타임테이블 & 드래그 보드 */}
        <WeeklyRoomGridBoard
          rooms={schedule.rooms}
          bookings={schedule.visibleBookings}
          conflicts={schedule.conflicts}
          conflictsByBookingId={schedule.conflictsByBookingId}
          semesterMeta={schedule.semesterMeta}
          activeWeekMonday={schedule.activeWeekMonday}
          onChangeActiveWeek={schedule.setActiveWeekMonday}
          selectedRoomId={selectedRoomId}
          onSelectRoom={setSelectedRoomId}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          selectedDay={selectedDay}
          onSelectDay={setSelectedDay}
          onMoveBooking={schedule.moveBookingSlot}
          onEditBooking={(booking) => {
            setEditingBooking(booking);
            setPresetSlot(null);
            setBookingEditorOpen(true);
          }}
          onCreateAtSlot={(slot) => {
            setEditingBooking(null);
            setPresetSlot(slot);
            setBookingEditorOpen(true);
          }}
        />
      </main>

      {/* 접근성 라이브 토스트 알림 */}
      {schedule.toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg transition-all ${
            schedule.toast.tone === 'success'
              ? 'border-emerald-300 bg-emerald-900 text-white'
              : schedule.toast.tone === 'warning'
                ? 'border-amber-300 bg-amber-900 text-white'
                : schedule.toast.tone === 'error'
                  ? 'border-rose-300 bg-rose-900 text-white'
                  : 'border-slate-700 bg-slate-900 text-white'
          }`}
        >
          {schedule.toast.message}
        </div>
      )}

      {/* 모달 & 드로어 */}
      <RoomMasterModal
        open={roomMasterOpen}
        onClose={() => setRoomMasterOpen(false)}
        rooms={schedule.rooms}
        onSave={schedule.saveRoomsMaster}
      />

      <BookingEditorModal
        open={bookingEditorOpen}
        onClose={() => setBookingEditorOpen(false)}
        rooms={schedule.rooms}
        allBookings={schedule.bookings}
        initialBooking={editingBooking}
        presetSlot={presetSlot}
        onSave={schedule.upsertBooking}
        onDelete={schedule.deleteBooking}
      />

      <NaturalLanguageModal
        open={nlModalOpen}
        onClose={() => setNlModalOpen(false)}
        rooms={schedule.rooms}
        apiKey={schedule.apiKey}
        onAppendBookings={schedule.appendBookings}
      />

      <ConflictResolutionDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        result={schedule.resolutionResult}
        isSolving={schedule.isSolving}
        hasApiKey={Boolean(schedule.apiKey)}
        onRerun={(forceOffline) => void schedule.generateResolutions(forceOffline)}
        onRefine={(instruction) => void schedule.refineResolutions(instruction)}
        onApplyOption={schedule.applyResolutionOption}
      />

      <DoorSignPreviewModal
        open={doorSignOpen}
        onClose={() => setDoorSignOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.visibleBookings}
        semesterMeta={schedule.semesterMeta}
        onUpdateSemesterMeta={schedule.setSemesterMeta}
        initialRoomId={selectedRoomId}
        onNotify={schedule.notify}
      />

      <AnalyticsModal
        open={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.visibleBookings}
        semesterMeta={schedule.semesterMeta}
        onSelectRoom={(rId) => setSelectedRoomId(rId)}
        onNotify={schedule.notify}
      />

      <WeatherFallbackModal
        open={weatherOpen}
        onClose={() => setWeatherOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.bookings}
        defaultDay={selectedDay}
        onApplyBookings={schedule.applyCustomBookingsPlan}
      />

      <CsvMappingModal
        open={csvMappingOpen}
        onClose={() => setCsvMappingOpen(false)}
        rooms={schedule.rooms}
        onImport={schedule.replaceBookingsFromImport}
      />

      <RequestPortalModal
        open={portalOpen}
        onClose={() => setPortalOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.bookings}
        requests={schedule.requests}
        semesterMeta={schedule.semesterMeta}
        firebaseConfig={schedule.firebaseConfig}
        syncStatus={schedule.syncStatus}
        onSubmitRequest={schedule.submitRequest}
        onApproveRequest={schedule.approveRequest}
        onRejectRequest={schedule.rejectRequest}
        onSaveFirebaseConfig={schedule.saveFirebaseConfig}
        onRestoreWorkspace={schedule.restoreWorkspace}
        onOpenReadOnlyRoom={(rId) => setReadOnlyRoomId(rId)}
        onNotify={schedule.notify}
      />

      <ApiKeyModal
        open={apiKeyOpen}
        onClose={() => setApiKeyOpen(false)}
        apiKey={schedule.apiKey}
        onSave={schedule.saveApiKey}
      />
    </div>
  );
}

export default App;
