import JSZip from 'jszip';
import {
  AcademicBlockout,
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  PRIORITY_META,
  RoomSpec,
  SemesterMeta,
  addDaysToDateStr,
  formatTimeRange,
} from '../../types/roomSync';
import { HWPX_MIMETYPE } from './roomSignHwpxBuilder';
import { buildContainerXml, buildManifestXml, buildVersionXml } from './templates/containerXml';
import { buildContentHpf, escapeXml } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';

export interface WeeklyNoticeInput {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  blockouts: AcademicBlockout[];
  semesterMeta: SemesterMeta;
  activeWeekMonday: string | null;
}

export interface WeeklyNoticeSummary {
  weekRangeLabel: string;
  p1Count: number;
  p2Rows: BookingItem[];
  p3Rows: BookingItem[];
  p4Rows: BookingItem[];
  activeBlockouts: AcademicBlockout[];
  messengerText: string;
}

function sortByDayAndTime(list: BookingItem[]): BookingItem[] {
  return [...list].sort(
    (a, b) =>
      DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) ||
      a.startMin - b.startMin ||
      a.roomId.localeCompare(b.roomId),
  );
}

export function buildWeeklyNoticeSummary(input: WeeklyNoticeInput): WeeklyNoticeSummary {
  const { rooms, bookings, blockouts, semesterMeta, activeWeekMonday } = input;
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const weekRangeLabel = activeWeekMonday
    ? `${activeWeekMonday} ~ ${addDaysToDateStr(activeWeekMonday, 5)}`
    : `${semesterMeta.semesterLabel} 대표 주간표`;

  const p1Count = bookings.filter((b) => b.priority === 1).length;
  const p2Rows = sortByDayAndTime(bookings.filter((b) => b.priority === 2));
  const p3Rows = sortByDayAndTime(bookings.filter((b) => b.priority === 3));
  const p4Rows = sortByDayAndTime(bookings.filter((b) => b.priority === 4));

  const activeBlockouts = activeWeekMonday
    ? blockouts.filter((bl) => {
        const sat = addDaysToDateStr(activeWeekMonday, 5);
        return bl.startDate <= sat && bl.endDate >= activeWeekMonday;
      })
    : blockouts;

  const formatLine = (b: BookingItem) => {
    const roomName = roomMap.get(b.roomId)?.name ?? b.roomId;
    return `  · [${DAY_LABELS[b.day]}] ${formatTimeRange(b.startMin, b.endMin)} | ${roomName} | ${b.title} (${b.department} ${b.requester}, ${b.attendees}명)`;
  };

  const lines: string[] = [
    `[주간 특별실·강당·운동장 대관 확정 안내]`,
    `■ 학교/기간: ${semesterMeta.schoolName} (${weekRangeLabel})`,
    `■ 전체 현황: 총 ${bookings.length}건 (P1 정규수업 ${p1Count}건 고정 · P2 학사행사 ${p2Rows.length}건 · P3 방과후·동아리 ${p3Rows.length}건 · P4 외부개방 ${p4Rows.length}건)`,
    '',
  ];

  if (activeBlockouts.length > 0) {
    lines.push('1. 학사 통제 및 시설 점검 안내');
    activeBlockouts.forEach((bl) => {
      const scope =
        bl.roomIds === 'all'
          ? '전체 공간'
          : bl.roomIds.map((id) => roomMap.get(id)?.name ?? id).join(', ');
      lines.push(`  · ${bl.title} (${bl.startDate} ~ ${bl.endDate}) — 대상: ${scope}`);
    });
    lines.push('');
  }

  lines.push(`2. 주요 학사 행사 및 특강 (P2 · ${p2Rows.length}건)`);
  if (p2Rows.length === 0) {
    lines.push('  · 예정된 주요 학사 행사 없음');
  } else {
    p2Rows.slice(0, 15).forEach((b) => lines.push(formatLine(b)));
    if (p2Rows.length > 15) lines.push(`  · 외 ${p2Rows.length - 15}건 (첨부 시간표 참조)`);
  }
  lines.push('');

  lines.push(`3. 방과후·늘봄·동아리 대관 (P3 · ${p3Rows.length}건)`);
  if (p3Rows.length === 0) {
    lines.push('  · 예정된 방과후·동아리 대관 없음');
  } else {
    p3Rows.slice(0, 12).forEach((b) => lines.push(formatLine(b)));
    if (p3Rows.length > 12) lines.push(`  · 외 ${p3Rows.length - 12}건 (첨부 시간표 참조)`);
  }
  lines.push('');

  lines.push(`4. 지역사회 외부 개방 (P4 · ${p4Rows.length}건)`);
  if (p4Rows.length === 0) {
    lines.push('  · 예정된 외부 개방 일정 없음');
  } else {
    p4Rows.forEach((b) => lines.push(formatLine(b)));
  }
  lines.push('');
  lines.push('※ 변경·추가 신청은 RoomSync 대관 신청 포털 링크 또는 교무기획부로 문의해 주세요.');

  return {
    weekRangeLabel,
    p1Count,
    p2Rows,
    p3Rows,
    p4Rows,
    activeBlockouts,
    messengerText: lines.join('\n'),
  };
}

