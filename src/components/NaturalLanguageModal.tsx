import React, { useState } from 'react';
import { CheckSquare, Loader2, MessageSquareText, Sparkles, Wand2 } from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  PRIORITY_META,
  RoomSpec,
  formatTimeRange,
} from '../types/roomSync';
import { ParsedBookingDraft } from '../schemas/roomSchemas';
import { parseNaturalBookingsWithGemini } from '../services/gemini/roomSyncPipeline';
import { ModalDialog } from './ModalDialog';

interface NaturalLanguageModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  apiKey: string;
  onAppendBookings: (items: BookingItem[], label?: string) => void;
}

const EXAMPLE_MESSENGER_TEXT = `1) 수요일 6교시 시청각실 2학년 AI윤리 특강 80명 빔프로젝터 마이크 필요합니다 (진로진학부)
2) 목요일 방과후1 AI정보실 드론코딩 동아리 24명 PC실습 빔프로젝터 신청합니다
3) 금요일 야간 18:30~20:30 강당 한빛동 주민 배구동호회 36명 체육시설 외부개방 요청`;

export const NaturalLanguageModal: React.FC<NaturalLanguageModalProps> = ({
  open,
  onClose,
  rooms,
  apiKey,
  onAppendBookings,
}) => {
  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [drafts, setDrafts] = useState<ParsedBookingDraft[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [warnings, setWarnings] = useState<string[]>([]);
  const [parseSource, setParseSource] = useState<'gemini' | 'local' | null>(null);

  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const handleParse = async () => {
    if (!rawText.trim()) return;
    setIsParsing(true);
    try {
      const res = await parseNaturalBookingsWithGemini(rawText, rooms, apiKey);
      setDrafts(res.bookings);
      setSelectedIndices(new Set(res.bookings.map((_, idx) => idx)));
      setWarnings(res.warnings);
      setParseSource(res.source);
    } finally {
      setIsParsing(false);
    }
  };

  const toggleSelect = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleConfirmAdd = () => {
    const chosen: BookingItem[] = drafts
      .filter((_, idx) => selectedIndices.has(idx))
      .map((d, idx) => ({
        id: `nl-${Date.now()}-${idx}`,
        roomId: d.roomId,
        day: d.day,
        startMin: d.startMin,
        endMin: d.endMin,
        title: d.title,
        department: d.department,
        requester: d.requester,
        priority: d.priority,
        locked: d.priority === 1,
        attendees: d.attendees,
        requiredEquipment: d.requiredEquipment,
        notes: d.notes,
      }));
    if (chosen.length === 0) return;
    onAppendBookings(chosen, '자연어 파싱 대관');
    setDrafts([]);
    setRawText('');
    setWarnings([]);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Stage 1 · 자연어 대관 신청 일괄 파싱"
      subtitle="교내 메신저·공지사항에 올라온 대관 요청 텍스트를 붙여넣으면 구조화된 일정으로 변환합니다."
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            닫기
          </button>
          <button
            type="button"
            disabled={selectedIndices.size === 0}
            onClick={handleConfirmAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-45"
          >
            <CheckSquare className="h-4 w-4" />
            선택한 {selectedIndices.size}건 시간표에 반영
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <label htmlFor="nl-input" className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <MessageSquareText className="h-4 w-4 text-indigo-600" />
            메신저 / 공문 대관 요청 원문
          </label>
          <button
            type="button"
            onClick={() => setRawText(EXAMPLE_MESSENGER_TEXT)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline underline-offset-2"
          >
            예시 메신저 문구 채우기
          </button>
        </div>

        <textarea
          id="nl-input"
          rows={5}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="예: 수요일 6교시 시청각실 3학년 진로특강 70명 빔프로젝터 마이크 필요합니다"
          className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm leading-relaxed focus:border-indigo-500"
        />

        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-500">
            {apiKey
              ? '⚡ Gemini 3.5 Flash-Lite (thinking: minimal · JSON Schema)로 파싱합니다.'
              : '⚙️ API 키 미설정 — 오프라인 한국어 규칙 파서로 즉시 추출합니다.'}
          </span>
          <button
            type="button"
            onClick={handleParse}
            disabled={isParsing || !rawText.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-45"
          >
            {isParsing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : apiKey ? (
              <Sparkles className="h-4 w-4 text-indigo-300" />
            ) : (
              <Wand2 className="h-4 w-4 text-teal-300" />
            )}
            {isParsing ? '추출 중...' : '일정 자동 추출'}
          </button>
        </div>

        {warnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 space-y-1">
            {warnings.map((w, i) => (
              <p key={i}>• {w}</p>
            ))}
          </div>
        )}

        {drafts.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                추출 결과 ({drafts.length}건 · {parseSource === 'gemini' ? 'Gemini AI' : '로컬 규칙 파서'})
              </h2>
            </div>

            <div className="space-y-2">
              {drafts.map((d, idx) => {
                const checked = selectedIndices.has(idx);
                const room = roomMap.get(d.roomId);
                const pMeta = PRIORITY_META[d.priority];
                return (
                  <label
                    key={idx}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                      checked
                        ? 'border-indigo-300 bg-indigo-50/40'
                        : 'border-slate-200 bg-white opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(idx)}
                      className="mt-1 h-4 w-4 accent-indigo-600"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${pMeta.badgeClass}`}>
                          {pMeta.code}
                        </span>
                        <span className="text-sm font-bold text-slate-900">{d.title}</span>
                        <span className="text-xs font-medium text-indigo-700">
                          {room?.name ?? d.roomId} · {DAY_LABELS[d.day]} {formatTimeRange(d.startMin, d.endMin)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        <span>{d.department} ({d.requester})</span>
                        <span>참여 {d.attendees}명</span>
                        {d.requiredEquipment.length > 0 && (
                          <span>필수장비: {d.requiredEquipment.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
