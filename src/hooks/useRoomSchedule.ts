import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookingItem,
  DayOfWeek,
  ResolutionOption,
  ResolutionPipelineResult,
  RoomSpec,
  SemesterMeta,
} from '../types/roomSync';
import {
  DEFAULT_SEMESTER_META,
  SAMPLE_ROOMS,
  createSampleBookings,
} from '../data/sampleSchoolData';
import {
  detectRoomConflicts,
  indexConflictsByBooking,
} from '../services/scheduler/roomConflictDetector';
import { runConflictResolutionPipeline } from '../services/gemini/roomSyncPipeline';
import { getStoredApiKey, setStoredApiKey } from '../services/gemini/geminiClient';
import {
  clearWorkspaceDb,
  loadWorkspaceFromDb,
  saveWorkspaceToDb,
} from '../services/storage/roomDb';

export interface ToastNotice {
  id: number;
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export function useRoomSchedule() {
  const [rooms, setRooms] = useState<RoomSpec[]>(SAMPLE_ROOMS);
  const [bookings, setBookings] = useState<BookingItem[]>(() => createSampleBookings());
  const [semesterMeta, setSemesterMeta] = useState<SemesterMeta>(DEFAULT_SEMESTER_META);
  const [hydrated, setHydrated] = useState(false);

  const [historyStack, setHistoryStack] = useState<BookingItem[][]>([]);
  const [apiKey, setApiKeyState] = useState<string>(() => getStoredApiKey());

  const [isSolving, setIsSolving] = useState(false);
  const [resolutionResult, setResolutionResult] = useState<ResolutionPipelineResult | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const notify = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    setToast({ id: Date.now(), tone, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // IndexedDB 초기 로드
  useEffect(() => {
    let active = true;
    loadWorkspaceFromDb()
      .then((saved) => {
        if (!active) return;
        if (saved && saved.rooms.length > 0) {
          setRooms(saved.rooms);
          setBookings(saved.bookings);
          if (saved.semesterMeta) setSemesterMeta(saved.semesterMeta);
        }
      })
      .finally(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // 변경 시 자동 IndexedDB 저장
  useEffect(() => {
    if (!hydrated) return;
    void saveWorkspaceToDb({ rooms, bookings, semesterMeta });
  }, [rooms, bookings, semesterMeta, hydrated]);

  const conflicts = useMemo(() => detectRoomConflicts(rooms, bookings), [rooms, bookings]);
  const conflictsByBookingId = useMemo(() => indexConflictsByBooking(conflicts), [conflicts]);

  const conflictStats = useMemo(() => {
    let timeOverlap = 0;
    let capacityExceeded = 0;
    let equipmentMissing = 0;
    let externalRestricted = 0;
    for (const c of conflicts) {
      if (c.type === 'time_overlap') timeOverlap++;
      else if (c.type === 'capacity_exceeded') capacityExceeded++;
      else if (c.type === 'equipment_missing') equipmentMissing++;
      else if (c.type === 'external_restricted') externalRestricted++;
    }
    return {
      total: conflicts.length,
      timeOverlap,
      capacityExceeded,
      equipmentMissing,
      externalRestricted,
    };
  }, [conflicts]);

  const pushHistory = useCallback((prev: BookingItem[]) => {
    setHistoryStack((stack) => [...stack.slice(-19), prev]);
  }, []);

  const undo = useCallback(() => {
    setHistoryStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setBookings(previous);
      notify('이전 시간표 상태로 되돌렸습니다.', 'info');
      return stack.slice(0, -1);
    });
  }, [notify]);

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

  // 예약 드래그 이동 (실시간 재검증 + P1 보호)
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

      if (newIssuesForThis.length === 0) {
        notify(`'${existing.title}' 이동 완료 — 해당 슬롯 충돌 없음`, 'success');
      } else {
        notify(
          `'${existing.title}' 이동됨 — 주의: ${newIssuesForThis[0].summary}`,
          'warning',
        );
      }
      return { moved: true };
    },
    [bookings, rooms, pushHistory, notify],
  );

  const upsertBooking = useCallback(
    (item: BookingItem) => {
      pushHistory(bookings);
      const normalized: BookingItem = {
        ...item,
        locked: item.priority === 1 ? true : item.locked,
      };
      setBookings((prev) => {
        const exists = prev.some((b) => b.id === normalized.id);
        return exists
          ? prev.map((b) => (b.id === normalized.id ? normalized : b))
          : [...prev, normalized];
      });
      setResolutionResult(null);
      notify(`'${normalized.title}' 일정이 저장되었습니다.`, 'success');
    },
    [bookings, pushHistory, notify],
  );

  const deleteBooking = useCallback(
    (bookingId: string) => {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) return;
      pushHistory(bookings);
      setBookings((prev) => prev.filter((b) => b.id !== bookingId));
      setResolutionResult(null);
      notify(`'${target.title}' 일정을 삭제했습니다.`, 'info');
    },
    [bookings, pushHistory, notify],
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
      notify(`${label} ${newItems.length}건을 시간표에 추가했습니다.`, 'success');
    },
    [bookings, pushHistory, notify],
  );

  const replaceBookingsFromImport = useCallback(
    (imported: BookingItem[], mode: 'replace' | 'append') => {
      pushHistory(bookings);
      setBookings((prev) => (mode === 'replace' ? imported : [...prev, ...imported]));
      setResolutionResult(null);
      notify(
        mode === 'replace'
          ? `CSV 일정 ${imported.length}건으로 전체 시간표를 교체했습니다.`
          : `CSV 일정 ${imported.length}건을 기존 시간표에 병합했습니다.`,
        'success',
      );
    },
    [bookings, pushHistory, notify],
  );

  const saveRoomsMaster = useCallback(
    (nextRooms: RoomSpec[]) => {
      setRooms(nextRooms);
      setResolutionResult(null);
      notify(`특별실·공용공간 마스터(${nextRooms.length}개)가 저장되었습니다.`, 'success');
    },
    [notify],
  );

  const resetToSampleData = useCallback(async () => {
    pushHistory(bookings);
    await clearWorkspaceDb();
    setRooms(SAMPLE_ROOMS);
    setBookings(createSampleBookings());
    setSemesterMeta(DEFAULT_SEMESTER_META);
    setResolutionResult(null);
    notify(
      '표준 샘플(10개 특별실 · 120건 예약 · 의도적 충돌 8건 포함)로 초기화했습니다.',
      'info',
    );
  }, [bookings, pushHistory, notify]);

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

  const applyResolutionOption = useCallback(
    (option: ResolutionOption) => {
      pushHistory(bookings);
      setBookings(option.resolvedBookings);
      setResolutionResult(null);
      notify(
        `${option.label} 적용 완료 (${option.stats.movedCount}건 조정 · 잔여 충돌 ${option.remainingConflicts.length}건 · P1 정규수업 100% 고정)`,
        option.remainingConflicts.length === 0 ? 'success' : 'warning',
      );
    },
    [bookings, pushHistory, notify],
  );

  return {
    rooms,
    bookings,
    semesterMeta,
    setSemesterMeta,
    conflicts,
    conflictsByBookingId,
    conflictStats,
    canUndo: historyStack.length > 0,
    undo,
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
    saveRoomsMaster,
    resetToSampleData,
    generateResolutions,
    applyResolutionOption,
  };
}
