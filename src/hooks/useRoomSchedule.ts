import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AcademicBlockout,
  AuditLogEntry,
  BookingItem,
  BookingRequest,
  DayOfWeek,
  NamedSnapshot,
  ResolutionOption,
  ResolutionPipelineResult,
  RoomSpec,
  SchoolLevel,
  SemesterMeta,
  SemesterWorkspaceRecord,
  SharedResource,
  TimeSlotPreset,
  getActiveTimeSlots,
  remapBookingsToNewBellSchedule,
} from '../types/roomSync';
import {
  DEFAULT_SEMESTER_META,
  SAMPLE_BLOCKOUTS,
  SAMPLE_ROOMS,
  SAMPLE_SHARED_RESOURCES,
  createSampleBookings,
  createSampleRequests,
} from '../data/sampleSchoolData';
import {
  detectAllRoomIssues,
  detectRoomConflicts,
  filterBookingsForWeek,
  indexConflictsByBooking,
} from '../services/scheduler/roomConflictDetector';
import {
  buildMaintenanceRelocationPlan,
  evaluateBlockoutsForWeek,
} from '../services/scheduler/blockoutEngine';
import {
  refineResolutionPipeline,
  runConflictResolutionPipeline,
} from '../services/gemini/roomSyncPipeline';
import { getStoredApiKey, setStoredApiKey } from '../services/gemini/geminiClient';
import {
  clearWorkspaceDb,
  deleteSemesterRecordFromDb,
  deleteSnapshotFromDb,
  loadAllSemestersFromDb,
  loadSnapshotsFromDb,
  loadWorkspaceFromDb,
  saveSemesterRecordToDb,
  saveSnapshotToDb,
  saveWorkspaceToDb,
} from '../services/storage/roomDb';
import {
  createTabSyncChannel,
  exportWorkspaceJson,
} from '../services/collab/collabSyncService';
import {
  DecodedRequestTicket,
  buildRequestFingerprint,
} from '../services/collab/serverlessRequestCodec';
import { WorkspaceBundle } from '../services/collab/workspaceDiff';
import {
  LocalFileHandleLike,
  writeToBoundFile,
} from '../services/storage/localFileSync';
import type { SchoolOnboardingPreset } from '../components/SchoolOnboardingModal';

export interface ToastNotice {
  id: number;
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

const DEFAULT_SEMESTER_ID = 'sem-2026-2';

export function useRoomSchedule() {
  const senderIdRef = useRef(`tab-${Math.random().toString(36).slice(2, 10)}`);
  const applyingRemoteRef = useRef(false);
  const tabChannelRef = useRef<ReturnType<typeof createTabSyncChannel> | null>(null);

  const [activeSemesterId, setActiveSemesterId] = useState<string>(DEFAULT_SEMESTER_ID);
  const [semesters, setSemesters] = useState<SemesterWorkspaceRecord[]>([]);
  const [snapshots, setSnapshots] = useState<NamedSnapshot[]>([]);

  const [rooms, setRooms] = useState<RoomSpec[]>(SAMPLE_ROOMS);
  const [bookings, setBookings] = useState<BookingItem[]>(() => createSampleBookings());
  const [requests, setRequests] = useState<BookingRequest[]>(() => createSampleRequests());
  const [sharedResources, setSharedResources] = useState<SharedResource[]>(SAMPLE_SHARED_RESOURCES);
  const [blockouts, setBlockouts] = useState<AcademicBlockout[]>(SAMPLE_BLOCKOUTS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [semesterMeta, setSemesterMeta] = useState<SemesterMeta>(DEFAULT_SEMESTER_META);
  const [activeWeekMonday, setActiveWeekMonday] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [historyStack, setHistoryStack] = useState<BookingItem[][]>([]);
  const [redoStack, setRedoStack] = useState<BookingItem[][]>([]);
  const [apiKey, setApiKeyState] = useState<string>(() => getStoredApiKey());

  const [isSolving, setIsSolving] = useState(false);
  const [resolutionResult, setResolutionResult] = useState<ResolutionPipelineResult | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  // Track 2: 로컬/공유 폴더 파일 직접 연동 (File System Access API) 상태
  const [boundFileHandle, setBoundFileHandle] = useState<LocalFileHandleLike | null>(null);
  const [autoSaveBoundFile, setAutoSaveBoundFile] = useState<boolean>(true);
  const [lastFileSavedAt, setLastFileSavedAt] = useState<string | null>(null);
  const [unsavedChangesSinceBackup, setUnsavedChangesSinceBackup] = useState<number>(0);

  const notify = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    setToast({ id: Date.now(), tone, message });
  }, []);

