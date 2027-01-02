import React, { useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Rocket,
  School,
  Sparkles,
} from 'lucide-react';
import {
  BELL_SCHEDULE_PRESETS,
  RoomSpec,
  SchoolLevel,
  SemesterMeta,
} from '../types/roomSync';
import { SAMPLE_ROOMS } from '../data/sampleSchoolData';
import { ModalDialog } from './ModalDialog';

export interface SchoolOnboardingPreset {
  semesterMeta: SemesterMeta;
  rooms: RoomSpec[];
  startMode: 'empty' | 'sample';
}

interface SchoolOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  currentMeta: SemesterMeta;
  onComplete: (preset: SchoolOnboardingPreset) => void;
}

const EXTRA_ROOM_TEMPLATES: RoomSpec[] = [
  {
    id: 'english-room',
    name: '영어전용실',
    location: '본관 2층 208호',
    category: 'special',
    maxCapacity: 32,
    equipment: ['전자칠판', '빔프로젝터', '음향·마이크'],
    managerName: '영어 담당 교사',
    managerDept: '외국어교육부',
    contactExt: '내선 218',
    allowExternalOpen: false,
    usageRules: ['교구 및 헤드셋 제자리 정리'],
  },
  {
    id: 'home-econ',
    name: '실과·가사실',
    location: '별관 2층 204호',
    category: 'special',
    maxCapacity: 30,
    equipment: ['조리실습대', '환기시설', '빔프로젝터'],
    managerName: '실과 담당 교사',
    managerDept: '생활교육부',
    contactExt: '내선 224',
    allowExternalOpen: false,
    usageRules: ['화기 및 가스·인덕션 차단 확인 필수'],
  },
  {
    id: 'career-room',
    name: '진로활동실',
    location: '본관 4층 405호',
    category: 'special',
    maxCapacity: 36,
    equipment: ['전자칠판', '모둠테이블', '화상회의'],
    managerName: '진로상담교사',
    managerDept: '진로진학부',
    contactExt: '내선 245',
    allowExternalOpen: false,
    usageRules: ['상담 구역 정숙 유지'],
  },
  {
    id: 'fitness-room',
    name: '무용·체력단련실',
    location: '체육관 2층',
    category: 'special',
    maxCapacity: 40,
    equipment: ['체육시설', '음향·마이크', '전면거울'],
    managerName: '체육 담당 교사',
    managerDept: '체육건강부',
    contactExt: '내선 312',
    allowExternalOpen: true,
    hourlyFeeWon: 25000,
    usageRules: ['실내 전용 운동화 착용 필수'],
  },
];

const ROOM_PRESET_CATALOG: RoomSpec[] = [...SAMPLE_ROOMS, ...EXTRA_ROOM_TEMPLATES];

