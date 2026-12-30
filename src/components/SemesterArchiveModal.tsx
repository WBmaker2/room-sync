import React, { useState } from 'react';
import { Archive, BookmarkPlus, CopyPlus, History, RotateCcw, Trash2 } from 'lucide-react';
import {
  NamedSnapshot,
  SemesterWorkspaceRecord,
} from '../types/roomSync';
import { ModalDialog } from './ModalDialog';

interface SemesterArchiveModalProps {
  open: boolean;
  onClose: () => void;
  semesters: SemesterWorkspaceRecord[];
  activeSemesterId: string;
  currentBookingCount: number;
  snapshots: NamedSnapshot[];
  onSwitchSemester: (semesterId: string) => void;
  onCreateSemester: (params: {
    semesterLabel: string;
    startDate: string;
    endDate: string;
    copyMode: 'p1_only' | 'all' | 'empty';
  }) => void;
  onDeleteSemester: (semesterId: string) => void;
  onSaveSnapshot: (label: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
}

export const SemesterArchiveModal: React.FC<SemesterArchiveModalProps> = ({
  open,
  onClose,
  semesters,
  activeSemesterId,
  currentBookingCount,
  snapshots,
  onSwitchSemester,
  onCreateSemester,
  onDeleteSemester,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
}) => {
  const [newLabel, setNewLabel] = useState('2027-1학기');
  const [startDate, setStartDate] = useState('2027-03-02');
  const [endDate, setEndDate] = useState('2027-07-16');
  const [copyMode, setCopyMode] = useState<'p1_only' | 'all' | 'empty'>('p1_only');
  const [snapLabel, setSnapLabel] = useState('');

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="다학기 아카이브 · 학기 복제 & 버전 스냅샷 관리"
      subtitle="학기별 공간·시간표를 독립 보관하고, 지난 학기 P1 정규수업만 복제해 새 학기를 1클릭으로 시작할 수 있습니다."
      size="xl"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 좌측: 다학기 목록 + 새 학기 생성 */}
        <div className="space-y-4">
          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Archive className="h-3.5 w-3.5 text-indigo-600" />
              보관된 학기 작업공간 ({semesters.length}개)
            </h2>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {semesters.map((sem) => {
                const isActive = sem.id === activeSemesterId;
                return (
                  <div
                    key={sem.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                      isActive
                        ? 'border-indigo-500 bg-indigo-50/60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">{sem.name}</span>
                        {isActive && (
                          <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            현재 작업 중
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        공간 {sem.rooms.length}개 · 일정 {sem.bookings.length}건 ·{' '}
                        {sem.semesterMeta.semesterStartDate} ~ {sem.semesterMeta.semesterEndDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isActive && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onSwitchSemester(sem.id);
                              onClose();
                            }}
                            className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            전환
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSemester(sem.id)}
                            aria-label={`${sem.name} 삭제`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <CopyPlus className="h-4 w-4 text-indigo-600" />
              새 학기 시작 (현재 공간 마스터 자동 승계)
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">학기명</label>
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">시작일</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">종료일</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  ['p1_only', 'P1 정규수업만 복제 (추천)'],
                  ['all', '전체 일정 그대로 복제'],
                  ['empty', '빈 시간표로 시작'],
                ] as const
              ).map(([mode, label]) => (
                <label
                  key={mode}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    copyMode === mode
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="copyMode"
                    checked={copyMode === mode}
                    onChange={() => setCopyMode(mode)}
                    className="accent-indigo-600"
                  />
                  {label}
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                onCreateSemester({
                  semesterLabel: newLabel,
                  startDate,
                  endDate,
                  copyMode,
                });
                onClose();
              }}
              className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              새 학기 생성 및 전환
            </button>
          </div>
        </div>

        {/* 우측: 명명된 버전 스냅샷 & Diff */}
        <div className="space-y-4">
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-2.5">
            <h2 className="text-xs font-bold text-teal-950 flex items-center gap-1.5">
              <BookmarkPlus className="h-4 w-4 text-teal-600" />
              현재 시간표 버전 스냅샷 저장 (현재 {currentBookingCount}건)
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={snapLabel}
                onChange={(e) => setSnapLabel(e.target.value)}
                placeholder="예: 9월 확정본, 방과후 배정 전 백업"
                className="flex-1 rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveSnapshot(snapLabel);
                  setSnapLabel('');
                }}
                className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-700 shrink-0"
              >
                스냅샷 저장
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-slate-500" />
              저장된 스냅샷 목록 ({snapshots.length})
            </h2>

            {snapshots.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
                아직 저장된 스냅샷이 없습니다. 큰 조정 전에 스냅샷을 남겨두면 언제든 복원할 수 있습니다.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {snapshots.map((snap) => {
                  const delta = currentBookingCount - snap.bookingCount;
                  return (
                    <div
                      key={snap.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{snap.label}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {new Date(snap.createdAt).toLocaleString('ko-KR')} · {snap.bookingCount}건
                          <span className="ml-1.5 font-semibold text-indigo-600">
                            (현재 대비 {delta === 0 ? '동일' : delta > 0 ? `+${delta}건` : `${delta}건`})
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreSnapshot(snap.id);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3 w-3" />
                          복원
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSnapshot(snap.id)}
                          aria-label={`${snap.label} 삭제`}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
