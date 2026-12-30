import React, { useEffect, useState } from 'react';
import { Clock, Plus, Trash2 } from 'lucide-react';
import {
  BELL_SCHEDULE_PRESETS,
  SchoolLevel,
  TimeSlotPreset,
  minutesToTime,
  timeToMinutes,
} from '../types/roomSync';
import { ModalDialog } from './ModalDialog';

interface BellScheduleModalProps {
  open: boolean;
  onClose: () => void;
  currentLevel: SchoolLevel;
  currentSlots: TimeSlotPreset[];
  onApply: (level: SchoolLevel, slots: TimeSlotPreset[], remapExisting: boolean) => void;
}

export const BellScheduleModal: React.FC<BellScheduleModalProps> = ({
  open,
  onClose,
  currentLevel,
  currentSlots,
  onApply,
}) => {
  const [selectedLevel, setSelectedLevel] = useState<SchoolLevel>(currentLevel);
  const [draftSlots, setDraftSlots] = useState<TimeSlotPreset[]>(currentSlots);
  const [remapExisting, setRemapExisting] = useState(true);

  useEffect(() => {
    if (open) {
      setSelectedLevel(currentLevel);
      setDraftSlots(currentSlots.map((s) => ({ ...s })));
      setRemapExisting(true);
    }
  }, [open, currentLevel, currentSlots]);

  const handlePickPreset = (level: Exclude<SchoolLevel, 'custom'>) => {
    setSelectedLevel(level);
    setDraftSlots(BELL_SCHEDULE_PRESETS[level].slots.map((s) => ({ ...s })));
  };

  const updateSlot = (idx: number, patch: Partial<TimeSlotPreset>) => {
    setSelectedLevel('custom');
    setDraftSlots((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        const next = { ...s, ...patch };
        return {
          ...next,
          label: `${next.shortLabel} (${minutesToTime(next.startMin)}~${minutesToTime(next.endMin)})`,
        };
      }),
    );
  };

  const addSlot = () => {
    setSelectedLevel('custom');
    const last = draftSlots[draftSlots.length - 1];
    const startMin = last ? Math.min(1260, last.endMin + 10) : 540;
    const endMin = Math.min(1320, startMin + 50);
    setDraftSlots((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        shortLabel: `추가${prev.length + 1}`,
        label: `추가${prev.length + 1} (${minutesToTime(startMin)}~${minutesToTime(endMin)})`,
        startMin,
        endMin,
        group: startMin >= 1100 ? 'evening' : 'afterschool',
      },
    ]);
  };

  const removeSlot = (idx: number) => {
    if (draftSlots.length <= 1) return;
    setSelectedLevel('custom');
    setDraftSlots((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = () => {
    const valid = draftSlots.filter((s) => s.endMin > s.startMin);
    if (valid.length === 0) return;
    onApply(selectedLevel, valid, remapExisting);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="학교급별 시정표(종소리) 설정"
      subtitle="초(40분)·중(45분)·고(50분)·단축(35분) 프리셋을 원클릭 선택하거나 교시별 시각을 자유롭게 편집하세요."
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
            onClick={handleSave}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            시정표 적용 ({draftSlots.length}개 교시)
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* 학교급 원클릭 프리셋 */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(['elementary', 'middle', 'high', 'shortened'] as const).map((lvl) => {
            const preset = BELL_SCHEDULE_PRESETS[lvl];
            const active = selectedLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => handlePickPreset(lvl)}
                className={`rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900">{preset.name}</div>
                <div className="mt-1 text-[11px] text-slate-500 leading-snug">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2.5 text-xs font-semibold text-indigo-950 cursor-pointer">
          <input
            type="checkbox"
            checked={remapExisting}
            onChange={(e) => setRemapExisting(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
          기존 등록된 대관 일정도 새 교시 시작·종료 시각에 맞춰 자동으로 일괄 변환 (권장)
        </label>

        {/* 세부 교시 편집 테이블 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-indigo-600" />
              세부 교시·시간대 편집
            </span>
            <button
              type="button"
              onClick={addSlot}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <Plus className="h-3.5 w-3.5" />
              시간대 행 추가
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left">교시명</th>
                  <th className="px-3 py-2 text-center">구분</th>
                  <th className="px-3 py-2 text-center">시작 시각</th>
                  <th className="px-3 py-2 text-center">종료 시각</th>
                  <th className="px-2 py-2 text-center w-12">삭제</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {draftSlots.map((slot, idx) => (
                  <tr key={slot.id}>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={slot.shortLabel}
                        onChange={(e) => updateSlot(idx, { shortLabel: e.target.value })}
                        className="w-28 rounded border border-slate-300 px-2 py-1 text-xs font-semibold"
                      />
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <select
                        value={slot.group}
                        onChange={(e) =>
                          updateSlot(idx, { group: e.target.value as TimeSlotPreset['group'] })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        <option value="regular">정규교시</option>
                        <option value="afterschool">방과후/늘봄</option>
                        <option value="evening">야간개방</option>
                      </select>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        type="time"
                        value={minutesToTime(slot.startMin)}
                        onChange={(e) => updateSlot(idx, { startMin: timeToMinutes(e.target.value) })}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        type="time"
                        value={minutesToTime(slot.endMin)}
                        onChange={(e) => updateSlot(idx, { endMin: timeToMinutes(e.target.value) })}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        disabled={draftSlots.length <= 1}
                        onClick={() => removeSlot(idx)}
                        aria-label={`${slot.shortLabel} 삭제`}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
