import { GoogleGenAI } from '@google/genai';

const API_KEY_STORAGE_KEY = 'roomsync.gemini.apiKey';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite' as const;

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
