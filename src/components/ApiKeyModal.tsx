import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  GEMINI_API_KEY_URL,
  GEMINI_MODEL,
  GeminiApiKeyTestResult,
  testGeminiApiKey,
} from '../services/gemini/geminiClient';

interface ApiKeyModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  onSave: (key: string) => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  open,
  onClose,
  apiKey,
  onSave,
}) => {
  const [draft, setDraft] = useState(apiKey);
  const [revealed, setRevealed] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<GeminiApiKeyTestResult | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(apiKey);
      setRevealed(false);
      setTesting(false);
      setTestResult(null);
    }
  }, [open, apiKey]);

  const handleDraftChange = (nextValue: string) => {
    setDraft(nextValue);
    if (testResult) {
      setTestResult(null);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testGeminiApiKey(draft);
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Google AI Studio API 키 설정 (BYOK)"
      subtitle={`사용 모델: ${GEMINI_MODEL} (Code Execution + Structured Outputs)`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-sm text-indigo-950 space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-indigo-900">
            <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>API 키가 없어도 모든 핵심 기능이 동작합니다</span>
          </div>
          <p className="text-xs leading-relaxed text-indigo-800">
            API 키를 등록하면 <strong>{GEMINI_MODEL}</strong>의 Python{' '}
            <code className="rounded bg-indigo-100 px-1 py-0.5 font-mono">code_execution</code>과 자연어
            신청 파싱이 활성화됩니다. 키를 입력하지 않아도 <strong>로컬 결정론적 충돌 감지기</strong>와{' '}
            <strong>오프라인 대체공간 폴백 솔버</strong>가 충돌 0건 대안 A/B를 즉시 계산합니다.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-800">
              Gemini API 키가 아직 없으신가요?
            </div>
            <p className="text-xs text-slate-600">
              Google AI Studio에서 Google 계정 로그인 후 <strong>Create API key</strong>로 무료 발급받을 수 있습니다.
            </p>
          </div>
          <a
            href={GEMINI_API_KEY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300 transition-colors shrink-0"
          >
            <span>API 키 발급받기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="gemini-api-key-input"
              className="block text-sm font-semibold text-slate-800"
            >
              Gemini API Key
            </label>
            <span className="text-[11px] text-slate-500">
              입력 후 <strong>연결 테스트</strong>로 정상 작동 여부를 바로 확인할 수 있습니다
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex flex-1 items-center">
              <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
              <input
                id="gemini-api-key-input"
                name="geminiApiKey"
                type={revealed ? 'text' : 'password'}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                placeholder="AIzaSy..."
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setRevealed((v) => !v)}
                aria-pressed={revealed}
                aria-label={revealed ? 'API 키 숨기기' : 'API 키 표시'}
                className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={!draft.trim() || testing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:border-indigo-300 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 transition-colors shrink-0"
            >
              {testing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>테스트 중...</span>
                </>
              ) : (
                <>
                  <PlugZap className="h-4 w-4 text-indigo-600" />
                  <span>연결 테스트</span>
                </>
              )}
            </button>
          </div>

          {testResult && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold">{testResult.message}</div>
                {testResult.ok && (
                  <div className="text-emerald-700">
                    모델 응답 확인: <code className="rounded bg-emerald-100 px-1 py-0.5 font-mono">{testResult.replyPreview}</code> · 아래 <strong>저장</strong> 버튼을 누르면 바로 적용됩니다.
                  </div>
                )}
              </div>
            </div>
          )}

          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            키는 별도 백엔드 없이 브라우저에서 Google Gemini API로만 직접 통신하며, 현재 브라우저의 localStorage에만 보관됩니다.
          </p>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200">
          {apiKey ? (
            <button
              type="button"
              onClick={() => {
                onSave('');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              저장된 키 삭제
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              저장
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
};
