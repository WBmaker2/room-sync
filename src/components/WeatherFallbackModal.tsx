import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CloudRain,
  Copy,
  ShieldCheck,
} from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  PRIORITY_META,
  RoomSpec,
  formatTimeRange,
} from '../types/roomSync';
import { buildWeatherFallbackPlan } from '../services/scheduler/weatherFallbackPlanner';
import { ModalDialog } from './ModalDialog';

interface WeatherFallbackModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  defaultDay: DayOfWeek;
  onApplyBookings: (nextBookings: BookingItem[], label: string) => void;
}

const WEATHER_REASONS = [
  '우천 특보',
  '미세먼지 나쁨 경보',
  '폭염 특보',
  '강풍·한파 주의보',
];

export const WeatherFallbackModal: React.FC<WeatherFallbackModalProps> = ({
  open,
  onClose,
  rooms,
  bookings,
  defaultDay,
  onApplyBookings,
}) => {
  const [targetDay, setTargetDay] = useState<DayOfWeek | 'all'>(defaultDay);
  const [reasonLabel, setReasonLabel] = useState(WEATHER_REASONS[0]);
  const [copied, setCopied] = useState(false);

  const plan = useMemo(
    () => buildWeatherFallbackPlan(rooms, bookings, targetDay, reasonLabel),
    [rooms, bookings, targetDay, reasonLabel],
  );

  const handleCopyBundle = async () => {
    try {
      await navigator.clipboard.writeText(plan.emergencyNoticeBundle);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="우천 · 미세먼지 야외→실내 긴급 전환 시뮬레이터"
      subtitle="운동장 등 야외 일정을 강당·다목적실로 일괄 전환하고 실내 연쇄 충돌까지 자동 조정합니다."
      size="lg"
      footer={
        <>
          <button
            type="button"
            disabled={plan.moves.length === 0}
            onClick={() => void handleCopyBundle()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? '긴급 공지문 복사됨' : '긴급 학사 공지문 복사'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            닫기
          </button>
          <button
            type="button"
            disabled={plan.moves.length === 0}
            onClick={() => {
              onApplyBookings(
                plan.resolvedBookings,
                `${reasonLabel} 실내 전환 (${plan.moves.length}건 조정)`,
              );
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-45"
          >
            <CheckCircle2 className="h-4 w-4" />
            실내 전환안 즉시 적용
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-900">
              <CloudRain className="h-4 w-4 text-sky-600" />
              전환 대상 요일:
            </span>
            <div className="flex flex-wrap gap-1">
              {(['all', ...DAY_ORDER] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTargetDay(d)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    targetDay === d
                      ? 'bg-sky-600 text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-sky-100'
                  }`}
                >
                  {d === 'all' ? '전 주간' : `${DAY_LABELS[d]}요일`}
                </button>
              ))}
            </div>
          </div>

          <select
            aria-label="기상 사유"
            value={reasonLabel}
            onChange={(e) => setReasonLabel(e.target.value)}
            className="rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
          >
            {WEATHER_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        {/* 시뮬레이션 결과 요약 */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              야외(운동장) 대상: <strong>{plan.affectedOutdoorCount}건</strong>
            </span>
            <span>·</span>
            <span>
              전체 공간/시간 조정: <strong>{plan.moves.length}건</strong>
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
              plan.remainingConflicts.length === 0
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            전환 후 잔여 충돌 {plan.remainingConflicts.length}건
          </span>
        </div>

        {plan.moves.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            선택한 요일에 전환할 야외(운동장) 일정이 없습니다.
          </div>
        ) : (
          <div className="space-y-2.5">
            {plan.moves.map((move) => {
              const pMeta = PRIORITY_META[move.priority];
              return (
                <div
                  key={move.bookingId}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${pMeta.badgeClass}`}>
                      {pMeta.code}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{move.bookingTitle}</span>
                    <span className="text-xs text-slate-500">
                      {move.department} · {move.requester}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="line-through text-slate-500">
                      {move.from.roomName} ({DAY_LABELS[move.from.day]}{' '}
                      {formatTimeRange(move.from.startMin, move.from.endMin)})
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-sky-500" />
                    <span className="rounded bg-sky-50 px-2 py-0.5 font-bold text-sky-900">
                      {move.to.roomName} ({DAY_LABELS[move.to.day]}{' '}
                      {formatTimeRange(move.to.startMin, move.to.endMin)})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{move.reason}</p>
                </div>
              );
            })}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="text-[11px] font-bold text-slate-600">
                교내 방송·메신저 긴급 공지문 미리보기
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800">
                {plan.emergencyNoticeBundle}
              </pre>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
