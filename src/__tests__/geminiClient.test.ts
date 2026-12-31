import { describe, expect, it, vi } from 'vitest';
import {
  classifyGeminiApiError,
  GEMINI_API_KEY_URL,
  GEMINI_MODEL,
  testGeminiApiKey,
} from '../services/gemini/geminiClient';

describe('geminiClient — API 키 연결 테스트 및 오류 분류', () => {
  it('Google AI Studio API 키 발급 공식 링크를 제공한다', () => {
    expect(GEMINI_API_KEY_URL).toBe('https://aistudio.google.com/apikey');
  });

  it('빈 키나 너무 짧은 키는 네트워크 호출 없이 즉시 검증 오류를 반환한다', async () => {
    const factory = vi.fn();

    const emptyRes = await testGeminiApiKey('   ', factory);
    expect(emptyRes.ok).toBe(false);
    expect(emptyRes.message).toContain('먼저 입력');

    const shortRes = await testGeminiApiKey('AIza-short', factory);
    expect(shortRes.ok).toBe(false);
    expect(shortRes.message).toContain('형식이 너무 짧습니다');
    expect(factory).not.toHaveBeenCalled();
  });

  it('정상 응답 시 ok=true, 모델명, 응답시간, replyPreview를 반환한다', async () => {
    const create = vi.fn().mockResolvedValue({ output_text: 'OK' });
    const res = await testGeminiApiKey('AIzaSyFakeValidTestKey1234567890', () => ({
      interactions: { create } as never,
    }));

    expect(res.ok).toBe(true);
    expect(res.model).toBe(GEMINI_MODEL);
    expect(res.replyPreview).toBe('OK');
    expect(res.latencyMs).toBeGreaterThanOrEqual(1);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: GEMINI_MODEL,
        store: false,
      }),
    );
  });

  it('401/403 인증 오류와 429 할당량 오류를 사용자 친화 메시지로 분류하고 키를 노출하지 않는다', async () => {
    const rawKey = 'AIzaSySecretKeyShouldNeverLeak12345';
    const authRes = await testGeminiApiKey(rawKey, () => ({
      interactions: {
        create: vi.fn().mockRejectedValue(new Error(`403 API_KEY_INVALID for ${rawKey}`)),
      } as never,
    }));

    expect(authRes.ok).toBe(false);
    expect(authRes.message).toContain('유효하지 않거나');
    expect(authRes.message).not.toContain(rawKey);

    const quotaMsg = classifyGeminiApiError(new Error('429 RESOURCE_EXHAUSTED quota exceeded'));
    expect(quotaMsg).toContain('호출 한도');

    const netMsg = classifyGeminiApiError(new Error('TypeError: Failed to fetch'));
    expect(netMsg).toContain('네트워크 연결');
  });
});