  const recordAudit = useCallback(
    (action: AuditLogEntry['action'], summary: string, affectedCount?: number) => {
      const entry: AuditLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        action,
        summary,
        affectedCount,
      };
      setAuditLogs((prev) => [entry, ...prev].slice(0, 150));
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // IndexedDB 초기 로드 (활성 워크스페이스 + 다학기 목록 + 스냅샷)
  useEffect(() => {
    let active = true;
    Promise.all([loadWorkspaceFromDb(), loadAllSemestersFromDb(), loadSnapshotsFromDb()])
      .then(([saved, savedSemesters, savedSnapshots]) => {
        if (!active) return;
        if (saved && saved.rooms.length > 0) {
          setRooms(saved.rooms);
          setBookings(saved.bookings);
          if (saved.requests) setRequests(saved.requests);
          if (saved.sharedResources) setSharedResources(saved.sharedResources);
          if (saved.blockouts) setBlockouts(saved.blockouts);
          if (saved.auditLogs) setAuditLogs(saved.auditLogs);
          if (saved.semesterMeta) setSemesterMeta(saved.semesterMeta);
        }
        if (savedSemesters.length > 0) {
          setSemesters(savedSemesters);
        }
        if (savedSnapshots.length > 0) {
          setSnapshots(savedSnapshots);
        }
      })
      .finally(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // 다중 탭 BroadcastChannel 실시간 동기화 (무서버 로컬 협업)
  useEffect(() => {
    const channel = createTabSyncChannel(senderIdRef.current, (payload) => {
      applyingRemoteRef.current = true;
      setRooms(payload.rooms);
      setBookings(payload.bookings);
      if (Array.isArray(payload.requests)) setRequests(payload.requests);
      if (payload.semesterMeta) setSemesterMeta(payload.semesterMeta);
      window.setTimeout(() => {
        applyingRemoteRef.current = false;
      }, 150);
    });
    tabChannelRef.current = channel;
    return () => {
      channel.close();
      tabChannelRef.current = null;
    };
  }, []);

  // 변경 시 IndexedDB 저장 + 다학기 현재 레코드 갱신 + 다중 탭 브로드캐스트
  useEffect(() => {
    if (!hydrated) return;
    void saveWorkspaceToDb({
      rooms,
      bookings,
      requests,
      sharedResources,
      blockouts,
      auditLogs,
      semesterMeta,
    });

    const currentRecord: SemesterWorkspaceRecord = {
      id: activeSemesterId,
      name: `${semesterMeta.schoolName} ${semesterMeta.semesterLabel}`,
      rooms,
      bookings,
      requests,
      sharedResources,
      blockouts,
      auditLogs,
      semesterMeta,
      updatedAt: new Date().toISOString(),
    };
    void saveSemesterRecordToDb(currentRecord);
    setSemesters((prev) =>
      prev.some((s) => s.id === currentRecord.id)
        ? prev.map((s) => (s.id === currentRecord.id ? currentRecord : s))
        : [...prev, currentRecord],
    );

    if (!applyingRemoteRef.current) {
      tabChannelRef.current?.broadcast({ rooms, bookings, requests, semesterMeta });
      setUnsavedChangesSinceBackup((c) => c + 1);
    }
  }, [
    rooms,
    bookings,
    requests,
    sharedResources,
    blockouts,
    auditLogs,
    semesterMeta,
    activeSemesterId,
    hydrated,
  ]);

  // Track 2: 연결된 로컬/공유 폴더 파일 디바운스 자동 저장
  useEffect(() => {
    if (!hydrated || !boundFileHandle || !autoSaveBoundFile) return;
    const timer = window.setTimeout(() => {
      const json = exportWorkspaceJson({ rooms, bookings, requests, semesterMeta });
      void writeToBoundFile(boundFileHandle, json)
        .then(() => {
          setLastFileSavedAt(new Date().toISOString());
          setUnsavedChangesSinceBackup(0);
        })
        .catch(() => {
          // 권한 만료 등은 수동 저장 시 안내
        });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    hydrated,
    boundFileHandle,
    autoSaveBoundFile,
    rooms,
    bookings,
    requests,
    semesterMeta,
  ]);

  const timeSlots = useMemo(() => getActiveTimeSlots(semesterMeta), [semesterMeta]);

  // 1) 주차 필터링 → 2) 학사 블랙아웃(시험·공휴일 보류 / 공사 통제 감지)
  const weekFilteredBookings = useMemo(
    () => filterBookingsForWeek(bookings, activeWeekMonday),
    [bookings, activeWeekMonday],
  );

  const blockoutEval = useMemo(
    () => evaluateBlockoutsForWeek(rooms, weekFilteredBookings, blockouts, activeWeekMonday),
    [rooms, weekFilteredBookings, blockouts, activeWeekMonday],
  );

  const visibleBookings = blockoutEval.activeBookings;

  // 3) 통합 충돌(공간·정원·장비·공유기자재·공사통제) + 운영 경고(버퍼·소음·교사이중배정)
  const issues = useMemo(
    () =>
      detectAllRoomIssues(rooms, visibleBookings, {
        sharedResources,
        maintenanceConflicts: blockoutEval.maintenanceConflicts,
      }),
    [rooms, visibleBookings, sharedResources, blockoutEval.maintenanceConflicts],
  );

  const conflicts = issues.critical;
  const warnings = issues.warnings;
  const conflictsByBookingId = useMemo(
    () => indexConflictsByBooking(issues.all),
    [issues.all],
  );

  const conflictStats = useMemo(() => {
    let timeOverlap = 0;
    let capacityExceeded = 0;
    let equipmentMissing = 0;
    let externalRestricted = 0;
    let resourceShortage = 0;
    let roomMaintenance = 0;
    for (const c of conflicts) {
      if (c.type === 'time_overlap') timeOverlap++;
      else if (c.type === 'capacity_exceeded') capacityExceeded++;
      else if (c.type === 'equipment_missing') equipmentMissing++;
      else if (c.type === 'external_restricted') externalRestricted++;
      else if (c.type === 'resource_shortage') resourceShortage++;
      else if (c.type === 'room_maintenance') roomMaintenance++;
    }
    return {
      total: conflicts.length,
      warningsTotal: warnings.length,
      timeOverlap,
      capacityExceeded,
      equipmentMissing,
      externalRestricted,
      resourceShortage,
      roomMaintenance,
    };
  }, [conflicts, warnings.length]);

  const pushHistory = useCallback((prev: BookingItem[]) => {
    setHistoryStack((stack) => [...stack.slice(-24), prev]);
    setRedoStack([]);
  }, []);

  const undo = useCallback(() => {
    setHistoryStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((rStack) => [...rStack.slice(-24), bookings]);
      setBookings(previous);
      recordAudit('undo_redo', '이전 시간표 상태로 되돌리기(Undo)');
      notify('이전 시간표 상태로 되돌렸습니다.', 'info');
      return stack.slice(0, -1);
    });
  }, [bookings, notify, recordAudit]);

  const redo = useCallback(() => {
    setRedoStack((rStack) => {
      if (rStack.length === 0) return rStack;
      const next = rStack[rStack.length - 1];
      setHistoryStack((hStack) => [...hStack.slice(-24), bookings]);
      setBookings(next);
      recordAudit('undo_redo', '되돌린 시간표 다시 실행(Redo)');
      notify('되돌린 변경을 다시 적용했습니다.', 'info');
      return rStack.slice(0, -1);
    });
  }, [bookings, notify, recordAudit]);

  const saveApiKey = useCallback(
    (nextKey: string) => {
      setStoredApiKey(nextKey);
      setApiKeyState(nextKey.trim());
      notify(
        nextKey.trim()
          ? 'Google AI Studio API 키가 이 브라우저(localStorage)에 저장되었습니다.'
          : 'API 키를 해제하고 오프라인 결정론적 솔버 모드로 전환했습니다.',
        'success',
      );
    },
    [notify],
  );

  // Track 1: 학교급별 시정표 변경 (+ 기존 일정 교시 기준 리매핑 옵션)
  const updateBellSchedule = useCallback(
    (level: SchoolLevel, nextSlots: TimeSlotPreset[], remapExisting: boolean) => {
      const oldSlots = getActiveTimeSlots(semesterMeta);
      if (remapExisting) {
        pushHistory(bookings);
        const remapped = remapBookingsToNewBellSchedule(bookings, oldSlots, nextSlots);
        setBookings(remapped);
      }
      setSemesterMeta((prev) => ({
        ...prev,
        schoolLevel: level,
        timeSlots: nextSlots,
      }));
      setResolutionResult(null);
      recordAudit(
        'settings_change',
        `학교 시정표 변경 (${level} · ${nextSlots.length}개 시간대${remapExisting ? ' · 기존 일정 자동 재매핑' : ''})`,
      );
      notify(
        `시정표가 적용되었습니다${remapExisting ? ' (기존 일정 시각 자동 변환 완료)' : ''}.`,
        'success',
      );
    },
    [semesterMeta, bookings, pushHistory, recordAudit, notify],
  );

  const moveBookingSlot = useCallback(
    (
      bookingId: string,
      target: { roomId: string; day: DayOfWeek; startMin: number; endMin: number },
    ): { moved: boolean; reason?: string } => {
      const existing = bookings.find((b) => b.id === bookingId);
      if (!existing) return { moved: false, reason: '예약을 찾을 수 없습니다.' };

      if (existing.priority === 1 || existing.locked) {
        notify(
          `[P1 정규수업 고정] '${existing.title}'은(는) 절대 보호 대상입니다. 수정이 필요하면 카드를 클릭해 편집하세요.`,
          'warning',
        );
        return { moved: false, reason: 'P1 locked' };
      }

      const duration = Math.max(30, existing.endMin - existing.startMin);
      const nextEnd =
        target.endMin > target.startMin ? target.endMin : target.startMin + duration;

      const updatedList = bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              roomId: target.roomId,
              day: target.day,
              startMin: target.startMin,
              endMin: nextEnd,
            }
          : b,
      );

      const nextConflicts = detectRoomConflicts(rooms, updatedList);
      const newIssuesForThis = nextConflicts.filter((c) => c.bookingIds.includes(bookingId));

      pushHistory(bookings);
      setBookings(updatedList);
      setResolutionResult(null);
      const toRoomName = rooms.find((r) => r.id === target.roomId)?.name ?? target.roomId;
      recordAudit('booking_move', `'${existing.title}' → ${toRoomName} (${target.day}) 이동`, 1);

      if (newIssuesForThis.length === 0) {
        notify(`'${existing.title}' 이동 완료 — 해당 슬롯 충돌 없음`, 'success');
      } else {
        notify(`'${existing.title}' 이동됨 — 주의: ${newIssuesForThis[0].summary}`, 'warning');
      }
      return { moved: true };
    },
    [bookings, rooms, pushHistory, notify, recordAudit],
  );

  const upsertBooking = useCallback(
    (item: BookingItem) => {
      pushHistory(bookings);
      const normalized: BookingItem = {
        ...item,
        locked: item.priority === 1 ? true : item.locked,
      };
      const exists = bookings.some((b) => b.id === normalized.id);
      setBookings((prev) =>
        exists
          ? prev.map((b) => (b.id === normalized.id ? normalized : b))
          : [...prev, normalized],
      );
      setResolutionResult(null);
      recordAudit(
        exists ? 'booking_edit' : 'booking_add',
        `${exists ? '일정 수정' : '새 일정 등록'}: '${normalized.title}'`,
        1,
      );
      notify(`'${normalized.title}' 일정이 저장되었습니다.`, 'success');
    },
    [bookings, pushHistory, notify, recordAudit],
  );

  const deleteBooking = useCallback(
    (bookingId: string) => {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) return;
      pushHistory(bookings);
      setBookings((prev) => prev.filter((b) => b.id !== bookingId));
      setResolutionResult(null);
      recordAudit('booking_delete', `일정 삭제: '${target.title}'`, 1);
      notify(`'${target.title}' 일정을 삭제했습니다.`, 'info');
    },
    [bookings, pushHistory, notify, recordAudit],
  );

  const appendBookings = useCallback(
    (newItems: BookingItem[], label = '대관 일정') => {
      if (newItems.length === 0) return;
      pushHistory(bookings);
      setBookings((prev) => [
        ...prev,
        ...newItems.map((item) => ({
          ...item,
          locked: item.priority === 1 ? true : item.locked,
        })),
      ]);
      setResolutionResult(null);
      recordAudit('import', `${label} ${newItems.length}건 추가`, newItems.length);
      notify(`${label} ${newItems.length}건을 시간표에 추가했습니다.`, 'success');
    },
    [bookings, pushHistory, notify, recordAudit],
  );

  const replaceBookingsFromImport = useCallback(
    (imported: BookingItem[], mode: 'replace' | 'append') => {
      pushHistory(bookings);
      setBookings((prev) => (mode === 'replace' ? imported : [...prev, ...imported]));
      setResolutionResult(null);
      recordAudit(
        'import',
        `CSV/Excel 일정 ${imported.length}건 ${mode === 'replace' ? '전체 교체' : '병합'}`,
        imported.length,
      );
      notify(
        mode === 'replace'
          ? `일정 ${imported.length}건으로 전체 시간표를 교체했습니다.`
          : `일정 ${imported.length}건을 기존 시간표에 병합했습니다.`,
        'success',
      );
    },
    [bookings, pushHistory, notify, recordAudit],
  );

  const applyCustomBookingsPlan = useCallback(
    (nextBookings: BookingItem[], label: string) => {
      pushHistory(bookings);
      setBookings(nextBookings);
      setResolutionResult(null);
      recordAudit('weather_fallback', `${label} 적용`);
      notify(`${label}이(가) 시간표에 적용되었습니다.`, 'success');
    },
    [bookings, pushHistory, notify, recordAudit],
  );

  // Track 3: 공사 통제 공간 원클릭 대체 재배정
  const applyMaintenanceRelocation = useCallback(
    (blockedRoomIds: string[]) => {
      if (blockedRoomIds.length === 0) return;
      const plan = buildMaintenanceRelocationPlan(rooms, bookings, blockedRoomIds);
      pushHistory(bookings);
      setBookings(plan.resolvedBookings);
      setResolutionResult(null);
      recordAudit(
        'auto_resolve',
        `시설 공사·점검 공간 대체 재배정 (${plan.moves.length}건 이동)`,
        plan.moves.length,
      );
      notify(
        `공사 통제 공간 일정 ${plan.moves.length}건을 가용 대체 공간으로 재배정했습니다.`,
        'success',
      );
    },
    [rooms, bookings, pushHistory, recordAudit, notify],
  );

  // 교직원 대관 신청 제출 / 승인 / 반려
  const submitRequest = useCallback(
    (req: Omit<BookingRequest, 'id' | 'status' | 'submittedAt'>) => {
      const created: BookingRequest = {
        ...req,
        id: `req-${Date.now()}`,
        status: 'pending',
        submittedAt: new Date().toISOString(),
      };
      setRequests((prev) => [created, ...prev]);
      notify(`'${req.booking.title}' 대관 신청이 승인함에 접수되었습니다.`, 'success');
    },
    [notify],
  );

  const approveRequest = useCallback(
    (requestId: string) => {
      const target = requests.find((r) => r.id === requestId);
      if (!target || target.status !== 'pending') return;

      pushHistory(bookings);
      const newBooking: BookingItem = {
        ...target.booking,
        id: `approved-${target.id}`,
        locked: target.booking.priority === 1,
      };
      setBookings((prev) => [...prev, newBooking]);
      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? { ...r, status: 'approved', reviewedAt: new Date().toISOString() }
            : r,
        ),
      );
      setResolutionResult(null);
      recordAudit('request_approve', `교직원 신청 승인: '${target.booking.title}'`, 1);
      notify(`'${target.booking.title}' 대관 신청을 승인하고 시간표에 반영했습니다.`, 'success');
    },
    [requests, bookings, pushHistory, notify, recordAudit],
  );

  const rejectRequest = useCallback(
    (requestId: string, reason: string) => {
      const target = requests.find((r) => r.id === requestId);
      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'rejected',
                reviewedAt: new Date().toISOString(),
                reviewNote: reason,
              }
            : r,
        ),
      );
      if (target) {
        recordAudit('request_reject', `교직원 신청 반려: '${target.booking.title}' (${reason})`, 1);
      }
      notify('해당 대관 신청을 반려 처리했습니다.', 'info');
    },
    [requests, notify, recordAudit],
  );

  const saveSharedResources = useCallback(
    (next: SharedResource[]) => {
      setSharedResources(next);
      recordAudit('settings_change', `이동식 공유 기자재 마스터 저장 (${next.length}종)`);
      notify(`이동식 공유 기자재(${next.length}종) 설정이 저장되었습니다.`, 'success');
    },
    [recordAudit, notify],
  );

  const saveBlockouts = useCallback(
    (next: AcademicBlockout[]) => {
      setBlockouts(next);
      recordAudit('settings_change', `학사 블랙아웃·시설 점검 일정 저장 (${next.length}건)`);
      notify(`학사 블랙아웃·공사 통제 일정(${next.length}건)이 저장되었습니다.`, 'success');
    },
    [recordAudit, notify],
  );

  // Track 4: 다학기 전환 / 새 학기 복제 생성 / 명명 스냅샷 저장·복원
  const switchSemester = useCallback(
    (semesterId: string) => {
      const target = semesters.find((s) => s.id === semesterId);
      if (!target) return;
      setActiveSemesterId(target.id);
      setRooms(target.rooms);
      setBookings(target.bookings);
      setRequests(target.requests ?? []);
      setSharedResources(target.sharedResources ?? SAMPLE_SHARED_RESOURCES);
      setBlockouts(target.blockouts ?? []);
      setAuditLogs(target.auditLogs ?? []);
      setSemesterMeta(target.semesterMeta);
      setActiveWeekMonday(null);
      setHistoryStack([]);
      setRedoStack([]);
      setResolutionResult(null);
      notify(`'${target.name}' 학기 작업공간으로 전환했습니다.`, 'success');
    },
    [semesters, notify],
  );

  const createNewSemester = useCallback(
    (params: {
      semesterLabel: string;
      startDate: string;
      endDate: string;
      copyMode: 'p1_only' | 'all' | 'empty';
    }) => {
      const newId = `sem-${Date.now()}`;
      const clonedBookings =
        params.copyMode === 'empty'
          ? []
          : params.copyMode === 'p1_only'
            ? bookings.filter((b) => b.priority === 1 || b.locked).map((b) => ({ ...b }))
            : bookings.map((b) => ({ ...b }));

      const nextMeta: SemesterMeta = {
        ...semesterMeta,
        semesterLabel: params.semesterLabel.trim() || '새 학기',
        semesterStartDate: params.startDate,
        semesterEndDate: params.endDate,
      };

      const record: SemesterWorkspaceRecord = {
        id: newId,
        name: `${nextMeta.schoolName} ${nextMeta.semesterLabel}`,
        rooms: rooms.map((r) => ({ ...r })),
        bookings: clonedBookings,
        requests: [],
        sharedResources: sharedResources.map((r) => ({ ...r })),
        blockouts: [],
        auditLogs: [
          {
            id: `log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: 'semester_switch',
            summary: `새 학기 생성: ${nextMeta.semesterLabel} (복제 모드: ${params.copyMode}, ${clonedBookings.length}건)`,
          },
        ],
        semesterMeta: nextMeta,
        updatedAt: new Date().toISOString(),
      };

      setActiveSemesterId(newId);
      setBookings(record.bookings);
      setRequests([]);
      setBlockouts([]);
      setAuditLogs(record.auditLogs);
      setSemesterMeta(nextMeta);
      setActiveWeekMonday(null);
      setHistoryStack([]);
      setRedoStack([]);
      void saveSemesterRecordToDb(record);
      setSemesters((prev) => [...prev, record]);
      notify(`새 학기 '${record.name}'(${clonedBookings.length}건)을 생성하고 전환했습니다.`, 'success');
    },
    [bookings, rooms, sharedResources, semesterMeta, notify],
  );

  const deleteSemester = useCallback(
    (semesterId: string) => {
      if (semesters.length <= 1 || semesterId === activeSemesterId) return;
      void deleteSemesterRecordFromDb(semesterId);
      setSemesters((prev) => prev.filter((s) => s.id !== semesterId));
      notify('선택한 학기 아카이브를 삭제했습니다.', 'info');
    },
    [semesters.length, activeSemesterId, notify],
  );

  const saveNamedSnapshot = useCallback(
    (label: string) => {
      const snap: NamedSnapshot = {
        id: `snap-${Date.now()}`,
        label: label.trim() || `스냅샷 ${new Date().toLocaleTimeString('ko-KR')}`,
        createdAt: new Date().toISOString(),
        semesterId: activeSemesterId,
        bookingCount: bookings.length,
        bookings: bookings.map((b) => ({ ...b })),
        rooms: rooms.map((r) => ({ ...r })),
      };
      void saveSnapshotToDb(snap);
      setSnapshots((prev) => [snap, ...prev].slice(0, 20));
      notify(`스냅샷 '${snap.label}'(${snap.bookingCount}건)을 저장했습니다.`, 'success');
    },
    [activeSemesterId, bookings, rooms, notify],
  );

  const restoreNamedSnapshot = useCallback(
    (snapshotId: string) => {
      const target = snapshots.find((s) => s.id === snapshotId);
      if (!target) return;
      pushHistory(bookings);
      setRooms(target.rooms);
      setBookings(target.bookings);
      setResolutionResult(null);
      recordAudit('semester_switch', `스냅샷 복원: '${target.label}' (${target.bookingCount}건)`);
      notify(`스냅샷 '${target.label}'으로 시간표를 복원했습니다.`, 'success');
    },
    [snapshots, bookings, pushHistory, recordAudit, notify],
  );

  const deleteNamedSnapshot = useCallback((snapshotId: string) => {
    void deleteSnapshotFromDb(snapshotId);
    setSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
  }, []);

  const restoreWorkspace = useCallback(
    (data: {
      rooms: RoomSpec[];
      bookings: BookingItem[];
      requests: BookingRequest[];
      semesterMeta: SemesterMeta;
    }) => {
      pushHistory(bookings);
      setRooms(data.rooms);
      setBookings(data.bookings);
      setRequests(data.requests);
      setSemesterMeta(data.semesterMeta);
      setResolutionResult(null);
      recordAudit('import', `JSON 전체 백업 스냅샷 복원 (${data.bookings.length}건)`);
    },
    [bookings, pushHistory, recordAudit],
  );

  // Track 2: 스마트 Diff·Merge 적용
  const applyMergedWorkspace = useCallback(
    (next: WorkspaceBundle, auditSummary: string, toastMsg: string) => {
      pushHistory(bookings);
      setRooms(next.rooms);
      setBookings(next.bookings);
      setRequests(next.requests);
      setSemesterMeta(next.semesterMeta);
      setResolutionResult(null);
      recordAudit('import', auditSummary, next.bookings.length);
      notify(toastMsg, 'success');
    },
    [bookings, pushHistory, recordAudit, notify],
  );

  const bindLocalFileHandle = useCallback(
    (handle: LocalFileHandleLike | null, savedAt?: string) => {
      setBoundFileHandle(handle);
      if (savedAt) {
        setLastFileSavedAt(savedAt);
        setUnsavedChangesSinceBackup(0);
      }
    },
    [],
  );

  const markBackedUp = useCallback((savedAt?: string) => {
    setLastFileSavedAt(savedAt ?? new Date().toISOString());
    setUnsavedChangesSinceBackup(0);
  }, []);

  // Track 1: 무서버 RSREQ 티켓 일괄 접수 (중복 자동 필터링)
  const importTicketsBatch = useCallback(
    (tickets: DecodedRequestTicket[]): { addedCount: number; skippedCount: number } => {
      const existingFingerprints = new Set(
        requests.map((r) => buildRequestFingerprint({ purpose: r.purpose, booking: r.booking })),
      );
      const validRoomIds = new Set(rooms.map((r) => r.id));
      const fallbackRoomId = rooms[0]?.id ?? '';

      const newItems: BookingRequest[] = [];
      let skippedCount = 0;

      for (const t of tickets) {
        if (existingFingerprints.has(t.fingerprint)) {
          skippedCount++;
          continue;
        }
        existingFingerprints.add(t.fingerprint);
        newItems.push({
          id: `req-tk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          status: 'pending',
          submittedAt: t.createdAt ?? new Date().toISOString(),
          purpose: t.draft.purpose,
          booking: {
            ...t.draft.booking,
            roomId: validRoomIds.has(t.draft.booking.roomId)
              ? t.draft.booking.roomId
              : fallbackRoomId,
          },
        });
      }

      if (newItems.length > 0) {
        setRequests((prev) => [...newItems, ...prev]);
        recordAudit(
          'import',
          `무서버 신청 티켓 일괄 접수 (${newItems.length}건 추가 · 중복 ${skippedCount}건 제외)`,
          newItems.length,
        );
        notify(
          `무서버 신청 티켓 ${newItems.length}건을 승인함에 접수했습니다.${
            skippedCount > 0 ? ` (중복 ${skippedCount}건 제외)` : ''
          }`,
          'success',
        );
      } else {
        notify('새로 접수할 신청 티켓이 없습니다 (모두 이미 접수된 항목).', 'info');
      }

      return { addedCount: newItems.length, skippedCount };
    },
    [requests, rooms, recordAudit, notify],
  );

  // Track 4: 우리 학교 30초 세팅 마법사 적용
  const applyOnboardingPreset = useCallback(
    (preset: SchoolOnboardingPreset) => {
      pushHistory(bookings);
      const pickedIds = new Set(preset.rooms.map((r) => r.id));
      const nextBookings =
        preset.startMode === 'empty'
          ? []
          : remapBookingsToNewBellSchedule(
              createSampleBookings().filter((b) => pickedIds.has(b.roomId)),
              DEFAULT_SEMESTER_META.timeSlots ?? [],
              preset.semesterMeta.timeSlots ?? [],
            );

      setRooms(preset.rooms);
      setSemesterMeta(preset.semesterMeta);
      setBookings(nextBookings);
      setRequests(preset.startMode === 'empty' ? [] : createSampleRequests());
      setActiveWeekMonday(null);
      setResolutionResult(null);
      recordAudit(
        'settings_change',
        `우리 학교 세팅 완료: ${preset.semesterMeta.schoolName} (${preset.rooms.length}개 공간 · ${
          preset.startMode === 'empty' ? '빈 시간표' : `샘플 ${nextBookings.length}건`
        })`,
        nextBookings.length,
      );
      notify(
        `'${preset.semesterMeta.schoolName}' 맞춤 세팅이 완료되었습니다 (${preset.rooms.length}개 공간 · 일정 ${nextBookings.length}건).`,
        'success',
      );
    },
    [bookings, pushHistory, recordAudit, notify],
  );

  // Track 4: 다중 선택 일괄 편집 (단일 Undo 스냅샷)
  const bulkUpdateBookings = useCallback(
    (
      ids: string[],
      op:
        | { type: 'delete' }
        | { type: 'lock'; locked: boolean }
        | { type: 'department'; department: string }
        | { type: 'move_day'; day: DayOfWeek },
    ) => {
      if (ids.length === 0) return;
      const targetSet = new Set(ids);
      pushHistory(bookings);

      if (op.type === 'delete') {
        const deletable = bookings.filter((b) => targetSet.has(b.id) && b.priority !== 1 && !b.locked);
        const lockedSkipped = ids.length - deletable.length;
        const delIds = new Set(deletable.map((b) => b.id));
        setBookings((prev) => prev.filter((b) => !delIds.has(b.id)));
        setResolutionResult(null);
        recordAudit('booking_delete', `일괄 삭제 ${deletable.length}건 (P1 고정 ${lockedSkipped}건 보호)`, deletable.length);
        notify(
          `선택 일정 ${deletable.length}건을 삭제했습니다.${
            lockedSkipped > 0 ? ` (P1 고정 ${lockedSkipped}건은 보호됨)` : ''
          }`,
          'info',
        );
      } else if (op.type === 'lock') {
        setBookings((prev) =>
          prev.map((b) =>
            targetSet.has(b.id)
              ? { ...b, locked: op.locked || b.priority === 1 }
              : b,
          ),
        );
        setResolutionResult(null);
        recordAudit(
          'booking_edit',
          `일괄 잠금 상태 변경: ${ids.length}건 → ${op.locked ? '고정 잠금' : '잠금 해제'}`,
          ids.length,
        );
        notify(
          `${ids.length}건 일정을 ${op.locked ? '고정 잠금' : '잠금 해제(P1 제외)'} 처리했습니다.`,
          'success',
        );
      } else if (op.type === 'department') {
        const nextDept = op.department.trim();
        if (!nextDept) return;
        setBookings((prev) =>
          prev.map((b) => (targetSet.has(b.id) ? { ...b, department: nextDept } : b)),
        );
        recordAudit('booking_edit', `일괄 부서 변경: ${ids.length}건 → '${nextDept}'`, ids.length);
        notify(`${ids.length}건 일정의 부서를 '${nextDept}'(으)로 변경했습니다.`, 'success');
      } else if (op.type === 'move_day') {
        let moved = 0;
        setBookings((prev) =>
          prev.map((b) => {
            if (!targetSet.has(b.id) || b.priority === 1 || b.locked) return b;
            moved++;
            return { ...b, day: op.day };
          }),
        );
        setResolutionResult(null);
        recordAudit('booking_move', `일괄 요일 이동: ${moved}건 → ${op.day}`, moved);
        notify(`${moved}건 일정의 요일을 일괄 이동했습니다.`, 'success');
      }
    },
    [bookings, pushHistory, recordAudit, notify],
  );

  const saveRoomsMaster = useCallback(
    (nextRooms: RoomSpec[]) => {
      setRooms(nextRooms);
      setResolutionResult(null);
      recordAudit('settings_change', `특별실·공용공간 마스터 저장 (${nextRooms.length}개)`);
      notify(`특별실·공용공간 마스터(${nextRooms.length}개)가 저장되었습니다.`, 'success');
    },
    [notify, recordAudit],
  );

  const resetToSampleData = useCallback(async () => {
    pushHistory(bookings);
    await clearWorkspaceDb();
    setRooms(SAMPLE_ROOMS);
    setBookings(createSampleBookings());
    setRequests(createSampleRequests());
    setSharedResources(SAMPLE_SHARED_RESOURCES);
    setBlockouts(SAMPLE_BLOCKOUTS);
    setSemesterMeta(DEFAULT_SEMESTER_META);
    setActiveWeekMonday(null);
    setResolutionResult(null);
    recordAudit('settings_change', '표준 학교 샘플 데이터(10개 공간 · 120건)로 초기화');
    notify(
      '표준 샘플(10개 특별실 · 120건 예약 · 의도적 충돌 8건 포함)로 초기화했습니다.',
      'info',
    );
  }, [bookings, pushHistory, notify, recordAudit]);

  const generateResolutions = useCallback(
    async (forceOffline = false): Promise<ResolutionPipelineResult | null> => {
      if (conflicts.length === 0) {
        notify('현재 해결할 충돌이 0건입니다.', 'success');
        return null;
      }
      setIsSolving(true);
      try {
        const result = await runConflictResolutionPipeline(
          rooms,
          bookings,
          apiKey,
          forceOffline,
        );
        setResolutionResult(result);
        notify(
          result.source === 'gemini_code_execution'
            ? 'Gemini 3.5 Flash-Lite Python 알고리즘으로 충돌 0건 대안 A/B를 생성했습니다.'
            : '대안 A(대체 공간 우선) · 대안 B(시간 이동 우선) 분석을 완료했습니다.',
          'success',
        );
        return result;
      } finally {
        setIsSolving(false);
      }
    },
    [conflicts.length, rooms, bookings, apiKey, notify],
  );

  const refineResolutions = useCallback(
    async (instruction: string): Promise<void> => {
      if (!resolutionResult || !instruction.trim()) return;
      setIsSolving(true);
      try {
        const refined = await refineResolutionPipeline({
          instruction: instruction.trim(),
          previousResult: resolutionResult,
          rooms,
          bookings,
          apiKey,
        });
        setResolutionResult(refined);
        notify('추가 조건을 반영하여 대안 A/B를 재계산했습니다.', 'success');
      } finally {
        setIsSolving(false);
      }
    },
    [resolutionResult, rooms, bookings, apiKey, notify],
  );

  const applyResolutionOption = useCallback(
    (option: ResolutionOption) => {
      pushHistory(bookings);
      setBookings(option.resolvedBookings);
      setResolutionResult(null);
      recordAudit(
        'auto_resolve',
        `${option.label} 적용 (${option.stats.movedCount}건 조정 · 잔여 충돌 ${option.remainingConflicts.length}건)`,
        option.stats.movedCount,
      );
      notify(
        `${option.label} 적용 완료 (${option.stats.movedCount}건 조정 · 잔여 충돌 ${option.remainingConflicts.length}건 · P1 정규수업 100% 고정)`,
        option.remainingConflicts.length === 0 ? 'success' : 'warning',
      );
    },
    [bookings, pushHistory, notify, recordAudit],
  );

  return {
    rooms,
    bookings,
    visibleBookings,
    requests,
    pendingRequestsCount: requests.filter((r) => r.status === 'pending').length,
    sharedResources,
    saveSharedResources,
    blockouts,
    saveBlockouts,
    blockoutEval,
    applyMaintenanceRelocation,
    auditLogs,
    clearAuditLogs: () => setAuditLogs([]),
    semesterMeta,
    setSemesterMeta,
    timeSlots,
    updateBellSchedule,
    semesters,
    activeSemesterId,
    switchSemester,
    createNewSemester,
    deleteSemester,
    snapshots,
    saveNamedSnapshot,
    restoreNamedSnapshot,
    deleteNamedSnapshot,
    activeWeekMonday,
    setActiveWeekMonday,
    conflicts,
    warnings,
    conflictsByBookingId,
    conflictStats,
    canUndo: historyStack.length > 0,
    canRedo: redoStack.length > 0,
    undo,
    redo,
    apiKey,
    saveApiKey,
    isSolving,
    resolutionResult,
    setResolutionResult,
    toast,
    notify,
    moveBookingSlot,
    upsertBooking,
    deleteBooking,
    appendBookings,
    replaceBookingsFromImport,
    applyCustomBookingsPlan,
    submitRequest,
    approveRequest,
    rejectRequest,
    importTicketsBatch,
    restoreWorkspace,
    applyMergedWorkspace,
    boundFileHandle,
    boundFileName: boundFileHandle?.name ?? null,
    autoSaveBoundFile,
    setAutoSaveBoundFile,
    lastFileSavedAt,
    unsavedChangesSinceBackup,
    bindLocalFileHandle,
    markBackedUp,
    applyOnboardingPreset,
    bulkUpdateBookings,
    saveRoomsMaster,
    resetToSampleData,
    generateResolutions,
    refineResolutions,
    applyResolutionOption,
  };
}
