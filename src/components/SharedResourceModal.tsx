import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Boxes, Plus, Trash2 } from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  SharedResource,
  TimeSlotPreset,
} from '../types/roomSync';
import {
  detectSharedResourceConflicts,
  intervalsOverlap,
} from '../services/scheduler/roomConflictDetector';
import { ModalDialog } from './ModalDialog';

interface SharedResourceModalProps {
  open: boolean;
  onClose: () => void;
  resources: SharedResource[];
  bookings: BookingItem[];
  timeSlots: TimeSlotPreset[];
  onSave: (next: SharedResource[]) => void;
}

export const SharedResourceModal: React.FC<SharedResourceModalProps> = ({
  open,
  onClose,
  resources,
  bookings,
  timeSlots,
  onSave,
}) => {
  const [draft, setDraft] = useState<SharedResource[]>(resources);

  useEffect(() => {
    if (open) {
      setDraft(resources.map((r) => ({ ...r })));
    }
  }, [open, resources]);

  const liveConflicts = useMemo(
    () => detectSharedResourceConflicts(draft, bookings),
    [draft, bookings],
  );

  // 각 기자재별 요일·교시 피크 사용량 계산
  const peakUsageByResource = useMemo(() => {
    const map = new Map<string, { peak: number; peakLabel: string; totalAllocations: number }>();
    for (const res of draft) {
      let peak = 0;
      let peakLabel = '미사용';
      let totalAllocations = 0;
      for (const b of bookings) {
        const a = b.sharedResources?.find((x) => x.resourceId === res.id);
        if (a && a.quantity > 0) totalAllocations++;
      }
      for (const day of DAY_ORDER) {
        for (const slot of timeSlots) {
          let sum = 0;
          for (const b of bookings) {
            if (b.day !== day) continue;
            if (!intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin)) continue;
            const a = b.sharedResources?.find((x) => x.resourceId === res.id);
            if (a) sum += a.quantity;
          }
          if (sum > peak) {
            peak = sum;
            peakLabel = `${DAY_LABELS[day]} ${slot.shortLabel} (${sum}/${res.totalUnits})`;
          }
        }
      }
      map.set(res.id, { peak, peakLabel, totalAllocations });
    }
    return map;
  }, [draft, bookings, timeSlots]);

  const addResource = () => {
    setDraft((prev) => [
      ...prev,
      {
        id: `res-${Date.now()}`,
        name: '새 공유 기자재',
        totalUnits: 1,
        managerDept: '교무기획부',
        notes: '',
      },
    ]);
  };

  const updateRes = (idx: number, patch: Partial<SharedResource>) => {
    setDraft((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRes = (idx: number) => {
    setDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="이동식 공유 기자재 재고(Pool) 관리"
      subtitle="크롬북 충전카트·이동식 앰프·VR키트 등 공간 간 공유 장비의 동시 대여 수량 초과를 실시간 탐지합니다."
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
            공유 기자재 저장 ({draft.length}종)
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {liveConflicts.length > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-rose-800">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              공유 기자재 수량 부족 충돌 {liveConflicts.length}건 감지됨
            </div>
            {liveConflicts.map((c) => (
              <p key={c.id}>• {c.summary}</p>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Boxes className="h-4 w-4 text-indigo-600" />
            보유 이동식 공유 기자재 목록
          </span>
          <button
            type="button"
            onClick={addResource}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Plus className="h-3.5 w-3.5" />
            기자재 추가
          </button>
        </div>

        <div className="space-y-2.5">
          {draft.map((res, idx) => {
            const stat = peakUsageByResource.get(res.id);
            const overloaded = (stat?.peak ?? 0) > res.totalUnits;
            return (
              <div
                key={res.id}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  overloaded ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1.6fr_96px_1fr_auto] items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      기자재명
                    </label>
                    <input
                      type="text"
                      value={res.name}
                      onChange={(e) => updateRes(idx, { name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      보유 수량
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={res.totalUnits}
                      onChange={(e) =>
                        updateRes(idx, { totalUnits: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      관리 부서
                    </label>
                    <input
                      type="text"
                      value={res.managerDept}
                      onChange={(e) => updateRes(idx, { managerDept: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRes(idx)}
                    aria-label={`${res.name} 삭제`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <input
                    type="text"
                    value={res.notes ?? ''}
                    onChange={(e) => updateRes(idx, { notes: e.target.value })}
                    placeholder="보관 위치 또는 반납 수칙 메모"
                    className="flex-1 min-w-[200px] rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                  />
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-bold ${
                      overloaded
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    예약 {stat?.totalAllocations ?? 0}건 · 최대 동시: {stat?.peakLabel ?? '미사용'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalDialog>
  );
};