export const SchoolOnboardingModal: React.FC<SchoolOnboardingModalProps> = ({
  open,
  onClose,
  currentMeta,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [schoolName, setSchoolName] = useState(currentMeta.schoolName || '우리학교');
  const [semesterLabel, setSemesterLabel] = useState(currentMeta.semesterLabel || '2026-2학기');
  const [startDate, setStartDate] = useState(currentMeta.semesterStartDate || '2026-08-31');
  const [endDate, setEndDate] = useState(currentMeta.semesterEndDate || '2026-12-24');
  const [schoolLevel, setSchoolLevel] = useState<'elementary' | 'middle' | 'high'>(() =>
    currentMeta.schoolLevel === 'elementary' ||
    currentMeta.schoolLevel === 'middle' ||
    currentMeta.schoolLevel === 'high'
      ? currentMeta.schoolLevel
      : 'middle',
  );
  const [selectedRoomIds, setSelectedRoomIds] = useState<Set<string>>(
    () => new Set(SAMPLE_ROOMS.slice(0, 8).map((r) => r.id)),
  );
  const [startMode, setStartMode] = useState<'empty' | 'sample'>('empty');

  const toggleRoom = (id: string) => {
    setSelectedRoomIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleFinish = () => {
    const pickedRooms = ROOM_PRESET_CATALOG.filter((r) => selectedRoomIds.has(r.id));
    const slots = BELL_SCHEDULE_PRESETS[schoolLevel].slots;

    onComplete({
      semesterMeta: {
        schoolName: schoolName.trim() || '우리학교',
        semesterLabel: semesterLabel.trim() || '2026-2학기',
        semesterStartDate: startDate,
        semesterEndDate: endDate,
        schoolLevel: schoolLevel as SchoolLevel,
        timeSlots: slots.map((s) => ({ ...s })),
      },
      rooms: pickedRooms.length > 0 ? pickedRooms : SAMPLE_ROOMS.slice(0, 5),
      startMode,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="우리 학교 30초 세팅 마법사"
      subtitle="샘플 데이터를 일일이 지울 필요 없이, 우리 학교 이름·시정표·특별실 구성을 3단계로 바로 시작합니다."
      size="lg"
    >
      <div className="space-y-5">
        {/* 단계 표시기 */}
        <div className="grid grid-cols-3 gap-2">
          {([
            [1, '1. 학교·시정표'],
            [2, '2. 특별실 선택'],
            [3, '3. 시작 방식'],
          ] as const).map(([num, label]) => (
            <button
              key={num}
              type="button"
              onClick={() => setStep(num)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                step === num
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : step > num
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {step > num ? '✓ ' : ''}
              {label}
            </button>
          ))}
        </div>

        {/* Step 1 */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="onb-school" className="block text-xs font-bold text-slate-700">
                  학교명
                </label>
                <input
                  id="onb-school"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="예: 새빛초등학교"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="onb-semester" className="block text-xs font-bold text-slate-700">
                  학기명
                </label>
                <input
                  id="onb-semester"
                  value={semesterLabel}
                  onChange={(e) => setSemesterLabel(e.target.value)}
                  placeholder="예: 2026-2학기"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="onb-start" className="block text-xs font-bold text-slate-700">
                  학기 시작일
                </label>
                <input
                  id="onb-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="onb-end" className="block text-xs font-bold text-slate-700">
                  학기 종료일
                </label>
                <input
                  id="onb-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <School className="h-4 w-4 text-indigo-600" />
                학교급별 시정표(종소리) 선택
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(['elementary', 'middle', 'high'] as const).map((lvl) => {
                  const preset = BELL_SCHEDULE_PRESETS[lvl];
                  const active = schoolLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSchoolLevel(lvl)}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        active
                          ? 'border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-200'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-slate-900">{preset.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{preset.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Building2 className="h-4 w-4 text-indigo-600" />
                우리 학교에서 대관 관리할 특별실·공용공간 ({selectedRoomIds.size}개 선택됨)
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedRoomIds(new Set(ROOM_PRESET_CATALOG.map((r) => r.id)))
                }
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                14개 전체 선택
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 max-h-72 overflow-y-auto pr-1">
              {ROOM_PRESET_CATALOG.map((room) => {
                const checked = selectedRoomIds.has(room.id);
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => toggleRoom(room.id)}
                    className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                      checked
                        ? 'border-indigo-500 bg-indigo-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{room.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        최대 {room.maxCapacity}명 · {room.equipment.slice(0, 2).join(', ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 3 */}
        {step === 3 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setStartMode('empty')}
                className={`rounded-2xl border p-4 text-left space-y-1.5 transition-all ${
                  startMode === 'empty'
                    ? 'border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Rocket className="h-4 w-4 text-indigo-600" />
                  깨끗한 빈 시간표로 바로 시작 (실전 추천)
                </div>
                <p className="text-xs text-slate-600">
                  선택한 {selectedRoomIds.size}개 공간과 {BELL_SCHEDULE_PRESETS[schoolLevel].name} 시정표만
                  세팅하고, 예약 0건 상태로 바로 컴시간·나이스 엑셀 업로드나 대관 입력을 시작합니다.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStartMode('sample')}
                className={`rounded-2xl border p-4 text-left space-y-1.5 transition-all ${
                  startMode === 'sample'
                    ? 'border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  선택 공간 맞춤 샘플 일정 포함 체험
                </div>
                <p className="text-xs text-slate-600">
                  선택한 공간들에 해당하는 샘플 일정과 시정표를 함께 불러와 충돌 자동 해소·문 앞 출력 기능을 바로 시험합니다.
                </p>
              </button>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                <strong>{schoolName}</strong> ({semesterLabel}) ·{' '}
                <strong>{BELL_SCHEDULE_PRESETS[schoolLevel].name}</strong> · 특별실{' '}
                <strong>{selectedRoomIds.size}개</strong>로 즉시 적용됩니다 (이전 상태는 Undo로 복구 가능).
              </span>
            </div>
          </div>
        )}

        {/* 하단 네비게이션 */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={() => (step === 1 ? onClose() : setStep((s) => (s - 1) as 1 | 2 | 3))}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {step === 1 ? '취소' : '이전 단계'}
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              다음 단계 →
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <Rocket className="h-3.5 w-3.5" />
              우리 학교 세팅 완료
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
};
