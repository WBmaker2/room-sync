import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Lock,
  MessageSquareText,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  DAY_LABELS,
  PRIORITY_META,
  ResolutionOption,
  ResolutionPipelineResult,
  formatTimeRange,
} from '../types/roomSync';
import { ModalDialog } from './ModalDialog';

interface ConflictResolutionDrawerProps {
  open: boolean;
  onClose: () => void;
  result: ResolutionPipelineResult | null;
  isSolving: boolean;
  hasApiKey: boolean;
  onRerun: (forceOffline: boolean) => void;
  onRefine: (instruction: string) => void;
  onApplyOption: (option: ResolutionOption) => void;
}

const REFINEMENT_EXAMPLES = [
  '배드민턴 동아리는 목요일 말고 금요일로 옮겨줘',
  '방송반은 다목적실로 배정해줘',
  '합창동아리는 수요일로 이동해줘',
];

export const ConflictResolutionDrawer: React.FC<ConflictResolutionDrawerProps> = ({
  open,
  onClose,
  result,
  isSolving,
  hasApiKey,
  onRerun,
  onRefine,
  onApplyOption,
}) => {
  const [selectedTab, setSelectedTab] = useState<'optionRoomFirst' | 'optionTimeFirst'>(
    'optionRoomFirst',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showPython, setShowPython] = useState(false);
  const [refineText, setRefineText] = useState('');

  const activeOption: ResolutionOption | null = result
    ? selectedTab === 'optionRoomFirst'
      ? result.optionRoomFirst
      : result.optionTimeFirst
    : null;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const copyAllNotices = () => {
    if (!activeOption || activeOption.moves.length === 0) return;
    const bundle = activeOption.moves
      .map((m, idx) => `[${idx + 1}] ${m.department} ${m.requester} (${m.bookingTitle})\n${m.noticeText}`)
      .join('\n\n');
    void copyText('__all__', bundle);
  };

  const handleSubmitRefine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refineText.trim() || isSolving) return;
    onRefine(refineText.trim());
    setRefineText('');
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      variant="drawer"
      title="충돌 0건 무충돌 재배정 대안 비교"
      subtitle="P1 정규수업 절대 고정 · 대화형 추가 조건 미세조정 및 로컬 100% 재검증"
      footer={
        activeOption ? (
          <div className="flex w-full items-center justify-between gap-3">
            <button
              type="button"
              disabled={activeOption.moves.length === 0}
              onClick={copyAllNotices}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
            >
              {copiedId === '__all__' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedId === '__all__' ? '전체 안내문 복사됨' : '부서 협의 문구 일괄 복사'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyOption(activeOption);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 shadow-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                {selectedTab === 'optionRoomFirst' ? '대안 A 바로 적용' : '대안 B 바로 적용'}
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      {isSolving ? (
        <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <RefreshCw className="h-6 w-6 animate-spin" />
          </div>
          <p className="text-sm font-bold text-slate-900">
            4계층 우선순위 무충돌 재배정 알고리즘 계산 중...
          </p>
          <p className="text-xs text-slate-500 max-w-sm">
            {hasApiKey
              ? 'Gemini 3.5 Flash-Lite Python Code Execution 실행 후 로컬 결정론적 검증기로 충돌 0건·P1 불변성을 확인합니다.'
              : '오프라인 결정론적 솔버로 대체 특별실 우선(A) · 시간 이동 우선(B) 최적 해를 탐색 중입니다.'}
          </p>
        </div>
      ) : !result || !activeOption ? (
        <div className="py-16 text-center text-sm text-slate-500">
          아직 생성된 조정안이 없습니다.
        </div>
      ) : (
        <div className="space-y-5">
          {/* 엔진 출처 및 재실행 배너 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              {result.source === 'local_solver' ? (
                <Cpu className="h-4 w-4 text-teal-600 shrink-0" />
              ) : (
                <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
              )}
              <span>{result.note}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {result.pythonCode && (
                <button
                  type="button"
                  onClick={() => setShowPython((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Python 로그
                </button>
              )}
              <button
                type="button"
                onClick={() => onRerun(!hasApiKey)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RefreshCw className="h-3 w-3" />
                재계산
              </button>
            </div>
          </div>

          {showPython && result.pythonCode && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs text-slate-100 overflow-x-auto space-y-2">
              <div className="font-mono text-[11px] text-indigo-300 font-semibold">
                Gemini Code Execution Python Trace
              </div>
              <pre className="font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                {result.pythonCode}
              </pre>
              {result.pythonOutput && (
                <div className="border-t border-slate-800 pt-2 text-emerald-300 font-mono text-[11px]">
                  stdout: {result.pythonOutput}
                </div>
              )}
            </div>
          )}

          {/* v1.1 대화형 추가 조건 미세조정 입력바 (Multi-turn / 오프라인 제약 파서) */}
          <form
            onSubmit={handleSubmitRefine}
            className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="refine-instruction-input"
                className="flex items-center gap-1.5 text-xs font-bold text-indigo-950"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-indigo-600" />
                대화형 추가 조건 미세조정 (Multi-turn)
              </label>
              <span className="text-[11px] text-indigo-700">
                {hasApiKey && result.interactionId ? 'Gemini 세션 이어서 조정' : '오프라인 제약 파서 즉시 반영'}
              </span>
            </div>

            <div className="flex gap-2">
              <input
                id="refine-instruction-input"
                type="text"
                value={refineText}
                onChange={(e) => setRefineText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                    e.preventDefault();
                  }
                }}
                placeholder="예: 배드민턴 동아리는 목요일 말고 금요일로 옮겨줘"
                className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!refineText.trim() || isSolving}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-45 shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                조건 반영
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REFINEMENT_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setRefineText(ex)}
                  className="rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 text-[11px] text-indigo-800 hover:bg-indigo-100"
                >
                  + {ex}
                </button>
              ))}
            </div>

            {result.refinementHistory && result.refinementHistory.length > 0 && (
              <div className="pt-1 text-[11px] text-indigo-900">
                반영된 추가 조건: {result.refinementHistory.map((h, i) => `${i + 1}) ${h}`).join(' · ')}
              </div>
            )}
          </form>

          {/* 대안 A vs 대안 B 비교 카드 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                { key: 'optionRoomFirst', opt: result.optionRoomFirst },
                { key: 'optionTimeFirst', opt: result.optionTimeFirst },
              ] as const
            ).map(({ key, opt }) => {
              const selected = selectedTab === key;
              const zeroConflicts = opt.remainingConflicts.length === 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedTab(key)}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{opt.label}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        zeroConflicts
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      충돌 {opt.remainingConflicts.length}건
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {opt.description}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                      조정 {opt.stats.movedCount}건
                    </span>
                    <span className="rounded-md bg-indigo-100/70 px-2 py-0.5 text-indigo-800">
                      공간 이동 {opt.stats.roomChanges}건
                    </span>
                    <span className="rounded-md bg-teal-100/70 px-2 py-0.5 text-teal-800">
                      시간 이동 {opt.stats.timeChanges}건
                    </span>
                    {opt.p1Intact && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-800 px-2 py-0.5 text-white">
                        <Lock className="h-2.5 w-2.5" />
                        P1 100% 고정
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 선택된 대안의 변경 목록 및 부서 안내 문구 */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              조정 내역 및 부서 메신저 협의 문구 ({activeOption.moves.length}건)
            </h2>

            {activeOption.moves.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                조정이 필요한 일정이 없습니다.
              </div>
            ) : (
              <div className="space-y-3">
                {activeOption.moves.map((move) => {
                  const pMeta = PRIORITY_META[move.priority];
                  const isCopied = copiedId === move.bookingId;
                  return (
                    <div
                      key={move.bookingId}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${pMeta.badgeClass}`}>
                            {pMeta.code}
                          </span>
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {move.bookingTitle}
                          </span>
                          <span className="text-xs text-slate-500">
                            {move.department} · {move.requester}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                        <span className="line-through text-rose-700 font-medium">
                          {move.from.roomName} · {DAY_LABELS[move.from.day]}{' '}
                          {formatTimeRange(move.from.startMin, move.from.endMin)}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="font-bold text-emerald-800 bg-emerald-100/70 rounded px-2 py-0.5">
                          {move.to.roomName} · {DAY_LABELS[move.to.day]}{' '}
                          {formatTimeRange(move.to.startMin, move.to.endMin)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600">{move.reason}</p>

                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-500">
                            담당 부서 메신저 전달용 협의 문구
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText(move.bookingId, move.noticeText)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {isCopied ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {isCopied ? '복사 완료' : '문구 복사'}
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                          {move.noticeText}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
};
