import React from 'react';
import Papa from 'papaparse';
import { Download, History, Trash2 } from 'lucide-react';
import { AuditLogEntry, SemesterMeta } from '../types/roomSync';
import { downloadTextFile } from '../services/export/roomIcsExporter';
import { ModalDialog } from './ModalDialog';

interface AuditLogModalProps {
  open: boolean;
  onClose: () => void;
  logs: AuditLogEntry[];
  semesterMeta: SemesterMeta;
  onClear: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const ACTION_BADGE: Record<AuditLogEntry['action'], { label: string; cls: string }> = {
  booking_add: { label: '일정 등록', cls: 'bg-emerald-100 text-emerald-800' },
  booking_edit: { label: '일정 수정', cls: 'bg-indigo-100 text-indigo-800' },
  booking_move: { label: '드래그 이동', cls: 'bg-sky-100 text-sky-800' },
  booking_delete: { label: '일정 삭제', cls: 'bg-rose-100 text-rose-800' },
  auto_resolve: { label: '자동 재배정', cls: 'bg-purple-100 text-purple-800' },
  weather_fallback: { label: '우천 전환', cls: 'bg-sky-100 text-sky-900' },
  import: { label: '일괄 임포트', cls: 'bg-teal-100 text-teal-800' },
  request_approve: { label: '신청 승인', cls: 'bg-emerald-100 text-emerald-900' },
  request_reject: { label: '신청 반려', cls: 'bg-amber-100 text-amber-900' },
  settings_change: { label: '설정 변경', cls: 'bg-slate-200 text-slate-800' },
  semester_switch: { label: '학기·스냅샷', cls: 'bg-indigo-100 text-indigo-900' },
  undo_redo: { label: '되돌리기/다시실행', cls: 'bg-slate-100 text-slate-700' },
};

export const AuditLogModal: React.FC<AuditLogModalProps> = ({
  open,
  onClose,
  logs,
  semesterMeta,
  onClear,
  onNotify,
}) => {
  const handleExportCsv = () => {
    const csv =
      '\uFEFF' +
      Papa.unparse(
        logs.map((l) => ({
          시각: new Date(l.timestamp).toLocaleString('ko-KR'),
          유형: ACTION_BADGE[l.action]?.label ?? l.action,
          변경내용: l.summary,
          영향건수: l.affectedCount ?? '',
        })),
      );
    downloadTextFile(
      csv,
      `${semesterMeta.schoolName}_${semesterMeta.semesterLabel}_변경감사로그.csv`,
      'text/csv;charset=utf-8',
    );
    onNotify('변경 이력 감사 로그(CSV)를 내려받았습니다.', 'success');
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="대관 변경 이력 감사 로그 (Audit Trail)"
      subtitle="교무기획부·행정실 업무 인수인계 및 증빙을 위해 모든 일정 변경·조정·승인 이력을 시간순으로 기록합니다."
      size="lg"
      headerExtra={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            로그 CSV
          </button>
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            비우기
          </button>
        </div>
      }
    >
      {logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-center text-slate-500 space-y-2">
          <History className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold">아직 기록된 변경 이력이 없습니다.</p>
          <p className="text-xs">일정을 수정·이동·승인하거나 자동 조정안을 적용하면 자동으로 기록됩니다.</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white max-h-[60vh] overflow-y-auto">
          {logs.map((entry) => {
            const meta = ACTION_BADGE[entry.action] ?? {
              label: entry.action,
              cls: 'bg-slate-100 text-slate-700',
            };
            return (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${meta.cls}`}>
                    {meta.label}
                  </span>
                  <span className="font-medium text-slate-800">{entry.summary}</span>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {new Date(entry.timestamp).toLocaleString('ko-KR')}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </ModalDialog>
  );
};
