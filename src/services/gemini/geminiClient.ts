import { GoogleGenAI } from '@google/genai';

const API_KEY_STORAGE_KEY = 'roomsync.gemini.apiKey';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite' as const;
export const GEMINI_API_KEY_URL = 'https://aistudio.google.com/apikey';

export interface GeminiApiKeyTestResult {
  ok: boolean;
  model: string;
  latencyMs?: number;
  replyPreview?: string;
  message: string;
}

export function getStoredApiKey(): string {
  try {
    return window.localStorage.getItem(API_KEY_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function setStoredApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      window.localStorage.removeItem(API_KEY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function createGeminiClient(apiKey?: string): GoogleGenAI {
  const key = (apiKey ?? getStoredApiKey()).trim();
  if (!key) {
    throw new Error('Google AI Studio API 키가 설정되지 않았습니다.');
  }
  return new GoogleGenAI({ apiKey: key });
}

export function classifyGeminiApiError(err: unknown, rawKey?: string): string {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '알 수 없는 오류');
  const trimmedKey = rawKey?.trim();
  const masked = trimmedKey
    ? rawMessage.split(trimmedKey).join('***')
    : rawMessage.replace(/AIza[0-9A-Za-z_-]{10,}/g, 'AIza***');
  const lower = masked.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return 'API 키가 유효하지 않거나 사용 권한이 없습니다. Google AI Studio에서 키를 다시 확인해 주세요.';
  }

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return 'API 호출 한도(Quota)를 초과했습니다. 잠시 후 다시 시도하거나 Google AI Studio 할당량을 확인해 주세요.';
  }

  if (lower.includes('404') || lower.includes('not_found')) {
    return `현재 키로 ${GEMINI_MODEL} 모델에 접근할 수 없습니다. Google AI Studio에서 모델 사용 권한을 확인해 주세요.`;
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network')
  ) {
    return '네트워크 연결에 실패했습니다. 인터넷 연결 또는 학교 방화벽(generativelanguage.googleapis.com) 차단 여부를 확인해 주세요.';
  }

  return `연결 테스트 실패: ${masked.slice(0, 140)}`;
}

export async function testGeminiApiKey(
  apiKey: string,
  clientFactory: (key: string) => Pick<GoogleGenAI, 'interactions'> = createGeminiClient,
): Promise<GeminiApiKeyTestResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return {
      ok: false,
      model: GEMINI_MODEL,
      message: '테스트할 Gemini API 키를 먼저 입력해 주세요.',
    };
  }

  if (trimmed.length < 20) {
    return {
      ok: false,
      model: GEMINI_MODEL,
      message: 'API 키 형식이 너무 짧습니다. Google AI Studio에서 발급한 전체 키(AIza...)를 붙여넣어 주세요.',
    };
  }

  const startedAt = Date.now();
  try {
    const ai = clientFactory(trimmed);
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: '연결 테스트입니다. OK만 한 단어로 답해 주세요.',
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
    });

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const replyPreview = (interaction.output_text ?? 'OK').trim().slice(0, 32) || 'OK';
    return {
      ok: true,
      model: GEMINI_MODEL,
      latencyMs,
      replyPreview,
      message: `정상 연결되었습니다 (${GEMINI_MODEL} · ${latencyMs}ms)`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    return {
      ok: false,
      model: GEMINI_MODEL,
      latencyMs,
      message: classifyGeminiApiError(err, trimmed),
    };
  }
}
