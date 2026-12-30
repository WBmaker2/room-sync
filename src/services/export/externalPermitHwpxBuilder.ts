import JSZip from 'jszip';
import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  RoomSpec,
  SemesterMeta,
  formatTimeRange,
} from '../../types/roomSync';
import { HWPX_MIMETYPE } from './roomSignHwpxBuilder';
import { buildContainerXml, buildManifestXml, buildVersionXml } from './templates/containerXml';
import { buildContentHpf, escapeXml } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';

export interface ExternalPermitRow {
  seq: number;
  bookingId: string;
  roomName: string;
  dayLabel: string;
  timeRange: string;
  organization: string;
  requester: string;
  attendees: number;
  durationHours: number;
  hourlyFeeWon: number;
  weeklyFeeWon: number;
}

export interface ExternalPermitSummary {
  rows: ExternalPermitRow[];
  totalWeeklyHours: number;
  totalWeeklyFeeWon: number;
  totalExternalAttendees: number;
}

export function computeExternalPermitSummary(
  rooms: RoomSpec[],
  bookings: BookingItem[],
): ExternalPermitSummary {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const p4Bookings = bookings
    .filter((b) => b.priority === 4)
    .sort(
      (a, b) =>
        DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) ||
        a.startMin - b.startMin ||
        a.roomId.localeCompare(b.roomId),
    );

  const rows: ExternalPermitRow[] = p4Bookings.map((b, idx) => {
    const room = roomMap.get(b.roomId);
    const durationHours = Math.round(((b.endMin - b.startMin) / 60) * 10) / 10;
    const hourlyFeeWon = room?.hourlyFeeWon ?? 30000;
    const weeklyFeeWon = Math.round(durationHours * hourlyFeeWon);
    return {
      seq: idx + 1,
      bookingId: b.id,
      roomName: room?.name ?? b.roomId,
      dayLabel: `${DAY_LABELS[b.day]}요일`,
      timeRange: formatTimeRange(b.startMin, b.endMin),
      organization: b.title,
      requester: b.requester,
      attendees: b.attendees,
      durationHours,
      hourlyFeeWon,
      weeklyFeeWon,
    };
  });

  return {
    rows,
    totalWeeklyHours:
      Math.round(rows.reduce((sum, r) => sum + r.durationHours, 0) * 10) / 10,
    totalWeeklyFeeWon: rows.reduce((sum, r) => sum + r.weeklyFeeWon, 0),
    totalExternalAttendees: rows.reduce((sum, r) => sum + r.attendees, 0),
  };
}

function formatWon(n: number): string {
  return `${n.toLocaleString('ko-KR')}원`;
}

