import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileDiff,
  FolderSync,
  HardDrive,
  RefreshCw,
  Save,
  Unlink,
  Upload,
} from 'lucide-react';
import {
  BookingItem,
  BookingRequest,
  DAY_LABELS,
  RoomSpec,
  SemesterMeta,
  formatTimeRange,
} from '../types/roomSync';
import {
  exportWorkspaceJson,
  parseWorkspaceJson,
} from '../services/collab/collabSyncService';
import {
  WorkspaceBundle,
  computeWorkspaceDiff,
  mergeWorkspaces,
} from '../services/collab/workspaceDiff';
import {
  LocalFileHandleLike,
  createAndBindLocalJsonFile,
  isFileSystemAccessSupported,
  openAndBindLocalJsonFile,
  readFromBoundFile,
  writeToBoundFile,
} from '../services/storage/localFileSync';
import { downloadTextFile } from '../services/export/roomIcsExporter';
import { ModalDialog } from './ModalDialog';

interface FileSyncAndMergeModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests: BookingRequest[];
  semesterMeta: SemesterMeta;
  boundFileHandle: LocalFileHandleLike | null;
  boundFileName: string | null;
  autoSaveBoundFile: boolean;
  lastFileSavedAt: string | null;
  unsavedChangesSinceBackup: number;
  onBindFileHandle: (handle: LocalFileHandleLike | null, savedAt?: string) => void;
  onToggleAutoSave: (enabled: boolean) => void;
  onMarkBackedUp: (savedAt?: string) => void;
  onApplyWorkspace: (
    next: WorkspaceBundle,
    auditSummary: string,
    toastMsg: string,
  ) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const FileSyncAndMergeModal: React.FC<FileSyncAndMergeModalProps> = ({
  open,
  onClose,
  rooms,
  bookings,
  requests,
  semesterMeta,
  boundFileHandle,
  boundFileName,
  autoSaveBoundFile,
  lastFileSavedAt,
  unsavedChangesSinceBackup,
  onBindFileHandle,
  onToggleAutoSave,
  onMarkBackedUp,
  onApplyWorkspace,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fsSupported = isFileSystemAccessSupported();

  const [incomingBundle, setIncomingBundle] = useState<WorkspaceBundle | null>(null);
  const [incomingLabel, setIncomingLabel] = useState<string>('');
  const [selectedAddedIds, setSelectedAddedIds] = useState<Set<string>>(new Set());
  const [selectedModifiedIds, setSelectedModifiedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const currentBundle: WorkspaceBundle = useMemo(
    () => ({ rooms, bookings, requests, semesterMeta }),
    [rooms, bookings, requests, semesterMeta],
  );

  const diffReport = useMemo(
    () => (incomingBundle ? computeWorkspaceDiff(currentBundle, incomingBundle) : null),
    [currentBundle, incomingBundle],
  );

  const roomMap = useMemo(() => {
    const map = new Map<string, RoomSpec>();
    rooms.forEach((r) => map.set(r.id, r));
    incomingBundle?.rooms.forEach((r) => {
      if (!map.has(r.id)) map.set(r.id, r);
    });
    return map;
  }, [rooms, incomingBundle]);

  const loadDiffFromText = (text: string, label: string) => {
    const parsed = parseWorkspaceJson(text);
    if (!parsed) {
      onNotify('유효한 RoomSync 백업 JSON 파일이 아닙니다.', 'error');
      return;
    }
    const diff = computeWorkspaceDiff(currentBundle, parsed);
    setIncomingBundle(parsed);
    setIncomingLabel(label);
    setSelectedAddedIds(new Set(diff.addedBookings.map((b) => b.id)));
    setSelectedModifiedIds(new Set(diff.modifiedBookings.map((m) => m.after.id)));
  };

  const handleDownloadJsonBackup = () => {
    const json = exportWorkspaceJson(currentBundle);
    downloadTextFile(
      json,
      `${semesterMeta.schoolName}_${semesterMeta.semesterLabel}_roomsync_백업.json`,
      'application/json;charset=utf-8',
    );
    const now = new Date().toISOString();
    onMarkBackedUp(now);
    onNotify('전체 공간·일정·신청함 JSON 백업 파일을 내려받았습니다.', 'success');
  };

  const handleFileInputSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    loadDiffFromText(text, file.name);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCreateBindFile = async () => {
    setBusy(true);
    try {
      const json = exportWorkspaceJson(currentBundle);
      const suggested = `${semesterMeta.schoolName}_${semesterMeta.semesterLabel}_roomsync.json`;
      const { handle } = await createAndBindLocalJsonFile(json, suggested);
      const now = new Date().toISOString();
      onBindFileHandle(handle, now);
      onNotify(`'${handle.name}' 파일에 연결하고 초기 저장을 완료했습니다.`, 'success');
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        onNotify(
          `파일 연결 취소 또는 오류: ${err instanceof Error ? err.message : '다시 시도해 주세요'}`,
          'warning',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenBindFile = async () => {
    setBusy(true);
    try {
      const { handle, text } = await openAndBindLocalJsonFile();
      onBindFileHandle(handle);
      loadDiffFromText(text, `${handle.name} (연결된 로컬 파일)`);
      onNotify(`'${handle.name}' 파일을 연결했습니다. 아래 비교 결과에서 병합/복원을 선택하세요.`, 'info');
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        onNotify(
          `파일 열기 오류: ${err instanceof Error ? err.message : '다시 시도해 주세요'}`,
          'warning',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleManualWriteBoundFile = async () => {
    if (!boundFileHandle) return;
    setBusy(true);
    try {
      const json = exportWorkspaceJson(currentBundle);
      await writeToBoundFile(boundFileHandle, json);
      const now = new Date().toISOString();
      onMarkBackedUp(now);
      onNotify(`연결된 파일 '${boundFileHandle.name}'에 최신 일정을 저장했습니다.`, 'success');
    } catch (err) {
      onNotify(
        `로컬 파일 저장 실패: ${err instanceof Error ? err.message : '권한을 다시 확인해 주세요'}`,
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReloadBoundFile = async () => {
    if (!boundFileHandle) return;
    setBusy(true);
    try {
      const { text, name } = await readFromBoundFile(boundFileHandle);
      loadDiffFromText(text, `${name} (최신 다시 읽기)`);
      onNotify(`'${name}' 파일의 최신 내용과 현재 보드를 비교했습니다.`, 'info');
    } catch (err) {
      onNotify(
        `로컬 파일 읽기 실패: ${err instanceof Error ? err.message : '권한을 확인해 주세요'}`,
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleApplyMerge = (mode: 'merge_additive' | 'merge_selected' | 'replace') => {
    if (!incomingBundle) return;
    const { merged, stats } = mergeWorkspaces(currentBundle, incomingBundle, {
      mode,
      selectedAddedIds,
      selectedModifiedIds,
    });
    const label =
      mode === 'replace'
        ? `JSON 전체 복원 (${incomingLabel} · 일정 ${merged.bookings.length}건)`
        : `JSON 스마트 병합 (${incomingLabel} · +${stats.added}건 추가 · ~${stats.updated}건 갱신)`;
    const toastMsg =
      mode === 'replace'
        ? `백업 파일 '${incomingLabel}'으로 전체 복원했습니다 (일정 ${merged.bookings.length}건 · Undo 가능).`
        : `스마트 병합 완료: 신규 일정 +${stats.added}건, 수정 반영 ${stats.updated}건, 신규 신청 +${stats.newRequests}건`;

    onApplyWorkspace(merged, label, toastMsg);
    setIncomingBundle(null);
  };

  const toggleId = (set: Set<string>, id: string, setter: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="로컬 파일 자동 연동 & 스마트 JSON 비교·병합"
      subtitle="백엔드 없이 OneDrive·구글드라이브·내 PC 폴더의 파일 1개로 안전하게 자동 저장하고, 덮어쓰기 사고 없이 차이만 병합합니다."
      size="xl"
    >
      <div className="space-y-5">
        {/* 섹션 1: File System Access API 로컬/공유 폴더 파일 연동 */}
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FolderSync className="h-4 w-4 text-indigo-600" />
                <h2 className="text-sm font-extrabold text-indigo-950">
                  1. 로컬 · 학교 공유 폴더 파일 직접 연동 (자동 저장)
                </h2>
                {boundFileName && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" />
                    연결됨: {boundFileName}
                  </span>
                )}
              </div>
              <p className="text-xs text-indigo-900/80">
                학교 공용 <strong>OneDrive · Google Drive 동기화 폴더</strong>나 내 PC의{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono">roomsync.json</code> 파일에 연결해 두면
                일정이 바뀔 때마다 자동 저장되며, 다른 담당자 PC에서도 해당 파일을 열어 안전하게 이어 작업할 수 있습니다.
              </p>
            </div>

            {unsavedChangesSinceBackup > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                <AlertCircle className="h-3.5 w-3.5" />
                최근 백업 이후 변경 {unsavedChangesSinceBackup}건
              </span>
            )}
          </div>

          {fsSupported ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-white px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {!boundFileHandle ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreateBindFile()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <HardDrive className="h-3.5 w-3.5" />
                      새 동기화 파일 만들기·연결
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleOpenBindFile()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      <FolderSync className="h-3.5 w-3.5" />
                      기존 JSON 파일 연결·비교
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleManualWriteBoundFile()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      지금 파일에 저장
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReloadBoundFile()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      파일 최신 변경 비교
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onBindFileHandle(null);
                        onNotify('로컬 파일 자동 연동을 해제했습니다.', 'info');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      연결 해제
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-600">
                {boundFileHandle && (
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSaveBoundFile}
                      onChange={(e) => onToggleAutoSave(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    변경 시 자동 저장
                  </label>
                )}
                {lastFileSavedAt && (
                  <span className="text-[11px] text-slate-500">
                    마지막 파일 저장: {new Date(lastFileSavedAt).toLocaleTimeString('ko-KR')}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              현재 브라우저는 File System Access API를 지원하지 않습니다. 아래의{' '}
              <strong>JSON 백업 다운로드 / 스마트 비교·병합 불러오기</strong>를 사용해 주세요 (Chrome·Edge에서는 폴더 파일 자동 저장을 지원합니다).
            </div>
          )}
        </section>

        {/* 섹션 2: 수동 백업 & 스마트 JSON Diff·Merge */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <FileDiff className="h-4 w-4 text-teal-600" />
                2. JSON 백업 &amp; 덮어쓰기 방지 스마트 비교·병합 (Diff &amp; Merge)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                다른 담당자가 보낸 JSON 파일을 올리면 즉시 차이를 분석해 <strong>신규 일정만 안전 병합</strong>하거나{' '}
                <strong>전체 복원</strong>을 고를 수 있습니다.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-indigo-600" />
                현재 보드 JSON 백업
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5 text-teal-300" />
                JSON 파일 비교·불러오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleFileInputSelect(e)}
                className="hidden"
              />
            </div>
          </div>

          {diffReport && incomingBundle && (
            <div className="rounded-xl border-2 border-teal-200 bg-teal-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-900">
                  비교 대상: <span className="text-teal-800">{incomingLabel}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                    신규 일정 +{diffReport.addedBookings.length}건
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                    수정된 일정 ~{diffReport.modifiedBookings.length}건
                  </span>
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800">
                    파일에 없는 기존 일정 -{diffReport.removedBookings.length}건
                  </span>
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-700">
                    동일 {diffReport.unchangedCount}건
                  </span>
                </div>
              </div>

              {(diffReport.addedBookings.length > 0 || diffReport.modifiedBookings.length > 0) ? (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 max-h-60 overflow-y-auto pr-1">
                  {diffReport.addedBookings.length > 0 && (
                    <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-1.5">
                      <div className="text-xs font-bold text-emerald-800">
                        신규 추가 일정 ({selectedAddedIds.size}/{diffReport.addedBookings.length} 선택)
                      </div>
                      {diffReport.addedBookings.map((b) => (
                        <label
                          key={b.id}
                          className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-emerald-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedAddedIds.has(b.id)}
                            onChange={() => toggleId(selectedAddedIds, b.id, setSelectedAddedIds)}
                            className="mt-0.5 rounded border-slate-300 text-emerald-600"
                          />
                          <span className="min-w-0">
                            <strong className="text-slate-900">{b.title}</strong>
                            <span className="block text-[11px] text-slate-500">
                              {roomMap.get(b.roomId)?.name ?? b.roomId} · {DAY_LABELS[b.day]}{' '}
                              {formatTimeRange(b.startMin, b.endMin)} · {b.department} {b.requester}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  {diffReport.modifiedBookings.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-white p-3 space-y-1.5">
                      <div className="text-xs font-bold text-amber-800">
                        변경된 일정 ({selectedModifiedIds.size}/{diffReport.modifiedBookings.length} 선택)
                      </div>
                      {diffReport.modifiedBookings.map((m) => (
                        <label
                          key={m.after.id}
                          className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-amber-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedModifiedIds.has(m.after.id)}
                            onChange={() =>
                              toggleId(selectedModifiedIds, m.after.id, setSelectedModifiedIds)
                            }
                            className="mt-0.5 rounded border-slate-300 text-amber-600"
                          />
                          <span className="min-w-0">
                            <strong className="text-slate-900">{m.after.title}</strong>{' '}
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                              변경: {m.changedFields.join(', ')}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              {roomMap.get(m.after.roomId)?.name ?? m.after.roomId} ·{' '}
                              {DAY_LABELS[m.after.day]} {formatTimeRange(m.after.startMin, m.after.endMin)}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
                  현재 보드와 비교 파일의 일정이 완전히 동일합니다 (추가·변경 0건).
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-teal-200">
                <button
                  type="button"
                  onClick={() => setIncomingBundle(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  비교 닫기
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyMerge('merge_additive')}
                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                >
                  신규 일정만 안전 추가 (+{diffReport.addedBookings.length}건)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyMerge('merge_selected')}
                  className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                >
                  선택 항목 병합 적용 ({selectedAddedIds.size + selectedModifiedIds.size}건)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyMerge('replace')}
                  className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  파일 내용으로 전체 복원
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </ModalDialog>
  );
};
