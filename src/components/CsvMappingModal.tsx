import React, { useMemo, useRef, useState } from 'react';
import { CheckSquare, FileSpreadsheet, Upload } from 'lucide-react';
import {
  BookingItem,
  DAY_LABELS,
  PriorityLevel,
  RoomSpec,
  formatTimeRange,
} from '../types/roomSync';
import {
  CsvColumnMapping,
  SAMPLE_COMCIGAN_CSV,
  inspectCsvForMapping,
  parseBookingsWithColumnMapping,
} from '../services/export/roomCsvService';
import { ModalDialog } from './ModalDialog';

interface CsvMappingModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  onImport: (bookings: BookingItem[], mode: 'append' | 'replace') => void;
}

const PRESET_BADGE: Record<string, string> = {
  roomsync: 'RoomSync 표준 CSV 감지됨',
  comcigan: '컴시간알리미(교시 기반) 형식 감지됨',
  neis: '나이스(NEIS) 시간표 형식 감지됨',
  custom: '사용자 정의 / 구글 시트 CSV',
};

export const CsvMappingModal: React.FC<CsvMappingModalProps> = ({
  open,
  onClose,
  rooms,
  onImport,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [csvText, setCsvText] = useState('');
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    room: '',
    day: '',
    period: '',
    startTime: '',
    endTime: '',
    title: '',
    priority: '',
    department: '',
    requester: '',
    attendees: '',
    equipment: '',
    notes: '',
  });
  const [defaultPriority, setDefaultPriority] = useState<PriorityLevel>(1);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');

  const inspected = useMemo(() => {
    if (!csvText.trim()) return null;
    return inspectCsvForMapping(csvText);
  }, [csvText]);

  const loadCsvText = (text: string) => {
    setCsvText(text);
    const info = inspectCsvForMapping(text);
    setMapping(info.suggestedMapping);
    if (info.detectedPreset === 'comcigan' || info.detectedPreset === 'neis') {
      setDefaultPriority(1);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    loadCsvText(text);
    if (fileRef.current) fileRef.current.value = '';
  };

  const previewResult = useMemo(() => {
    if (!inspected) return null;
    return parseBookingsWithColumnMapping(
      inspected.rows,
      mapping,
      rooms,
      defaultPriority,
    );
  }, [inspected, mapping, rooms, defaultPriority]);

  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const updateField = (key: keyof CsvColumnMapping, value: string) => {
    setMapping((prev) => ({ ...prev, [key]: value }));
  };

  const handleApply = () => {
    if (!previewResult || previewResult.bookings.length === 0) return;
    onImport(previewResult.bookings, importMode);
    setCsvText('');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="컴시간 · 나이스(NEIS) · 구글시트 CSV 컬럼 매핑 마법사"
      subtitle="교시(1~7교시, 3~4교시 연강) 또는 시:분 형식의 CSV를 자동 인식해 시간표로 변환합니다."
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
            disabled={!previewResult || previewResult.bookings.length === 0}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-45"
          >
            <CheckSquare className="h-4 w-4" />
            변환된 {previewResult?.bookings.length ?? 0}건{' '}
            {importMode === 'append' ? '병합 반영' : '전체 교체'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
        />

        {/* 업로드 / 예시 버튼 */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              CSV 파일 선택
            </button>
            <button
              type="button"
              onClick={() => loadCsvText(SAMPLE_COMCIGAN_CSV)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              컴시간알리미(연강 포함) 예시 불러오기
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
              기본 우선순위:
              <select
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(Number(e.target.value) as PriorityLevel)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
              >
                <option value={1}>P1 정규수업 (고정)</option>
                <option value={2}>P2 학사행사</option>
                <option value={3}>P3 방과후·동아리</option>
                <option value={4}>P4 외부개방</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
              반영 방식:
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'append' | 'replace')}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
              >
                <option value="append">기존 일정에 병합</option>
                <option value="replace">기존 일정 전체 교체</option>
              </select>
            </label>
          </div>
        </div>

        {/* CSV 텍스트 직접 붙여넣기 */}
        <div>
          <label htmlFor="csv-raw-textarea" className="block text-xs font-semibold text-slate-700 mb-1">
            CSV 원문 (파일을 선택하거나 엑셀/구글시트 내용을 CSV로 붙여넣으세요)
          </label>
          <textarea
            id="csv-raw-textarea"
            rows={4}
            value={csvText}
            onChange={(e) => loadCsvText(e.target.value)}
            placeholder="특별실,요일,교시,과목명,학년반,교사명,학생수"
            className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs"
          />
        </div>

        {/* 자동 감지된 컬럼 매핑 그리드 */}
        {inspected && inspected.headers.length > 0 && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                컬럼 매핑 설정 (감지된 열 {inspected.headers.length}개 · 원본 {inspected.rows.length}행)
              </span>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                {PRESET_BADGE[inspected.detectedPreset]}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {(
                [
                  ['room', '공간명 *'],
                  ['day', '요일 *'],
                  ['title', '일정/과목명 *'],
                  ['period', '교시 (예: 3교시, 3~4교시)'],
                  ['startTime', '시작시각 (HH:MM)'],
                  ['endTime', '종료시각 (HH:MM)'],
                  ['department', '부서 / 학급'],
                  ['requester', '담당 교사'],
                  ['priority', '우선순위'],
                  ['attendees', '참여인원'],
                  ['equipment', '필수장비'],
                  ['notes', '비고'],
                ] as Array<[keyof CsvColumnMapping, string]>
              ).map(([fieldKey, label]) => (
                <div key={fieldKey}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    {label}
                  </label>
                  <select
                    value={mapping[fieldKey]}
                    onChange={(e) => updateField(fieldKey, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">(사용 안 함)</option>
                    {inspected.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 변환 결과 미리보기 */}
        {previewResult && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">
                변환 미리보기: 성공 {previewResult.bookings.length}건 / 건너뜀 {previewResult.skippedRows}행
              </span>
            </div>

            {previewResult.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 space-y-0.5">
                {previewResult.warnings.slice(0, 4).map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {previewResult.bookings.length > 0 && (
              <div className="max-h-48 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">공간</th>
                      <th className="px-2.5 py-1.5 text-center">요일/시간</th>
                      <th className="px-2.5 py-1.5 text-center">우선순위</th>
                      <th className="px-2.5 py-1.5 text-left">일정/과목명</th>
                      <th className="px-2.5 py-1.5 text-left">부서·담당</th>
                      <th className="px-2.5 py-1.5 text-center">인원</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {previewResult.bookings.slice(0, 15).map((b) => (
                      <tr key={b.id}>
                        <td className="px-2.5 py-1.5 font-semibold">
                          {roomMap.get(b.roomId)?.name ?? b.roomId}
                        </td>
                        <td className="px-2.5 py-1.5 text-center">
                          {DAY_LABELS[b.day]} {formatTimeRange(b.startMin, b.endMin)}
                        </td>
                        <td className="px-2.5 py-1.5 text-center font-bold">P{b.priority}</td>
                        <td className="px-2.5 py-1.5 font-medium">{b.title}</td>
                        <td className="px-2.5 py-1.5 text-slate-600">
                          {b.department} · {b.requester}
                        </td>
                        <td className="px-2.5 py-1.5 text-center">{b.attendees}명</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
