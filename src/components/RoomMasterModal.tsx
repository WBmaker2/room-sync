import React, { useEffect, useState } from 'react';
import { Building2, Plus, Trash2, Users, Wrench } from 'lucide-react';
import {
  EQUIPMENT_PRESETS,
  RoomCategory,
  RoomSpec,
} from '../types/roomSync';
import { ModalDialog } from './ModalDialog';

interface RoomMasterModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  onSave: (nextRooms: RoomSpec[]) => void;
}

const CATEGORY_LABELS: Record<RoomCategory, string> = {
  special: '특별실 (교과)',
  hall: '대강당 / 시청각실',
  outdoor: '운동장 / 야외',
  multipurpose: '다목적 / 세미나',
};

export const RoomMasterModal: React.FC<RoomMasterModalProps> = ({
  open,
  onClose,
  rooms,
  onSave,
}) => {
  const [draftRooms, setDraftRooms] = useState<RoomSpec[]>(rooms);
  const [selectedId, setSelectedId] = useState<string>(rooms[0]?.id ?? '');
  const [customEquip, setCustomEquip] = useState('');

  useEffect(() => {
    if (open) {
      setDraftRooms(
        rooms.map((r) => ({
          ...r,
          equipment: [...r.equipment],
          usageRules: [...r.usageRules],
        })),
      );
      setSelectedId(rooms[0]?.id ?? '');
      setCustomEquip('');
    }
  }, [open, rooms]);

  const activeRoom = draftRooms.find((r) => r.id === selectedId) ?? draftRooms[0];

  const updateRoom = (patch: Partial<RoomSpec>) => {
    if (!activeRoom) return;
    setDraftRooms((prev) =>
      prev.map((r) => (r.id === activeRoom.id ? { ...r, ...patch } : r)),
    );
  };

  const toggleEquipment = (tag: string) => {
    if (!activeRoom) return;
    const exists = activeRoom.equipment.includes(tag);
    updateRoom({
      equipment: exists
        ? activeRoom.equipment.filter((e) => e !== tag)
        : [...activeRoom.equipment, tag],
    });
  };

  const addCustomEquipment = () => {
    const clean = customEquip.trim();
    if (!clean || !activeRoom) return;
    if (!activeRoom.equipment.includes(clean)) {
      updateRoom({ equipment: [...activeRoom.equipment, clean] });
    }
    setCustomEquip('');
  };

  const addNewRoom = () => {
    const newId = `room-${Date.now()}`;
    const newRoom: RoomSpec = {
      id: newId,
      name: '새 특별실',
      location: '본관 2층',
      category: 'special',
      maxCapacity: 36,
      equipment: ['빔프로젝터', '냉난방'],
      managerName: '담당 교사',
      managerDept: '교무기획부',
      contactExt: '내선 200',
      allowExternalOpen: false,
      turnaroundBufferMin: 5,
      noiseZone: 'main-2f',
      isQuietRoom: false,
      hourlyFeeWon: 0,
      usageRules: ['사용 후 정리정돈 및 전원 차단 확인'],
    };
    setDraftRooms((prev) => [...prev, newRoom]);
    setSelectedId(newId);
  };

  const removeRoom = (id: string) => {
    if (draftRooms.length <= 1) return;
    const next = draftRooms.filter((r) => r.id !== id);
    setDraftRooms(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? '');
    }
  };

  const handleSave = () => {
    onSave(draftRooms);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="특별실·공용공간 마스터 설정"
      subtitle="수용인원, 보유 장비, 전환 버퍼, 소음 구역, 외부 개방 기준 사용료 및 수칙을 관리합니다."
      size="xl"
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
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            공간 마스터 저장 ({draftRooms.length}개)
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[240px_1fr]">
        {/* 좌측 공간 목록 */}
        <div className="flex flex-col gap-2 border-b pb-4 md:border-b-0 md:border-r md:pb-0 md:pr-4 border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              등록 공간 ({draftRooms.length})
            </span>
            <button
              type="button"
              onClick={addNewRoom}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              추가
            </button>
          </div>

          <div className="flex flex-col gap-1.5 max-h-[56vh] overflow-y-auto pr-1">
            {draftRooms.map((room) => {
              const selected = room.id === activeRoom?.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setSelectedId(room.id)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{room.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <span>{room.maxCapacity}명</span>
                      <span>·</span>
                      <span>버퍼 {room.turnaroundBufferMin ?? 0}분</span>
                    </div>
                  </div>
                  {room.allowExternalOpen && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 shrink-0">
                      개방
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 우측 상세 편집 */}
        {activeRoom && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-900">
                <Building2 className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold">{activeRoom.name} 상세 정보</h2>
              </div>
              {draftRooms.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeRoom(activeRoom.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  공간 삭제
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="room-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  공간명 *
                </label>
                <input
                  id="room-name"
                  type="text"
                  value={activeRoom.name}
                  onChange={(e) => updateRoom({ name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="room-location" className="block text-xs font-semibold text-slate-700 mb-1">
                  위치 / 호실
                </label>
                <input
                  id="room-location"
                  type="text"
                  value={activeRoom.location}
                  onChange={(e) => updateRoom({ location: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="room-category" className="block text-xs font-semibold text-slate-700 mb-1">
                  공간 분류
                </label>
                <select
                  id="room-category"
                  value={activeRoom.category}
                  onChange={(e) => updateRoom({ category: e.target.value as RoomCategory })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="room-capacity" className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-slate-500" />
                    최대 수용인원 (명) *
                  </span>
                </label>
                <input
                  id="room-capacity"
                  type="number"
                  min={1}
                  max={2000}
                  value={activeRoom.maxCapacity}
                  onChange={(e) =>
                    updateRoom({ maxCapacity: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="room-dept" className="block text-xs font-semibold text-slate-700 mb-1">
                  관리 부서
                </label>
                <input
                  id="room-dept"
                  type="text"
                  value={activeRoom.managerDept}
                  onChange={(e) => updateRoom({ managerDept: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="room-manager" className="block text-xs font-semibold text-slate-700 mb-1">
                    관리 담당자
                  </label>
                  <input
                    id="room-manager"
                    type="text"
                    value={activeRoom.managerName}
                    onChange={(e) => updateRoom({ managerName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="room-ext" className="block text-xs font-semibold text-slate-700 mb-1">
                    내선/연락처
                  </label>
                  <input
                    id="room-ext"
                    type="text"
                    value={activeRoom.contactExt}
                    onChange={(e) => updateRoom({ contactExt: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* v1.1 확장 운영 속성: 전환 버퍼, 소음 구역, 시간당 외부 사용료 */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-3">
              <div>
                <label htmlFor="room-buffer" className="block text-xs font-semibold text-slate-700 mb-1">
                  전환 세팅 버퍼 (분)
                </label>
                <input
                  id="room-buffer"
                  type="number"
                  min={0}
                  max={60}
                  value={activeRoom.turnaroundBufferMin ?? 0}
                  onChange={(e) =>
                    updateRoom({ turnaroundBufferMin: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="room-noise-zone" className="block text-xs font-semibold text-slate-700 mb-1">
                  인접 소음 구역 코드
                </label>
                <input
                  id="room-noise-zone"
                  type="text"
                  value={activeRoom.noiseZone ?? ''}
                  onChange={(e) => updateRoom({ noiseZone: e.target.value })}
                  placeholder="예: annex-arts"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="room-fee" className="block text-xs font-semibold text-slate-700 mb-1">
                  외부 개방 기준료 (원/시간)
                </label>
                <input
                  id="room-fee"
                  type="number"
                  min={0}
                  step={5000}
                  value={activeRoom.hourlyFeeWon ?? 0}
                  onChange={(e) =>
                    updateRoom({ hourlyFeeWon: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeRoom.allowExternalOpen}
                  onChange={(e) => updateRoom({ allowExternalOpen: e.target.checked })}
                  className="h-4 w-4 accent-amber-600 rounded"
                />
                <span className="text-xs font-semibold text-amber-950">
                  P4 외부 개방 허용 (안전 동선 확보)
                </span>
              </label>

              <label className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(activeRoom.isQuietRoom)}
                  onChange={(e) => updateRoom({ isQuietRoom: e.target.checked })}
                  className="h-4 w-4 accent-indigo-600 rounded"
                />
                <span className="text-xs font-semibold text-indigo-950">
                  정숙 보호 공간 (인접 소음 경고 활성)
                </span>
              </label>
            </div>

            <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3.5">
              <legend className="flex items-center gap-1.5 px-1 text-xs font-bold text-slate-700">
                <Wrench className="h-3.5 w-3.5 text-slate-500" />
                보유 장비 태그
              </legend>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...EQUIPMENT_PRESETS, ...activeRoom.equipment])).map((tag) => {
                  const active = activeRoom.equipment.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleEquipment(tag)}
                      aria-pressed={active}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customEquip}
                  onChange={(e) => setCustomEquip(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      addCustomEquipment();
                    }
                  }}
                  placeholder="기타 장비 직접 입력 (예: 3D프린터)"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addCustomEquipment}
                  className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  장비 추가
                </button>
              </div>
            </fieldset>

            <div>
              <label htmlFor="room-rules" className="block text-xs font-semibold text-slate-700 mb-1">
                문 앞 시간표(.hwpx) 하단 사용 수칙 (줄바꿈으로 구분)
              </label>
              <textarea
                id="room-rules"
                rows={3}
                value={activeRoom.usageRules.join('\n')}
                onChange={(e) =>
                  updateRoom({
                    usageRules: e.target.value
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed"
              />
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