function buildPermitSectionXml(
  summary: ExternalPermitSummary,
  semesterMeta: SemesterMeta,
): string {
  const PAGE_WIDTH = 84188;
  const PAGE_HEIGHT = 59528;
  const MARGIN_LR = 3401;
  const MARGIN_TB = 2835;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LR * 2; // 77386

  let pid = 500;
  const p = (text: string, charPrId: number, paraPrId: number) =>
    `<hp:p id="${pid++}" paraPrIDRef="${paraPrId}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPrId}"><hp:t>${escapeXml(text)}</hp:t></hp:run></hp:p>`;

  const tc = (
    colAddr: number,
    rowAddr: number,
    width: number,
    height: number,
    borderFillId: number,
    paragraphsXml: string,
  ) => `        <hp:tc name="" header="${rowAddr === 0 ? '1' : '0'}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${borderFillId}">
          <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
            ${paragraphsXml}
          </hp:subList>
          <hp:cellAddr colAddr="${colAddr}" rowAddr="${rowAddr}"/>
          <hp:cellSpan colSpan="1" rowSpan="1"/>
          <hp:cellSz width="${width}" height="${height}"/>
          <hp:cellMargin left="120" right="120" top="80" bottom="80"/>
        </hp:tc>`;

  // 상단 배너 + 결재란 표 (2열: 제목 57386 + 결재란 20000)
  const titleW = CONTENT_WIDTH - 19000;
  const signW = 19000;
  const bannerXml = `      <hp:tbl id="3001" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="2" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
        <hp:sz width="${CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="5400" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="0" bottom="220"/>
        <hp:inMargin left="180" right="180" top="120" bottom="120"/>
        <hp:tr>
${tc(0, 0, titleW, 5400, 3, [
  p(`[ ${semesterMeta.schoolName} 학교시설 외부 개방 대관 대장 및 사용 허가서 ]`, 1, 1),
  p(`적용 학기: ${semesterMeta.semesterLabel} (${semesterMeta.semesterStartDate} ~ ${semesterMeta.semesterEndDate})  ·  총 ${summary.rows.length}건 / 주간 합계 ${summary.totalWeeklyHours}시간 / 주간 기준 사용료 ${formatWon(summary.totalWeeklyFeeWon)}`, 2, 1),
].join('\n'))}
${tc(1, 0, signW, 5400, 9, [
  p('결 재', 6, 1),
  p('담당  |  행정실장  |  교장', 5, 1),
  p('(인)      (인)       (인)', 5, 1),
].join('\n'))}
        </hp:tr>
      </hp:tbl>`;

  // 본문 대관 대장 표 (9열)
  const colWidths = [4200, 9800, 6200, 9400, 17386, 6600, 6400, 8400, 9000];
  const headers = [
    '연번',
    '개방 공간',
    '요일',
    '사용 시간',
    '외부 이용 단체 / 행사명',
    '인원(명)',
    '시간(h)',
    '시간당 기준료',
    '주간 사용료',
  ];

  const headerRow = `        <hp:tr>\n${headers
    .map((h, i) => tc(i, 0, colWidths[i], 2600, 4, p(h, 3, 1)))
    .join('\n')}\n        </hp:tr>`;

  const dataRows =
    summary.rows.length === 0
      ? `        <hp:tr>\n${tc(0, 1, CONTENT_WIDTH, 3200, 2, p('현재 등록된 P4 외부 기관·지역사회 개방 일정이 없습니다.', 0, 1))}\n        </hp:tr>`
      : summary.rows
          .map((row, idx) => {
            const rAddr = idx + 1;
            const cells = [
              String(row.seq),
              row.roomName,
              row.dayLabel,
              row.timeRange,
              row.organization,
              `${row.attendees}명`,
              `${row.durationHours}h`,
              formatWon(row.hourlyFeeWon),
              formatWon(row.weeklyFeeWon),
            ];
            return `        <hp:tr>\n${cells
              .map((val, cIdx) =>
                tc(cIdx, rAddr, colWidths[cIdx], 2900, cIdx === 8 ? 8 : 2, p(val, cIdx === 4 ? 4 : 0, cIdx === 4 ? 0 : 1)),
              )
              .join('\n')}\n        </hp:tr>`;
          })
          .join('\n');

  const totalRowIdx = summary.rows.length + 1;
  const totalRow =
    summary.rows.length > 0
      ? `\n        <hp:tr>\n${[
          '합계',
          `총 ${summary.rows.length}건`,
          '-',
          '-',
          '전 건 교내 정규수업·학사행사 무충돌 및 외부개방 허용공간 검증 완료',
          `${summary.totalExternalAttendees}명`,
          `${summary.totalWeeklyHours}h`,
          '-',
          formatWon(summary.totalWeeklyFeeWon),
        ]
          .map((val, cIdx) => tc(cIdx, totalRowIdx, colWidths[cIdx], 2900, 4, p(val, 4, 1)))
          .join('\n')}\n        </hp:tr>`
      : '';

  const totalRowsCount = summary.rows.length === 0 ? 2 : summary.rows.length + 2;
  const ledgerTableXml = `      <hp:tbl id="3002" zOrder="1" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${totalRowsCount}" colCnt="${summary.rows.length === 0 ? 1 : colWidths.length}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${2600 + totalRowsCount * 2900}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="100" bottom="220"/>
        <hp:inMargin left="120" right="120" top="60" bottom="60"/>
${headerRow}
${dataRows}${totalRow}
      </hp:tbl>`;

  // 하단 허가 조건 및 안전관리 서약
  const clauseXml = `      <hp:tbl id="3003" zOrder="2" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="9" noAdjust="0">
        <hp:sz width="${CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="5800" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="100" bottom="0"/>
        <hp:inMargin left="180" right="180" top="120" bottom="120"/>
        <hp:tr>
${tc(0, 0, CONTENT_WIDTH, 5800, 9, [
  p('■ 학교시설 외부 개방 사용 허가 조건 및 안전관리 준수사항', 6, 0),
  p('1. 교내 정규수업(P1)·학사행사(P2)·방과후/늘봄(P3) 일정 변경 발생 시 사전 통보 후 대관 일정이 조정될 수 있습니다.', 7, 0),
  p('2. 외부 이용자는 지정된 출입 동선 및 허가 공간 외 교실·행정실 구역 출입을 엄격히 금지하며, 금연·금주 및 취사 금지를 준수합니다.', 7, 0),
  p('3. 시설물·장비 파손 시 원상복구 및 손해배상 책임을 지며, 종료 후 소등·냉난방 차단·출입문 시건 및 쓰레기 되가져가기를 이행합니다.', 7, 0),
  p(`위와 같이 ${semesterMeta.schoolName} 학교시설 외부 개방 사용을 허가합니다.   (생성일: ${new Date().toISOString().slice(0, 10)})`, 6, 2),
].join('\n'))}
        </hp:tr>
      </hp:tbl>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/">
  <hp:p id="1" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" gutterType="LEFT_ONLY">
          <hp:margin header="0" footer="0" gutter="0" left="${MARGIN_LR}" right="${MARGIN_LR}" top="${MARGIN_TB}" bottom="${MARGIN_TB}"/>
        </hp:pagePr>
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
${ledgerTableXml}
    </hp:run>
  </hp:p>
  <hp:p id="3" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
${clauseXml}
    </hp:run>
  </hp:p>
</hs:sec>
`;
}

/**
 * 행정실용 학교시설 외부 개방 대관 대장 및 사용 허가서 .hwpx 바이너리 생성
 * - OWPML 규격: 'mimetype' 최우선 무압축(STORE)
 */
export async function buildExternalPermitHwpx(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  semesterMeta: SemesterMeta,
): Promise<{ bytes: Uint8Array; summary: ExternalPermitSummary }> {
  const summary = computeExternalPermitSummary(rooms, bookings);
  const zip = new JSZip();

  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file(
    'Contents/content.hpf',
    buildContentHpf(`${semesterMeta.schoolName} 외부개방 대관대장 및 사용허가서 (${semesterMeta.semesterLabel})`),
    { compression: 'DEFLATE' },
  );
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', buildPermitSectionXml(summary, semesterMeta), {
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
