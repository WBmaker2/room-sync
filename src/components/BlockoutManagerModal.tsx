import React, { useEffect, useState } from 'react';
import { CalendarOff, Plus, Trash2, Wrench } from 'lucide-react';
import {
  AcademicBlockout,
  BlockoutType,
  PriorityLevel,
  RoomSpec,
} from '../types/roomSync';
import { ModalDialog } from './ModalDialog';

interface BlockoutManagerModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  blockouts: AcademicBlockout[];
  onSave: (next: AcademicBlockout[]) => void;
  onRelocateMaintenance: (blockedRoomIds: string[]) => void;
  onJumpToWeek: (mondayDate: string) => void;
}

const TYPE_META: Record<BlockoutType, { label: string; badge: string }> = {
  exam: { label: '시험 기간 (자동 보류)', badge: 'bg-indigo-100 text-indigo-800' },
  holiday: { label: '공휴일·재량휴업 (자동 보류)', badge: 'bg-teal-100 text-teal-800' },
  maintenance: { label: '시설 공사·점검 (충돌·대체)', badge: 'bg-rose-100 text-rose-800' },
};

function toMonday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 9) - 1, d || 1);
  const dow = dt.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setDate(dt.getDate() + diff);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export const BlockoutManagerModal: React.FC<BlockoutManagerModalProps> = ({
  open,
  onClose,
  rooms,
  blockouts,
  onSave,
  onRelocateMaintenance,
  onJumpToWeek,
}) => {
  const [draft, setDraft] = useState<AcademicBlockout[]>(blockouts);

  useEffect(() => {
    if (open) {
      setDraft(
        blockouts.map((b) => ({
          ...b,
          roomIds: b.roomIds === 'all' ? 'all' : [...b.roomIds],
          blockedPriorities: [...b.blockedPriorities],
        })),
      );
    }
  }, [open, blockouts]);

  const addBlockout = () => {
    setDraft((prev) => [
      ...prev,
      {
        id: `blk-${Date.now()}`,
        title: '새 학사 통제 / 공사 일정',
        type: 'exam',
        startDate: '2026-10-12',
        endDate: '2026-10-15',
        roomIds: 'all',
        blockedPriorities: [3, 4],
        notes: '',
      },
    ]);
  };

  const updateItem = (idx: number, patch: Partial<AcademicBlockout>) => {
    setDraft((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const togglePriority = (idx: number, lvl: PriorityLevel) => {
    const cur = draft[idx].blockedPriorities;
    const next = cur.includes(lvl) ? cur.filter((p) => p !== lvl) : [...cur, lvl].sort();
    updateItem(idx, { blockedPriorities: next as PriorityLevel[] });
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="학사 블랙아웃(시험·공휴일) & 시설 공사 통제 관리"
      subtitle="특정 주차 조회 시 시험·공휴일은 대상 일정을 자동 보류하고, 공사 공간은 대체 공간 재배정을 안내합니다."
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            통제 일정 저장 ({draft.length}건)
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <CalendarOff className="h-4 w-4 text-rose-600" />
            등록된 블랙아웃 / 시설 공사 일정
          </span>
          <button
            type="button"
            onClick={addBlockout}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Plus className="h-3.5 w-3.5" />
            통제 기간 추가
          </button>
        </div>

        <div className="space-y-3">
          {draft.map((blk, idx) => (
            <div
              key={blk.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${TYPE_META[blk.type].badge}`}>
                    {TYPE_META[blk.type].label}
                  </span>
                  <input
                    type="text"
                    value={blk.title}
                    onChange={(e) => updateItem(idx, { title: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-900"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSave(draft);
                      onJumpToWeek(toMonday(blk.startDate));
                      onClose();
                    }}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
                  >
                    해당 주차 보기
                  </button>
                  {blk.type === 'maintenance' && blk.roomIds !== 'all' && blk.roomIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onSave(draft);
                        onRelocateMaintenance(blk.roomIds as string[]);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                    >
                      <Wrench className="h-3 w-3" />
                      공사 공간 대체 재배정
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`${blk.title} 삭제`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    통제 유형
                  </label>
                  <select
                    value={blk.type}
                    onChange={(e) => updateItem(idx, { type: e.target.value as BlockoutType })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="exam">시험 기간 (보류)</option>
                    <option value="holiday">공휴일·휴업 (보류)</option>
                    <option value="maintenance">시설 공사·점검 (충돌)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    시작일
                  </label>
                  <input
                    type="date"
                    value={blk.startDate}
                    onChange={(e) => updateItem(idx, { startDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    종료일
                  </label>
                  <input
                    type="date"
                    value={blk.endDate}
                    onChange={(e) => updateItem(idx, { endDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    적용 대상 공간
                  </label>
                  <select
                    value={blk.roomIds === 'all' ? '__all__' : blk.roomIds[0] ?? '__all__'}
                    onChange={(e) =>
                      updateItem(idx, {
                        roomIds: e.target.value === '__all__' ? 'all' : [e.target.value],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="__all__">학교 전체 공간</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[11px] font-semibold text-slate-600">통제 우선순위:</span>
                {([1, 2, 3, 4] as PriorityLevel[]).map((lvl) => {
                  const checked = blk.blockedPriorities.includes(lvl);
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => togglePriority(idx, lvl)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        checked
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      P{lvl}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ModalDialog>
  );
};
