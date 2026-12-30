import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { GEMINI_MODEL } from '../services/gemini/geminiClient';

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

  useEffect(() => {
    if (open) {
      setDraft(apiKey);
      setRevealed(false);
    }
  }, [open, apiKey]);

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
      size="sm"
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

        <div className="space-y-1.5">
          <label
            htmlFor="gemini-api-key-input"
            className="block text-sm font-semibold text-slate-800"
          >
            Gemini API Key
          </label>
          <div className="relative flex items-center">
            <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              id="gemini-api-key-input"
              name="geminiApiKey"
              type={revealed ? 'text' : 'password'}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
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
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            키는 외부 서버로 전송되지 않으며 현재 브라우저의 localStorage에만 보관됩니다.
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
