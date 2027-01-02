import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Boxes,
  Building2,
  CalendarOff,
  Clock,
  CloudRain,
  Command,
  FileSpreadsheet,
  FolderSync,
  History,
  Inbox,
  MessageSquarePlus,
  Radio,
  Rocket,
  Search,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';
import { BookingItem, DAY_LABELS, RoomSpec, formatTimeRange } from '../types/roomSync';
import { ModalDialog } from './ModalDialog';

export interface CommandActionItem {
  id: string;
  group: '실행 도구' | '특별실 바로가기' | '일정 검색 결과';
  label: string;
  detail?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSpec[];
  bookings: BookingItem[];
  onSelectRoom: (roomId: string) => void;
  onEditBooking: (booking: BookingItem) => void;
  actions: {
    openAutoResolve: () => void;
    openWeather: () => void;
    openAnalytics: () => void;
    openBellSchedule: () => void;
    openSharedResources: () => void;
    openBlockouts: () => void;
    openSemesters: () => void;
    openAuditLog: () => void;
    openPortal: () => void;
    openCsvExcel: () => void;
    openDoorSign: () => void;
    openNlParse: () => void;
    switchTeacherView: () => void;
    openSlotFinder: () => void;
    openKiosk: () => void;
    openFileSync: () => void;
    openOnboarding: () => void;
  };
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  rooms,
  bookings,
  onSelectRoom,
  onEditBooking,
  actions,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const items = useMemo<CommandActionItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandActionItem[] = [
      {
        id: 'act-resolve',
        group: '실행 도구',
        label: '충돌 0건 자동 조정안 생성',
        detail: '대안 A(대체 공간) · 대안 B(시간 이동) 계산',
        icon: <Zap className="h-4 w-4 text-rose-600" />,
        onSelect: actions.openAutoResolve,
      },
      {
        id: 'act-slot-finder',
        group: '실행 도구',
        label: '스마트 빈 공간 찾기 (조건별 1클릭 예약)',
        detail: '요일·인원·장비·공유기자재로 충돌 0건 빈 공간 추천',
        icon: <Sparkles className="h-4 w-4 text-emerald-600" />,
        onSelect: actions.openSlotFinder,
      },
      {
        id: 'act-kiosk',
        group: '실행 도구',
        label: '오늘의 특별실 라이브 현황판 (키오스크)',
        detail: '교무실 모니터·복도 태블릿용 실시간 사용 중/비어있음 뷰',
        icon: <Radio className="h-4 w-4 text-indigo-600" />,
        onSelect: actions.openKiosk,
      },
      {
        id: 'act-file-sync',
        group: '실행 도구',
        label: '로컬 파일 자동 연동 · 스마트 JSON 비교/병합',
        detail: 'OneDrive/로컬 폴더 자동 저장 및 Diff 선택 병합',
        icon: <FolderSync className="h-4 w-4 text-teal-600" />,
        onSelect: actions.openFileSync,
      },
      {
        id: 'act-onboarding',
        group: '실행 도구',
        label: '우리 학교 30초 세팅 마법사',
        detail: '학교명·시정표·특별실 프리셋 3단계 원클릭 초기화',
        icon: <Rocket className="h-4 w-4 text-amber-600" />,
        onSelect: actions.openOnboarding,
      },
      {
        id: 'act-bell',
        group: '실행 도구',
        label: '학교급별 시정표(종소리) 설정',
        detail: '초40분 · 중45분 · 고50분 · 단축35분',
        icon: <Clock className="h-4 w-4 text-indigo-600" />,
        onSelect: actions.openBellSchedule,
      },
      {
        id: 'act-teacher',
        group: '실행 도구',
        label: '교사·부서별 주간 시간표 보기',
        detail: '동일 교사 이중 배정 확인 및 개인 일정 조회',
        icon: <UserCheck className="h-4 w-4 text-teal-600" />,
        onSelect: actions.switchTeacherView,
      },
      {
        id: 'act-weather',
        group: '실행 도구',
        label: '우천·미세먼지 야외→실내 전환 시뮬레이터',
        detail: '운동장 일정을 강당·다목적실로 일괄 전환',
        icon: <CloudRain className="h-4 w-4 text-sky-600" />,
        onSelect: actions.openWeather,
      },
      {
        id: 'act-res',
        group: '실행 도구',
        label: '이동식 공유 기자재 재고(Pool) 관리',
        detail: '크롬북 카트·무선앰프·VR키트 수량 충돌 감지',
        icon: <Boxes className="h-4 w-4 text-amber-600" />,
        onSelect: actions.openSharedResources,
      },
      {
        id: 'act-blk',
        group: '실행 도구',
        label: '학사 블랙아웃(시험·공휴일) & 시설 공사 통제',
        detail: '시험기간 P3/P4 보류 및 공사 공간 대체 배정',
        icon: <CalendarOff className="h-4 w-4 text-rose-600" />,
        onSelect: actions.openBlockouts,
      },
      {
        id: 'act-analytics',
        group: '실행 도구',
        label: '특별실 가동률 · 병목 분석 대시보드',
        detail: '요일×교시 혼잡도 히트맵 및 부서 점유율',
        icon: <BarChart3 className="h-4 w-4 text-teal-600" />,
        onSelect: actions.openAnalytics,
      },
      {
        id: 'act-sem',
        group: '실행 도구',
        label: '다학기 아카이브 · 스냅샷 버전 관리',
        detail: '학기 전환, P1 정규수업 복제, 스냅샷 복원',
        icon: <Archive className="h-4 w-4 text-indigo-600" />,
        onSelect: actions.openSemesters,
      },
      {
        id: 'act-audit',
        group: '실행 도구',
        label: '변경 이력 감사 로그(Audit Trail) 보기',
        detail: '모든 이동·승인·자동조정 이력 조회 및 CSV 출력',
        icon: <History className="h-4 w-4 text-slate-600" />,
        onSelect: actions.openAuditLog,
      },
      {
        id: 'act-excel',
        group: '실행 도구',
        label: 'Excel(.xlsx) · 컴시간/나이스 CSV 매핑 마법사',
        detail: '엑셀 시트 선택·컬럼 매핑 및 멀티시트 보고서 출력',
        icon: <FileSpreadsheet className="h-4 w-4 text-emerald-600" />,
        onSelect: actions.openCsvExcel,
      },
      {
        id: 'act-nl',
        group: '실행 도구',
        label: '자연어 대관 신청 일괄 파싱',
        detail: '메신저·공지 텍스트 → 구조화 일정 자동 추출',
        icon: <MessageSquarePlus className="h-4 w-4 text-indigo-600" />,
        onSelect: actions.openNlParse,
      },
      {
        id: 'act-portal',
        group: '실행 도구',
        label: '교직원 대관 신청 · 관리자 승인함',
        detail: '접수된 신청 사전 충돌 검증 및 원클릭 승인',
        icon: <Inbox className="h-4 w-4 text-indigo-600" />,
        onSelect: actions.openPortal,
      },
      {
        id: 'act-hwpx',
        group: '실행 도구',
        label: '문 앞 시간표 .hwpx(압축 QR) / 외부개방 허가서 / .ics',
        detail: 'A4 가로 1장 한글 파일 일괄 ZIP 출력',
        icon: <Archive className="h-4 w-4 text-slate-900" />,
        onSelect: actions.openDoorSign,
      },
    ];