function buildWeeklyNoticeSectionXml(
  input: WeeklyNoticeInput,
  summary: WeeklyNoticeSummary,
): string {
  const { rooms, semesterMeta } = input;
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const PAGE_WIDTH = 59528; // A4 portrait
  const PAGE_HEIGHT = 84188;
  const MARGIN_LR = 3968;
  const MARGIN_TB = 3401;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LR * 2; // 51592

  let pid = 800;
  const p = (text: string, charPrId: number, paraPrId: number) =>
    `<hp:p id="${pid++}" paraPrIDRef="${paraPrId}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPrId}"><hp:t>${escapeXml(text)}</hp:t></hp:run></hp:p>`;

  const highlightRows = [...summary.p2Rows, ...summary.p4Rows, ...summary.p3Rows.slice(0, 12)].slice(
    0,
    24,
  );
  const colWidths = [4600, 9200, 8800, 15200, 8792, 5000];
  const headers = ['구분', '요일 / 시간', '공간', '활동·행사명', '부서 · 담당', '인원'];

  const cell = (
    col: number,
    row: number,
    width: number,
    bfId: number,
    content: string,
    height = 1700,
  ) => `<hp:tc name="" header="${row === 0 ? 1 : 0}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${bfId}">
    <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
      ${content}
    </hp:subList>
    <hp:cellAddr colAddr="${col}" rowAddr="${row}"/>
    <hp:cellSpan colSpan="1" rowSpan="1"/>
    <hp:cellSz width="${width}" height="${height}"/>
    <hp:cellMargin left="140" right="140" top="90" bottom="90"/>
  </hp:tc>`;

  const bannerXml = `<hp:tbl id="810" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
    <hp:sz width="${CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="3200" heightRelTo="ABSOLUTE" protect="0"/>
    <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
    <hp:outMargin left="0" right="0" top="0" bottom="240"/>
    <hp:inMargin left="180" right="180" top="120" bottom="120"/>
    <hp:tr>
      ${cell(
        0,
        0,
        CONTENT_WIDTH,
        4,
        [
          p(`${semesterMeta.schoolName} 주간 특별실·강당 대관 확정 안내문`, 1, 1),
          p(
            `대상 기간: ${summary.weekRangeLabel} · 총 ${input.bookings.length}건 (P1 고정 ${summary.p1Count} / P2 행사 ${summary.p2Rows.length} / P3 방과후 ${summary.p3Rows.length} / P4 외부 ${summary.p4Rows.length})`,
            2,
            1,
          ),
        ].join(''),
        3200,
      )}
    </hp:tr>
  </hp:tbl>`;

  const bodyRowsXml =
    highlightRows.length === 0
      ? `<hp:tr>${cell(0, 1, CONTENT_WIDTH, 6, p('표시할 주요 행사·방과후·외부개방 일정이 없습니다.', 7, 1))}</hp:tr>`
      : highlightRows
          .map((b, rIdx) => {
            const roomName = roomMap.get(b.roomId)?.name ?? b.roomId;
            const vals = [
              PRIORITY_META[b.priority].code,
              `${DAY_LABELS[b.day]} ${formatTimeRange(b.startMin, b.endMin)}`,
              roomName,
              b.title,
              `${b.department} ${b.requester}`,
              `${b.attendees}명`,
            ];
            return `<hp:tr>${vals
              .map((v, cIdx) =>
                cell(cIdx, rIdx + 1, colWidths[cIdx], 6, p(v, cIdx === 0 ? 4 : 7, cIdx === 3 ? 0 : 1)),
              )
              .join('')}</hp:tr>`;
          })
          .join('\n');

  const tableXml = `<hp:tbl id="811" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${Math.max(1, highlightRows.length) + 1}" colCnt="${highlightRows.length === 0 ? 1 : 6}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
    <hp:sz width="${CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${(Math.max(1, highlightRows.length) + 1) * 1700}" heightRelTo="ABSOLUTE" protect="0"/>
    <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
    <hp:outMargin left="0" right="0" top="120" bottom="240"/>
    <hp:inMargin left="120" right="120" top="80" bottom="80"/>
    <hp:tr>${headers
      .map((h, idx) => cell(idx, 0, colWidths[idx], 5, p(h, 3, 1), 1800))
      .join('')}</hp:tr>
    ${bodyRowsXml}
  </hp:tbl>`;

  const noticeParas = [
    p('■ 학사 통제 및 협조 안내', 4, 0),
    ...(summary.activeBlockouts.length > 0
      ? summary.activeBlockouts.map((bl) =>
          p(`- ${bl.title} (${bl.startDate} ~ ${bl.endDate})`, 7, 0),
        )
      : [p('- 해당 기간 중 별도 학사 블랙아웃·시설 공사 통제 없음', 7, 0)]),
    p('- P1 정규수업은 100% 고정 보호되며, 대관 변경·추가 요청은 교무기획부 또는 RoomSync 신청 포털을 이용해 주세요.', 7, 0),
  ].join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app"
  xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"
  xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph"
  xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section"
  xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core"
  xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head">
  <hp:p id="1" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" gutterType="LEFT_ONLY">
          <hp:margin header="1200" footer="1200" gutter="0" left="${MARGIN_LR}" right="${MARGIN_LR}" top="${MARGIN_TB}" bottom="${MARGIN_TB}"/>
        </hp:pagePr>
        <hp:footNotePr/>
        <hp:endNotePr/>
        <hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"/>
      </hp:secPr>
      <hp:ctrl>
        <hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/>
      </hp:ctrl>
    </hp:run>
    <hp:run charPrIDRef="0">
${bannerXml}
    </hp:run>
  </hp:p>
  <hp:p id="2" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
${tableXml}
    </hp:run>
  </hp:p>
  <hp:p id="3" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:t></hp:t>
    </hp:run>
  </hp:p>
  ${noticeParas}
</hs:sec>
`;
}

export async function buildWeeklyNoticeHwpx(
  input: WeeklyNoticeInput,
): Promise<{ bytes: Uint8Array; summary: WeeklyNoticeSummary }> {
  const summary = buildWeeklyNoticeSummary(input);
  const zip = new JSZip();

  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file(
    'Contents/content.hpf',
    buildContentHpf(
      `${input.semesterMeta.schoolName} 주간 대관 확정 안내문 (${summary.weekRangeLabel})`,
    ),
    { compression: 'DEFLATE' },
  );
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', buildWeeklyNoticeSectionXml(input, summary), {
    compression: 'DEFLATE',
  });

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    mimeType: HWPX_MIMETYPE,
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return { bytes, summary };
}
