import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Boxes,
  Building2,
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudRain,
  Command,
  Download,
  FileSpreadsheet,
  FolderSync,
  History,
  Inbox,
  KeyRound,
  Lock,
  MessageSquarePlus,
  Plus,
  Radio,
  Redo2,
  Rocket,
  RotateCcw,
  School,
  Search,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  BELL_SCHEDULE_PRESETS,
  BookingItem,
  DAY_LABELS,
  DayOfWeek,
  PRIORITY_META,
} from './types/roomSync';
import { useRoomSchedule } from './hooks/useRoomSchedule';
import { exportBookingsToCsv } from './services/export/roomCsvService';
import { downloadTextFile } from './services/export/roomIcsExporter';
import {
  DecodedQrRoomSnapshot,
  decodeRoomQrPayload,
} from './services/export/qrPayloadCodec';
import {
  DecodedApplyPortalSnapshot,
  decodeApplyPortalPayload,
  decodeRequestTicket,
} from './services/collab/serverlessRequestCodec';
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
import { BellScheduleModal } from './components/BellScheduleModal';
import { SharedResourceModal } from './components/SharedResourceModal';
import { BlockoutManagerModal } from './components/BlockoutManagerModal';
import { SemesterArchiveModal } from './components/SemesterArchiveModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { AuditLogModal } from './components/AuditLogModal';
import { TeacherApplyPortalView } from './components/TeacherApplyPortalView';
import { FileSyncAndMergeModal } from './components/FileSyncAndMergeModal';
import { EmptySlotFinderModal } from './components/EmptySlotFinderModal';
import { TodayKioskView } from './components/TodayKioskView';
import { SchoolOnboardingModal } from './components/SchoolOnboardingModal';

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
  const [qrDecodedSnapshot, setQrDecodedSnapshot] = useState<DecodedQrRoomSnapshot | null>(null);
  const [applyPortalSnapshot, setApplyPortalSnapshot] =
    useState<DecodedApplyPortalSnapshot | null>(null);
  const [kioskOpen, setKioskOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'kiosk';
  });

  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    schedule.rooms[0]?.id ?? 'ai-lab',
  );
  const [viewMode, setViewMode] = useState<BoardViewMode>('room-week');
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('wed');

  // 슬림 헤더 드롭다운 메뉴 상태
  const [openMenu, setOpenMenu] = useState<'tools' | 'io' | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const [roomMasterOpen, setRoomMasterOpen] = useState(false);
  const [apiKeyOpen, setApiKeyOpen] = useState(false);
  const [nlModalOpen, setNlModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [doorSignOpen, setDoorSignOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [csvMappingOpen, setCsvMappingOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [bellModalOpen, setBellModalOpen] = useState(false);
  const [resourceModalOpen, setResourceModalOpen] = useState(false);
  const [blockoutModalOpen, setBlockoutModalOpen] = useState(false);
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [fileSyncOpen, setFileSyncOpen] = useState(false);
  const [slotFinderOpen, setSlotFinderOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [showWarningsList, setShowWarningsList] = useState(false);

  const [bookingEditorOpen, setBookingEditorOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<BookingItem | null>(null);
  const [presetSlot, setPresetSlot] = useState<{
    roomId: string;
    day: DayOfWeek;
    startMin: number;
    endMin: number;
  } | null>(null);

  // URL 해시(#d=..., #apply=..., #inbox-add=...) 무서버 페이로드 자동 복원
  useEffect(() => {
    const parseHash = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash;
      if (hash && hash.includes('apply=')) {
        void decodeApplyPortalPayload(hash).then((decoded) => {
          if (decoded) {
            setApplyPortalSnapshot(decoded);
          }
        });
        return;
      }
      setApplyPortalSnapshot(null);

      if (hash && hash.includes('inbox-add=')) {
        const decodedTicket = decodeRequestTicket(hash);
        if (decodedTicket) {
          schedule.importTicketsBatch([decodedTicket]);
          setPortalOpen(true);
          window.history.replaceState({}, '', window.location.pathname);
        }
        return;
      }

      if (hash && hash.includes('d=')) {
        void decodeRoomQrPayload(hash).then((decoded) => {
          if (decoded) {
            setQrDecodedSnapshot(decoded);
            setReadOnlyRoomId(decoded.room.id);
          }
        });
      } else {
        setQrDecodedSnapshot(null);
      }
    };
    parseHash();
    window.addEventListener('hashchange', parseHash);
    return () => window.removeEventListener('hashchange', parseHash);
  }, [schedule.importTicketsBatch]);

  // 전역 단축키: Cmd/Ctrl+K (커맨드 팔레트), Cmd/Ctrl+Z (Undo), Cmd/Ctrl+Shift+Z (Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (key === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        schedule.undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        schedule.redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [schedule]);

  // 드롭다운 외부 클릭 닫기
  useEffect(() => {
    if (!openMenu) return;
    const onClick = (e: MouseEvent) => {
      if (!menuContainerRef.current?.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [openMenu]);

  // Track 1: 무서버 교직원 신청 포털 모드 (#apply=...)
  if (applyPortalSnapshot) {
    return (
      <TeacherApplyPortalView
        snapshot={applyPortalSnapshot}
        onExitToAdmin={() => {
          setApplyPortalSnapshot(null);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  // Track 3: 오늘의 전 특별실 라이브 현황판 (키오스크 모드)
  if (kioskOpen) {
    return (
      <TodayKioskView
        rooms={schedule.rooms}
        bookings={schedule.visibleBookings}
        semesterMeta={schedule.semesterMeta}
        onExit={() => {
          setKioskOpen(false);
          if (window.location.search.includes('view=kiosk')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  // QR 스캔 전용 읽기 모드 (?view=readonly&room=... 또는 #d=...)
  if (readOnlyRoomId) {
    if (qrDecodedSnapshot) {
      return (
        <ReadOnlyRoomView
          room={qrDecodedSnapshot.room}
          rooms={[qrDecodedSnapshot.room]}
          bookings={qrDecodedSnapshot.bookings}
          semesterMeta={qrDecodedSnapshot.semesterMeta}
          isServerlessQrSnapshot
          onChangeRoom={() => {}}
          onExitReadOnly={() => {
            setQrDecodedSnapshot(null);
            setReadOnlyRoomId(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      );
    }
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
              window.history.replaceState({}, '', window.location.pathname);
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

  const currentLevelLabel =
    schedule.semesterMeta.schoolLevel && schedule.semesterMeta.schoolLevel !== 'custom'
      ? BELL_SCHEDULE_PRESETS[schedule.semesterMeta.schoolLevel].name.split(' ')[0]
      : '커스텀 시정';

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
      {/* 슬림 1줄 상단 고정 헤더 */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div
          ref={menuContainerRef}
          className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6"
        >
          {/* 좌측 브랜드 + 학기/시정표 퀵 배지 */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <School className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  RoomSync
                </h1>
                <button
                  type="button"
                  onClick={() => setSemesterModalOpen(true)}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-indigo-100 hover:text-indigo-800 transition-colors"
                  title="다학기 전환·복제 및 스냅샷 관리"
                >
                  {schedule.semesterMeta.schoolName} · {schedule.semesterMeta.semesterLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setBellModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 transition-colors"
                  title="학교급별 시정표(초40·중45·고50·단축35분) 변경"
                >
                  <Clock className="h-3 w-3" />
                  {currentLevelLabel}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                특별실·강당·운동장 4계층 우선순위 무충돌 대관 스케줄러
              </p>
            </div>
          </div>

          {/* 우측 슬림 3그룹 명령 바 */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* 빠른 검색 팔레트 Cmd+K */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              title="빠른 검색·실행 팔레트 (Cmd/Ctrl + K)"
            >
              <Command className="h-3.5 w-3.5 text-slate-400" />
              <span className="hidden sm:inline">빠른 실행</span>
              <kbd className="rounded bg-white px-1 py-0.2 font-mono text-[10px] text-slate-500 border border-slate-200">
                ⌘K
              </kbd>
            </button>

            {/* Undo / Redo */}
            {(schedule.canUndo || schedule.canRedo) && (
              <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  disabled={!schedule.canUndo}
                  onClick={schedule.undo}
                  title="되돌리기 (⌘Z)"
                  aria-label="되돌리기"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-35 border-r border-slate-200"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">되돌리기</span>
                </button>
                <button
                  type="button"
                  disabled={!schedule.canRedo}
                  onClick={schedule.redo}
                  title="다시 실행 (⌘⇧Z)"
                  aria-label="다시 실행"
                  className="inline-flex items-center px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-35"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* 신청·승인함 */}
            <button
              type="button"
              onClick={() => setPortalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
            >
              <Inbox className="h-3.5 w-3.5 text-indigo-600" />
              신청·승인함
              {schedule.pendingRequestsCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                  {schedule.pendingRequestsCount}
                </span>
              )}
            </button>

            {/* 일정 등록 */}
            <button
              type="button"
              onClick={() => {
                setEditingBooking(null);
                setPresetSlot({
                  roomId: selectedRoomId,
                  day: selectedDay,
                  startMin: schedule.timeSlots[5]?.startMin ?? 880,
                  endMin: schedule.timeSlots[5]?.endMin ?? 930,
                });
                setBookingEditorOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              일정 등록
            </button>

            {/* 그룹 드롭다운 1: 운영 도구 */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={openMenu === 'tools'}
                onClick={() => setOpenMenu((m) => (m === 'tools' ? null : 'tools'))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
                운영 도구
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {openMenu === 'tools' && (
                <div className="absolute right-0 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl z-40 max-h-[75vh] overflow-y-auto">
                  {[
                    {
                      label: '스마트 빈 공간 찾기',
                      desc: '인원·장비·기자재로 충돌 0건 빈 실 추천',
                      icon: <Search className="h-4 w-4 text-emerald-600" />,
                      onClick: () => setSlotFinderOpen(true),
                    },
                    {
                      label: '오늘의 현황판 (키오스크)',
                      desc: '복도 태블릿·교무실 모니터 라이브 뷰',
                      icon: <Radio className="h-4 w-4 text-indigo-600" />,
                      onClick: () => setKioskOpen(true),
                    },
                    {
                      label: '로컬 파일 연동 · JSON 병합',
                      desc: schedule.boundFileName
                        ? `연결됨: ${schedule.boundFileName}`
                        : '폴더 자동 저장 & 덮어쓰기 방지 Diff',
                      icon: <FolderSync className="h-4 w-4 text-teal-600" />,
                      onClick: () => setFileSyncOpen(true),
                    },
                    {
                      label: '우리 학교 30초 세팅 마법사',
                      desc: '학교명·시정표·특별실 프리셋 원클릭 시작',
                      icon: <Rocket className="h-4 w-4 text-amber-600" />,
                      onClick: () => setOnboardingOpen(true),
                    },
                    {
                      label: '학교급별 시정표(종소리)',
                      desc: '초40 · 중45 · 고50 · 단축35분',
                      icon: <Clock className="h-4 w-4 text-indigo-600" />,
                      onClick: () => setBellModalOpen(true),
                    },
                    {
                      label: '우천·미세먼지 실내 전환',
                      desc: '운동장 → 강당/다목적실 시뮬레이터',
                      icon: <CloudRain className="h-4 w-4 text-sky-600" />,
                      onClick: () => setWeatherOpen(true),
                    },
                    {
                      label: '이동식 공유 기자재 관리',
                      desc: `크롬북 카트 등 ${schedule.sharedResources.length}종 재고 풀`,
                      icon: <Boxes className="h-4 w-4 text-amber-600" />,
                      onClick: () => setResourceModalOpen(true),
                    },
                    {
                      label: '학사 블랙아웃 · 시설 공사',
                      desc: `시험·공휴일·공사 통제 (${schedule.blockouts.length}건)`,
                      icon: <CalendarOff className="h-4 w-4 text-rose-600" />,
                      onClick: () => setBlockoutModalOpen(true),
                    },
                    {
                      label: '특별실 가동률·병목 분석',
                      desc: '혼잡도 히트맵 및 부서 점유율',
                      icon: <BarChart3 className="h-4 w-4 text-teal-600" />,
                      onClick: () => setAnalyticsOpen(true),
                    },
                    {
                      label: '특별실·공용공간 마스터',
                      desc: `공간 ${schedule.rooms.length}개 정원·장비·수칙 편집`,
                      icon: <Building2 className="h-4 w-4 text-slate-600" />,
                      onClick: () => setRoomMasterOpen(true),
                    },
                    {
                      label: '다학기 아카이브 · 스냅샷',
                      desc: `학기 ${schedule.semesters.length}개 · 스냅샷 ${schedule.snapshots.length}건`,
                      icon: <Archive className="h-4 w-4 text-indigo-600" />,
                      onClick: () => setSemesterModalOpen(true),
                    },
                    {
                      label: '변경 이력 감사 로그',
                      desc: `기록 ${schedule.auditLogs.length}건 타임라인 조회`,
                      icon: <History className="h-4 w-4 text-slate-600" />,
                      onClick: () => setAuditOpen(true),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        item.onClick();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-slate-100 transition-colors"
                    >
                      <span className="shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">{item.label}</div>
                        <div className="text-[10px] text-slate-500">{item.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 그룹 드롭다운 2: 입력 · 출력 */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={openMenu === 'io'}
                onClick={() => setOpenMenu((m) => (m === 'io' ? null : 'io'))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                입력·엑셀
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {openMenu === 'io' && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setCsvMappingOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-slate-100"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">Excel(.xlsx) · CSV 매핑</div>
                      <div className="text-[10px] text-slate-500">컴시간/나이스 업로드 & 멀티시트 출력</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setNlModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-slate-100"
                  >
                    <MessageSquarePlus className="h-4 w-4 text-indigo-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">자연어 대관 신청 파싱</div>
                      <div className="text-[10px] text-slate-500">메신저 텍스트 → 일정 자동 추출</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      handleCsvDownload();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-slate-100"
                  >
                    <Download className="h-4 w-4 text-slate-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">전체 일정 CSV 내려받기</div>
                      <div className="text-[10px] text-slate-500">UTF-8 BOM 호환 표준 CSV</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* 핵심 출력 CTA */}
            <button
              type="button"
              onClick={() => setDoorSignOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Archive className="h-3.5 w-3.5 text-amber-300" />
              문 앞 시간표 .hwpx
            </button>

            {/* Gemini BYOK API 키 */}
            <button
              type="button"
              onClick={() => setApiKeyOpen(true)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                schedule.apiKey
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              title="Google AI Studio BYOK API 키 설정"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {schedule.apiKey ? 'Gemini' : '오프라인'}
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 space-y-5">
        {/* 학사 블랙아웃 활성 주차 안내 배너 */}
        {schedule.blockoutEval.activeBlockouts.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-xs text-indigo-950">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarOff className="h-4 w-4 text-indigo-600 shrink-0" />
              <span className="font-bold">선택 주차 학사 통제 적용 중:</span>
              {schedule.blockoutEval.activeBlockouts.map((b) => (
                <span
                  key={b.id}
                  className="rounded-full bg-white border border-indigo-200 px-2.5 py-0.5 font-semibold text-indigo-900"
                >
                  {b.title} ({b.startDate.slice(5)}~{b.endDate.slice(5)})
                </span>
              ))}
              {schedule.blockoutEval.suppressedBookings.length > 0 && (
                <span className="font-semibold text-indigo-700">
                  · 시험/공휴일 보류 {schedule.blockoutEval.suppressedBookings.length}건
                </span>
              )}
            </div>
            {schedule.blockoutEval.maintenanceRoomIds.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  schedule.applyMaintenanceRelocation(schedule.blockoutEval.maintenanceRoomIds)
                }
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                <Wrench className="h-3.5 w-3.5" />
                공사 공간 일정 대체 재배정
              </button>
            )}
          </div>
        )}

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
                        {schedule.conflictStats.resourceShortage > 0 && (
                          <span className="rounded-full bg-rose-200 px-2 py-0.5 text-rose-900">
                            공유기자재 부족 {schedule.conflictStats.resourceShortage}건
                          </span>
                        )}
                        {schedule.conflictStats.roomMaintenance > 0 && (
                          <span className="rounded-full bg-red-200 px-2 py-0.5 text-red-900">
                            시설 공사 {schedule.conflictStats.roomMaintenance}건
                          </span>
                        )}
                        {schedule.conflictStats.warningsTotal > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowWarningsList((v) => !v)}
                            className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-amber-900 hover:bg-amber-100"
                          >
                            운영 경고(버퍼·소음·교사) {schedule.conflictStats.warningsTotal}건{' '}
                            {showWarningsList ? '▲' : '▼'}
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
                        if (conflict.roomId) setSelectedRoomId(conflict.roomId);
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
                    운영 권고 경고 (전환 버퍼 · 인접 정숙실 소음 · 동일 교사 이중배정)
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
                    공간·정원·장비·공유기자재 충돌이 모두 해소되었으며 P1 정규수업 {p1Count}건이 100% 보호되었습니다.
                    {schedule.conflictStats.warningsTotal > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowWarningsList((v) => !v)}
                        className="ml-2 font-semibold text-amber-800 underline"
                      >
                        운영 경고 {schedule.conflictStats.warningsTotal}건 보기
                      </button>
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
              <span>무서버 PWA · IndexedDB</span>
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
          timeSlots={schedule.timeSlots}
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
          onBulkUpdate={schedule.bulkUpdateBookings}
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

      {/* 전체 모달 & 드로어 */}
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
        timeSlots={schedule.timeSlots}
        sharedResources={schedule.sharedResources}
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
        blockouts={schedule.blockouts}
        activeWeekMonday={schedule.activeWeekMonday}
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
        bookings={schedule.bookings}
        semesterMeta={schedule.semesterMeta}
        timeSlots={schedule.timeSlots}
        sharedResources={schedule.sharedResources}
        onImport={schedule.replaceBookingsFromImport}
        onNotify={schedule.notify}
      />

      <RequestPortalModal
        open={portalOpen}
        onClose={() => setPortalOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.bookings}
        requests={schedule.requests}
        semesterMeta={schedule.semesterMeta}
        timeSlots={schedule.timeSlots}
        onSubmitRequest={schedule.submitRequest}
        onApproveRequest={schedule.approveRequest}
        onRejectRequest={schedule.rejectRequest}
        onImportTickets={schedule.importTicketsBatch}
        onRestoreWorkspace={schedule.restoreWorkspace}
        onOpenReadOnlyRoom={(rId) => setReadOnlyRoomId(rId)}
        onOpenFileSync={() => setFileSyncOpen(true)}
        onNotify={schedule.notify}
      />

      <BellScheduleModal
        open={bellModalOpen}
        onClose={() => setBellModalOpen(false)}
        currentLevel={schedule.semesterMeta.schoolLevel ?? 'high'}
        currentSlots={schedule.timeSlots}
        onApply={schedule.updateBellSchedule}
      />

      <SharedResourceModal
        open={resourceModalOpen}
        onClose={() => setResourceModalOpen(false)}
        resources={schedule.sharedResources}
        bookings={schedule.bookings}
        timeSlots={schedule.timeSlots}
        onSave={schedule.saveSharedResources}
      />

      <BlockoutManagerModal
        open={blockoutModalOpen}
        onClose={() => setBlockoutModalOpen(false)}
        rooms={schedule.rooms}
        blockouts={schedule.blockouts}
        onSave={schedule.saveBlockouts}
        onRelocateMaintenance={schedule.applyMaintenanceRelocation}
        onJumpToWeek={(mon) => schedule.setActiveWeekMonday(mon)}
      />

      <SemesterArchiveModal
        open={semesterModalOpen}
        onClose={() => setSemesterModalOpen(false)}
        semesters={schedule.semesters}
        activeSemesterId={schedule.activeSemesterId}
        currentBookingCount={schedule.bookings.length}
        snapshots={schedule.snapshots}
        onSwitchSemester={schedule.switchSemester}
        onCreateSemester={schedule.createNewSemester}
        onDeleteSemester={schedule.deleteSemester}
        onSaveSnapshot={schedule.saveNamedSnapshot}
        onRestoreSnapshot={schedule.restoreNamedSnapshot}
        onDeleteSnapshot={schedule.deleteNamedSnapshot}
      />

      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.visibleBookings}
        onSelectRoom={(rId) => {
          setSelectedRoomId(rId);
          setViewMode('room-week');
        }}
        onEditBooking={(bk) => {
          setEditingBooking(bk);
          setPresetSlot(null);
          setBookingEditorOpen(true);
        }}
        actions={{
          openAutoResolve: () => void handleOpenAutoResolve(),
          openWeather: () => setWeatherOpen(true),
          openAnalytics: () => setAnalyticsOpen(true),
          openBellSchedule: () => setBellModalOpen(true),
          openSharedResources: () => setResourceModalOpen(true),
          openBlockouts: () => setBlockoutModalOpen(true),
          openSemesters: () => setSemesterModalOpen(true),
          openAuditLog: () => setAuditOpen(true),
          openPortal: () => setPortalOpen(true),
          openCsvExcel: () => setCsvMappingOpen(true),
          openDoorSign: () => setDoorSignOpen(true),
          openNlParse: () => setNlModalOpen(true),
          switchTeacherView: () => setViewMode('teacher-week'),
          openSlotFinder: () => setSlotFinderOpen(true),
          openKiosk: () => setKioskOpen(true),
          openFileSync: () => setFileSyncOpen(true),
          openOnboarding: () => setOnboardingOpen(true),
        }}
      />

      <FileSyncAndMergeModal
        open={fileSyncOpen}
        onClose={() => setFileSyncOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.bookings}
        requests={schedule.requests}
        semesterMeta={schedule.semesterMeta}
        boundFileHandle={schedule.boundFileHandle}
        boundFileName={schedule.boundFileName}
        autoSaveBoundFile={schedule.autoSaveBoundFile}
        lastFileSavedAt={schedule.lastFileSavedAt}
        unsavedChangesSinceBackup={schedule.unsavedChangesSinceBackup}
        onBindFileHandle={schedule.bindLocalFileHandle}
        onToggleAutoSave={schedule.setAutoSaveBoundFile}
        onMarkBackedUp={schedule.markBackedUp}
        onApplyWorkspace={schedule.applyMergedWorkspace}
        onNotify={schedule.notify}
      />

      <EmptySlotFinderModal
        open={slotFinderOpen}
        onClose={() => setSlotFinderOpen(false)}
        rooms={schedule.rooms}
        bookings={schedule.visibleBookings}
        timeSlots={schedule.timeSlots}
        sharedResources={schedule.sharedResources}
        blockouts={schedule.blockouts}
        activeWeekMonday={schedule.activeWeekMonday}
        onBookSlot={(slot) => {
          setEditingBooking(null);
          setPresetSlot(slot);
          setBookingEditorOpen(true);
        }}
      />

      <SchoolOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        currentMeta={schedule.semesterMeta}
        onComplete={schedule.applyOnboardingPreset}
      />

      <AuditLogModal
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        logs={schedule.auditLogs}
        semesterMeta={schedule.semesterMeta}
        onClear={schedule.clearAuditLogs}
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
