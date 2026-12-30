import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  Inbox,
  QrCode,
  Send,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  BookingItem,
  BookingRequest,
  DAY_FULL_LABELS,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  FirebaseSyncConfig,
  PRIORITY_META,
  PriorityLevel,
  RoomSpec,
  SemesterMeta,
  TIME_SLOT_PRESETS,
  formatTimeRange,
  minutesToTime,
  timeToMinutes,
} from '../types/roomSync';
import { detectRoomConflicts } from '../services/scheduler/roomConflictDetector';
import { buildRoomQrUrl } from '../services/export/roomSignHwpxBuilder';
import {
  exportWorkspaceJson,
  parseWorkspaceJson,
} from '../services/collab/collabSyncService';
import { downloadTextFile } from '../services/export/roomIcsExporter';
import { ModalDialog } from './ModalDialog';

interface RequestPortalModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests: BookingRequest[];
  semesterMeta: SemesterMeta;
  firebaseConfig: FirebaseSyncConfig;
  syncStatus: { mode: 'local' | 'firebase'; message: string };
  onSubmitRequest: (req: Omit<BookingRequest, 'id' | 'status' | 'submittedAt'>) => void;
  onApproveRequest: (requestId: string) => void;
  onRejectRequest: (requestId: string, reason: string) => void;
  onSaveFirebaseConfig: (cfg: FirebaseSyncConfig) => void;
  onRestoreWorkspace: (data: {
    rooms: RoomSpec[];
    bookings: BookingItem[];
    requests: BookingRequest[];
    semesterMeta: SemesterMeta;
  }) => void;
  onOpenReadOnlyRoom: (roomId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const RequestPortalModal: React.FC<RequestPortalModalProps> = ({
  open,
  onClose,
  rooms,
  bookings,
  requests,
  semesterMeta,
  firebaseConfig,
  syncStatus,
  onSubmitRequest,
  onApproveRequest,
  onRejectRequest,
  onSaveFirebaseConfig,
  onRestoreWorkspace,
  onOpenReadOnlyRoom,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'inbox' | 'submit' | 'sync'>('inbox');
  const jsonInputRef = useRef<HTMLInputElement>(null);

  // 교직원 신청 폼 상태
  const [title, setTitle] = useState('');
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? '');
  const [day, setDay] = useState<DayOfWeek>('thu');
  const [startStr, setStartStr] = useState('14:40');
  const [endStr, setEndStr] = useState('15:30');
  const [priority, setPriority] = useState<PriorityLevel>(3);
  const [department, setDepartment] = useState('창체동아리부');
  const [requester, setRequester] = useState('');
  const [attendees, setAttendees] = useState(28);
  const [purpose, setPurpose] = useState('');
  const [recurrence, setRecurrence] = useState<'weekly' | 'single_date'>('single_date');
  const [specificDate, setSpecificDate] = useState('2026-09-10');

  // Firebase 설정 폼
  const [fbDraft, setFbDraft] = useState<FirebaseSyncConfig>(firebaseConfig);
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);

  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  // 신청 폼 사전 충돌 시뮬레이션
  const draftPrecheck = useMemo(() => {
    const startMin = timeToMinutes(startStr);
    const endMin = Math.max(startMin + 30, timeToMinutes(endStr));
    const candidate: BookingItem = {
      id: '__req_preview__',
      roomId,
      day,
      startMin,
      endMin,
      title: title || '신청 일정',
      department,
      requester: requester || '신청자',
      priority,
      locked: false,
      attendees,
      requiredEquipment: [],
      recurrence,
      specificDate: recurrence === 'single_date' ? specificDate : undefined,
    };
    return detectRoomConflicts(rooms, [...bookings, candidate]).filter((c) =>
      c.bookingIds.includes('__req_preview__'),
    );
  }, [rooms, bookings, roomId, day, startStr, endStr, title, department, requester, priority, attendees, recurrence, specificDate]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const startMin = timeToMinutes(startStr);
    const endMin = Math.max(startMin + 30, timeToMinutes(endStr));
    onSubmitRequest({
      purpose: purpose.trim() || `${title.trim()} 대관 요청`,
      booking: {
        roomId,
        day,
        startMin,
        endMin,
        title: title.trim(),
        department: department.trim() || '교무기획부',
        requester: requester.trim() || '신청 교사',
        priority,
        attendees: Math.max(1, attendees),
        requiredEquipment: [],
        recurrence,
        specificDate: recurrence === 'single_date' ? specificDate : undefined,
      },
    });
    setTitle('');
    setPurpose('');
    setActiveTab('inbox');
  };

  const handleExportJson = () => {
    const json = exportWorkspaceJson({ rooms, bookings, requests, semesterMeta });
    downloadTextFile(
      json,
      `${semesterMeta.schoolName}_${semesterMeta.semesterLabel}_roomsync_백업.json`,
      'application/json;charset=utf-8',
    );
    onNotify('전체 공간·일정·신청함 JSON 백업 파일을 내려받았습니다.', 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseWorkspaceJson(text);
    if (!parsed) {
      onNotify('유효한 RoomSync 백업 JSON 파일이 아닙니다.', 'error');
    } else {
      onRestoreWorkspace(parsed);
      onNotify(`백업 스냅샷(${parsed.rooms.length}개 공간 · ${parsed.bookings.length}건 일정)을 복원했습니다.`, 'success');
    }
    if (jsonInputRef.current) jsonInputRef.current.value = '';
  };

  const handleCopyQrLink = async (rId: string) => {
    try {
      await navigator.clipboard.writeText(buildRoomQrUrl(rId));
      setCopiedRoomId(rId);
      window.setTimeout(() => setCopiedRoomId((prev) => (prev === rId ? null : prev)), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="교직원 대관 신청 · 승인함 & 실시간 협업 센터"
      subtitle="교직원 신청 접수 → 충돌 사전 검증 → 원클릭 승인 및 실시간 동기화·QR 공유를 관리합니다."
      size="xl"
    >
      <div className="space-y-4">
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportJson}
          className="hidden"
          aria-hidden="true"
        />

        {/* 탭 바 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                activeTab === 'inbox'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              관리자 승인함
              {pendingCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] text-white">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('submit')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                activeTab === 'submit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              교직원 대관 신청서 작성
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sync')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                activeTab === 'sync'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              실시간 동기화 · QR · 백업
            </button>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              syncStatus.mode === 'firebase'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                syncStatus.mode === 'firebase' ? 'bg-emerald-500' : 'bg-indigo-500'
              }`}
            />
            {syncStatus.message}
          </span>
        </div>

        {/* 탭 1: 관리자 승인함 */}
        {activeTab === 'inbox' && (
          <div className="space-y-3">
            {requests.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
                접수된 교직원 대관 신청이 없습니다.
              </div>
            ) : (
              requests.map((req) => {
                const room = roomMap.get(req.booking.roomId);
                const pMeta = PRIORITY_META[req.booking.priority];
                const testConflicts =
                  req.status === 'pending'
                    ? detectRoomConflicts(rooms, [
                        ...bookings,
                        { ...req.booking, id: `__check_${req.id}`, locked: false },
                      ]).filter((c) => c.bookingIds.includes(`__check_${req.id}`))
                    : [];

                return (
                  <div
                    key={req.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              req.status === 'pending'
                                ? 'bg-amber-100 text-amber-900'
                                : req.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {req.status === 'pending'
                              ? '승인 대기'
                              : req.status === 'approved'
                                ? '승인 완료'
                                : '반려됨'}
                          </span>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${pMeta.badgeClass}`}>
                            {pMeta.code}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {req.booking.title}
                          </span>
                          {req.booking.recurrence === 'single_date' && req.booking.specificDate && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                              단발 {req.booking.specificDate}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600">
                          <strong>{room?.name ?? req.booking.roomId}</strong> ·{' '}
                          {DAY_LABELS[req.booking.day]}요일{' '}
                          {formatTimeRange(req.booking.startMin, req.booking.endMin)} ·{' '}
                          {req.booking.department} {req.booking.requester} ({req.booking.attendees}명)
                        </div>
                        <p className="text-xs text-slate-500">사유: {req.purpose}</p>
                      </div>

                      {req.status === 'pending' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onRejectRequest(req.id, '희망 시간대 조정 필요')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            반려
                          </button>
                          <button
                            type="button"
                            onClick={() => onApproveRequest(req.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            승인 및 시간표 반영
                          </button>
                        </div>
                      )}
                    </div>

                    {req.status === 'pending' && (
                      <div
                        className={`rounded-lg px-3 py-2 text-xs flex items-center gap-1.5 ${
                          testConflicts.length === 0
                            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                            : 'bg-rose-50 text-rose-900 border border-rose-200'
                        }`}
                      >
                        {testConflicts.length === 0 ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>사전 충돌 검증 통과 — 현재 시간표와 충돌 없이 즉시 승인 가능합니다.</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                            <span>사전 충돌 {testConflicts.length}건 감지: {testConflicts[0].summary}</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* 탭 2: 교직원 신청 폼 */}
        {activeTab === 'submit' && (
          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="req-title" className="block text-xs font-semibold text-slate-700 mb-1">
                  행사 / 수업명 *
                </label>
                <input
                  id="req-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 2학년 융합독서 토론회"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="req-room" className="block text-xs font-semibold text-slate-700 mb-1">
                  희망 공간 *
                </label>
                <select
                  id="req-room"
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (최대 {r.maxCapacity}명)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">일정 유형</label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as 'weekly' | 'single_date')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="single_date">특정일 단발 행사</option>
                  <option value="weekly">매주 정기 반복</option>
                </select>
              </div>

              {recurrence === 'single_date' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">특정 날짜</label>
                  <input
                    type="date"
                    value={specificDate}
                    onChange={(e) => setSpecificDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">요일</label>
                <select
                  value={day}
                  onChange={(e) => setDay(e.target.value as DayOfWeek)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {DAY_ORDER.map((d) => (
                    <option key={d} value={d}>
                      {DAY_FULL_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">우선순위</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value) as PriorityLevel)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value={2}>P2 학사행사</option>
                  <option value={3}>P3 방과후·동아리</option>
                  <option value={4}>P4 외부개방</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {TIME_SLOT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setStartStr(minutesToTime(preset.startMin));
                      setEndStr(minutesToTime(preset.endMin));
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium hover:bg-indigo-50"
                  >
                    {preset.shortLabel}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">시작</label>
                  <input
                    type="time"
                    value={startStr}
                    onChange={(e) => setStartStr(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">종료</label>
                  <input
                    type="time"
                    value={endStr}
                    onChange={(e) => setEndStr(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">담당 부서</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">신청자명</label>
                  <input
                    type="text"
                    value={requester}
                    onChange={(e) => setRequester(e.target.value)}
                    placeholder="예: 박지훈"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">인원(명)</label>
                  <input
                    type="number"
                    min={1}
                    value={attendees}
                    onChange={(e) => setAttendees(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="req-purpose" className="block text-xs font-semibold text-slate-700 mb-1">
                대관 목적 및 요청사항
              </label>
              <input
                id="req-purpose"
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="예: 외부 강사 특강으로 무선 마이크 2대 필요"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                draftPrecheck.length === 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {draftPrecheck.length === 0
                ? '✓ 선택한 공간·시간대는 현재 비어 있으며 정원 조건을 충족합니다.'
                : `⚠ 사전 충돌 알림: ${draftPrecheck[0].summary} (신청 제출 후 관리자 승인함에서 조정 가능)`}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Send className="h-4 w-4" />
                대관 신청서 제출
              </button>
            </div>
          </form>
        )}

        {/* 탭 3: 실시간 동기화 · QR · 백업 */}
        {activeTab === 'sync' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Firebase 실시간 협업 설정 */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Cloud className="h-4 w-4 text-indigo-600" />
                  Firebase Firestore 다사용자 실시간 동기화 (선택)
                </h2>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={fbDraft.enabled}
                    onChange={(e) => setFbDraft({ ...fbDraft, enabled: e.target.checked })}
                    className="accent-indigo-600"
                  />
                  활성화
                </label>
              </div>
              <p className="text-xs text-slate-500">
                학교 Firebase 프로젝트의 웹 설정을 입력하면 교무부·행정실·교직원 간 시간표 및 신청함이 Firestore로 실시간 동기화됩니다. 미설정 시에도 로컬 IndexedDB + 다중 탭 동기화가 기본 동작합니다.
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                <input
                  type="text"
                  placeholder="학교 공유 코드 (예: hanbit-2026)"
                  value={fbDraft.schoolCode}
                  onChange={(e) => setFbDraft({ ...fbDraft, schoolCode: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2"
                />
                <input
                  type="text"
                  placeholder="Firebase Project ID"
                  value={fbDraft.projectId}
                  onChange={(e) => setFbDraft({ ...fbDraft, projectId: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2"
                />
                <input
                  type="text"
                  placeholder="Firebase Web API Key"
                  value={fbDraft.apiKey}
                  onChange={(e) => setFbDraft({ ...fbDraft, apiKey: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2"
                />
                <input
                  type="text"
                  placeholder="Firebase App ID"
                  value={fbDraft.appId}
                  onChange={(e) => setFbDraft({ ...fbDraft, appId: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onSaveFirebaseConfig(fbDraft)}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  동기화 설정 저장
                </button>
              </div>
            </div>

            {/* JSON 스냅샷 백업 + 특별실별 QR 읽기전용 링크 */}
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900">
                  학기 전체 스냅샷 JSON 백업 / 복원
                </h2>
                <p className="text-xs text-slate-600">
                  서버 없이도 교무기획부 ↔ 행정실 담당자끼리 전체 공간·일정·신청함 파일을 그대로 주고받을 수 있습니다.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    전체 JSON 백업
                  </button>
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    JSON 스냅샷 복원
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <QrCode className="h-4 w-4 text-teal-600" />
                  특별실 문 앞 QR 실시간 조회 링크
                </h2>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {rooms.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-slate-800">{r.name}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onOpenReadOnlyRoom(r.id);
                            onClose();
                          }}
                          className="rounded border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          미리보기
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyQrLink(r.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {copiedRoomId === r.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedRoomId === r.id ? '복사됨' : 'URL 복사'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