    for (const room of rooms) {
      list.push({
        id: `room-${room.id}`,
        group: '특별실 바로가기',
        label: room.name,
        detail: `${room.location} · 최대 ${room.maxCapacity}명 · ${room.equipment.slice(0, 3).join(', ')}`,
        icon: <Building2 className="h-4 w-4 text-slate-500" />,
        onSelect: () => onSelectRoom(room.id),
      });
    }

    if (q.length >= 1) {
      const matchedBookings = bookings
        .filter((b) => {
          const hay = `${b.title} ${b.department} ${b.requester} ${roomMap.get(b.roomId)?.name ?? ''}`.toLowerCase();
          return hay.includes(q);
        })
        .slice(0, 8);

      for (const bk of matchedBookings) {
        list.push({
          id: `bk-${bk.id}`,
          group: '일정 검색 결과',
          label: `[P${bk.priority}] ${bk.title}`,
          detail: `${roomMap.get(bk.roomId)?.name ?? bk.roomId} · ${DAY_LABELS[bk.day]} ${formatTimeRange(bk.startMin, bk.endMin)} · ${bk.department} ${bk.requester}`,
          icon: <Command className="h-4 w-4 text-indigo-500" />,
          onSelect: () => onEditBooking(bk),
        });
      }
    }

    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.detail?.toLowerCase().includes(q) ?? false),
    );
  }, [query, rooms, bookings, roomMap, actions, onSelectRoom, onEditBooking]);

  const groups = ['실행 도구', '특별실 바로가기', '일정 검색 결과'] as const;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="빠른 명령 팔레트 (Cmd / Ctrl + K)"
      subtitle="기능 실행, 특별실 이동, 교사·일정 검색을 키보드로 즉시 수행합니다."
      size="md"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="기능명, 특별실, 교사명, 일정명을 입력하세요..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-indigo-500"
          />
        </div>

        <div className="max-h-[52vh] overflow-y-auto space-y-4 pr-1">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              검색어와 일치하는 기능이나 일정이 없습니다.
            </div>
          ) : (
            groups.map((grp) => {
              const grpItems = items.filter((i) => i.group === grp);
              if (grpItems.length === 0) return null;
              return (
                <div key={grp} className="space-y-1">
                  <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {grp}
                  </div>
                  {grpItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        item.onSelect();
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-indigo-50/70 transition-colors"
                    >
                      <span className="shrink-0">{item.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-slate-900">
                          {item.label}
                        </div>
                        {item.detail && (
                          <div className="truncate text-[11px] text-slate-500">
                            {item.detail}
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              );
            })
          )}
        </div>
      </div>
    </ModalDialog>
  );
};
