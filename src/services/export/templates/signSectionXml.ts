import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  RoomSpec,
  SemesterMeta,
  WEEKDAY_ORDER,
  formatTimeRange,
  getActiveTimeSlots,
} from '../../../types/roomSync';
import { intervalsOverlap } from '../../scheduler/roomConflictDetector';
import { escapeXml } from './contentHpf';

// A4 가로 (297mm × 210mm) HWPUNIT 치수
const PAGE_WIDTH = 84188;
const PAGE_HEIGHT = 59528;
const MARGIN_LR = 3401; // 12mm
const MARGIN_TB = 2551; // 9mm
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LR * 2; // 77386 HWPUNIT

let paragraphSeq = 100;
function nextPid(): string {
  return String(paragraphSeq++);
}

function makeParagraph(
  text: string,
  charPrId: number,
  paraPrId: number,
): string {
  return `<hp:p id="${nextPid()}" paraPrIDRef="${paraPrId}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
            <hp:run charPrIDRef="${charPrId}"><hp:t>${escapeXml(text)}</hp:t></hp:run>
          </hp:p>`;
}

function makeQrPictureParagraph(sizeHwpUnit = 3800): string {
  return `<hp:p id="${nextPid()}" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
            <hp:run charPrIDRef="0">
              <hp:pic id="2001" zOrder="3" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="2001" reverse="0">
                <hp:offset x="0" y="0"/>
                <hp:orgSz width="${sizeHwpUnit}" height="${sizeHwpUnit}"/>
                <hp:curSz width="${sizeHwpUnit}" height="${sizeHwpUnit}"/>
                <hp:flip horizontal="0" vertical="0"/>
                <hp:rotationInfo angle="0" centerX="${Math.floor(sizeHwpUnit / 2)}" centerY="${Math.floor(sizeHwpUnit / 2)}" rotateimage="1"/>
                <hp:renderingInfo>
                  <hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
                  <hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
                  <hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
                </hp:renderingInfo>
                <hc:img binaryItemIDRef="qrImage" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/>
                <hp:imgRect>
                  <hc:pt0 x="0" y="0"/>
                  <hc:pt1 x="${sizeHwpUnit}" y="0"/>
                  <hc:pt2 x="${sizeHwpUnit}" y="${sizeHwpUnit}"/>
                  <hc:pt3 x="0" y="${sizeHwpUnit}"/>
                </hp:imgRect>
                <hp:imgClip left="0" right="${sizeHwpUnit}" top="0" bottom="${sizeHwpUnit}"/>
                <hp:inMargin left="0" right="0" top="0" bottom="0"/>
                <hp:imgDim dimwidth="${sizeHwpUnit}" dimheight="${sizeHwpUnit}"/>
                <hp:sz width="${sizeHwpUnit}" widthRelTo="ABSOLUTE" height="${sizeHwpUnit}" heightRelTo="ABSOLUTE" protect="0"/>
                <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="CENTER" vertOffset="0" horzOffset="0"/>
                <hp:outMargin left="0" right="0" top="0" bottom="0"/>
              </hp:pic>
            </hp:run>
          </hp:p>`;
}

function priorityBorderFillId(bookings: BookingItem[]): number {
  if (bookings.length === 0) return 2;
  const highest = Math.min(...bookings.map((b) => b.priority));
  if (highest === 1) return 5;
  if (highest === 2) return 6;
  if (highest === 3) return 7;
  return 8;
}

function buildCell(params: {
  colAddr: number;
  rowAddr: number;
  width: number;
  height: number;
  borderFillId: number;
  paragraphsXml: string;
  rowSpan?: number;
  colSpan?: number;
  vertAlign?: 'TOP' | 'CENTER' | 'BOTTOM';
}): string {
  const {
    colAddr,
    rowAddr,
    width,
    height,
    borderFillId,
    paragraphsXml,
    rowSpan = 1,
    colSpan = 1,
    vertAlign = 'CENTER',
  } = params;
  return `        <hp:tc name="" header="${rowAddr === 0 ? '1' : '0'}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${borderFillId}">
          <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${vertAlign}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
            ${paragraphsXml}
          </hp:subList>
          <hp:cellAddr colAddr="${colAddr}" rowAddr="${rowAddr}"/>
          <hp:cellSpan colSpan="${colSpan}" rowSpan="${rowSpan}"/>
          <hp:cellSz width="${width}" height="${height}"/>
          <hp:cellMargin left="140" right="140" top="80" bottom="80"/>
        </hp:tc>`;
}

/**
 * 특별실 문 앞 부착용 A4 가로 주간 시간표 Contents/section0.xml 생성
 * - v1.5 업그레이드:
 *   1) 연속 교시(2~3교시 연강) 동일 예약 자동 <hp:cellSpan rowSpan="N"/> 병합
 *   2) 실시간 조회 QR 코드 PNG (BinData/qr.png) 상단 배너 우측 임베드
 */
export function buildSignSectionXml(
  room: RoomSpec,
  roomBookings: BookingItem[],
  semesterMeta: SemesterMeta,
  options?: { includeQrImage?: boolean; qrCaption?: string },
): string {
  paragraphSeq = 100;

  const includeQr = Boolean(options?.includeQrImage);
  const hasSaturday = roomBookings.some((b) => b.day === 'sat');
  const activeDays: DayOfWeek[] = hasSaturday ? DAY_ORDER : WEEKDAY_ORDER;
  const colCount = activeDays.length + 1;

  const timeColWidth = 10600;
  const dayColWidth = Math.floor((CONTENT_WIDTH - timeColWidth) / activeDays.length);
  const actualTableWidth = timeColWidth + dayColWidth * activeDays.length;

  // 1. 상단 배너 표 (QR 포함 시 1x2, 미포함 시 1x1)
  const bannerTitle = `[ ${room.name} 주간 통합 사용 시간표 (${semesterMeta.semesterLabel}) ]`;
  const bannerSub = `${semesterMeta.schoolName} · 위치: ${room.location} · 최대 수용인원: ${room.maxCapacity}명 · 보유장비: ${room.equipment.join(', ')} · 관리담당: ${room.managerDept} ${room.managerName} (${room.contactExt})`;
  const qrColWidth = 6800;
  const bannerTextWidth = includeQr ? actualTableWidth - qrColWidth : actualTableWidth;
  const bannerHeight = includeQr ? 5600 : 5200;

  const bannerCellsXml = includeQr
    ? [
        buildCell({
          colAddr: 0,
          rowAddr: 0,
          width: bannerTextWidth,
          height: bannerHeight,
          borderFillId: 3,
          paragraphsXml: [makeParagraph(bannerTitle, 1, 1), makeParagraph(bannerSub, 2, 1)].join('\n'),
        }),
        buildCell({
          colAddr: 1,
          rowAddr: 0,
          width: qrColWidth,
          height: bannerHeight,
          borderFillId: 2,
          paragraphsXml: [
            makeQrPictureParagraph(3600),
            makeParagraph(options?.qrCaption ?? '실시간 QR조회', 5, 1),
          ].join('\n'),
        }),
      ].join('\n')
    : buildCell({
        colAddr: 0,
        rowAddr: 0,
        width: actualTableWidth,
        height: bannerHeight,
        borderFillId: 3,
        paragraphsXml: [makeParagraph(bannerTitle, 1, 1), makeParagraph(bannerSub, 2, 1)].join('\n'),
      });

  const bannerTableXml = `      <hp:tbl id="1001" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="${includeQr ? 2 : 1}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
        <hp:sz width="${actualTableWidth}" widthRelTo="ABSOLUTE" height="${bannerHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="0" bottom="160"/>
        <hp:inMargin left="180" right="180" top="120" bottom="120"/>
        <hp:tr>
${bannerCellsXml}
        </hp:tr>
      </hp:tbl>`;

  // 2. 메인 주간 시간표 표 (학교급 동적 시정표 + 연강 rowSpan 자동 계산)
  const timeSlots = getActiveTimeSlots(semesterMeta);
  const headerRowHeight = 2500;
  const bodyRowHeight = Math.max(3000, Math.floor(36000 / Math.max(1, timeSlots.length)));
  const slotCount = timeSlots.length;
  const totalRows = 1 + slotCount;
  const totalGridHeight = headerRowHeight + slotCount * bodyRowHeight;

  // 각 (dayIdx, rowIdx) 셀별 매칭 예약 배열 선계산
  const gridMatches: BookingItem[][][] = activeDays.map((day) =>
    timeSlots.map((slot) =>
      roomBookings
        .filter(
          (b) =>
            b.day === day &&
            intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
        )
        .sort((a, b) => a.priority - b.priority || a.startMin - b.startMin),
    ),
  );

  // 연강 병합 정보 계산: 단일 예약이 연속 행에 동일 ID로 존재하면 rowSpan 병합
  const skipCell = activeDays.map(() => Array<boolean>(slotCount).fill(false));
  const rowSpanGrid = activeDays.map(() => Array<number>(slotCount).fill(1));

  for (let dIdx = 0; dIdx < activeDays.length; dIdx++) {
    for (let rIdx = 0; rIdx < slotCount; rIdx++) {
      if (skipCell[dIdx][rIdx]) continue;
      const matched = gridMatches[dIdx][rIdx];
      if (matched.length !== 1) continue;
      const targetId = matched[0].id;
      let span = 1;
      while (
        rIdx + span < slotCount &&
        gridMatches[dIdx][rIdx + span].length === 1 &&
        gridMatches[dIdx][rIdx + span][0].id === targetId
      ) {
        skipCell[dIdx][rIdx + span] = true;
        span++;
      }
      rowSpanGrid[dIdx][rIdx] = span;
    }
  }

  const headerCells = [
    buildCell({
      colAddr: 0,
      rowAddr: 0,
      width: timeColWidth,
      height: headerRowHeight,
      borderFillId: 4,
      paragraphsXml: makeParagraph('교시 / 시간', 3, 1),
    }),
    ...activeDays.map((day, idx) =>
      buildCell({
        colAddr: idx + 1,
        rowAddr: 0,
        width: dayColWidth,
        height: headerRowHeight,
        borderFillId: 4,
        paragraphsXml: makeParagraph(`${DAY_LABELS[day]}요일`, 3, 1),
      }),
    ),
  ].join('\n');

  const bodyRowsXml = timeSlots.map((slot, rowIdx) => {
    const rAddr = rowIdx + 1;
    const timeCell = buildCell({
      colAddr: 0,
      rowAddr: rAddr,
      width: timeColWidth,
      height: bodyRowHeight,
      borderFillId: 4,
      paragraphsXml: [
        makeParagraph(slot.shortLabel, 4, 1),
        makeParagraph(formatTimeRange(slot.startMin, slot.endMin), 5, 1),
      ].join('\n'),
    });

    const dayCells = activeDays
      .map((_, colIdx) => {
        if (skipCell[colIdx][rowIdx]) return '';
        const matched = gridMatches[colIdx][rowIdx];
        const span = rowSpanGrid[colIdx][rowIdx];

        const paragraphsXml =
          matched.length === 0
            ? makeParagraph('-', 5, 1)
            : matched
                .flatMap((b) => {
                  const titleLine = `[P${b.priority}] ${b.title}${span > 1 ? ` (${span}연강)` : ''}`;
                  const subLine = `${b.department} ${b.requester} (${b.attendees}명)`;
                  const lines = [makeParagraph(titleLine, 4, 1), makeParagraph(subLine, 5, 1)];
                  if (span > 1) {
                    lines.push(makeParagraph(formatTimeRange(b.startMin, b.endMin), 5, 1));
                  }
                  return lines;
                })
                .join('\n');

        return buildCell({
          colAddr: colIdx + 1,
          rowAddr: rAddr,
          width: dayColWidth,
          height: bodyRowHeight * span,
          rowSpan: span,
          borderFillId: priorityBorderFillId(matched),
          paragraphsXml,
        });
      })
      .filter(Boolean)
      .join('\n');

    return `        <hp:tr>\n${timeCell}\n${dayCells}\n        </hp:tr>`;
  }).join('\n');

  const scheduleTableXml = `      <hp:tbl id="1002" zOrder="1" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${totalRows}" colCnt="${colCount}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${actualTableWidth}" widthRelTo="ABSOLUTE" height="${totalGridHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="100" bottom="160"/>
        <hp:inMargin left="120" right="120" top="60" bottom="60"/>
        <hp:tr>
${headerCells}
        </hp:tr>
${bodyRowsXml}
      </hp:tbl>`;

  // 3. 하단 사용 수칙 및 관리 담당자 안내 표
  const rulesText = room.usageRules
    .map((rule, i) => `${i + 1}. ${rule}`)
    .join('   |   ');
  const legendLine = `※ 우선순위 범례: [P1] 정규수업(고정) · [P2] 학사행사 · [P3] 방과후·늘봄·동아리 · [P4] 외부개방   |   대관 변경 문의: ${room.managerDept} ${room.managerName} (${room.contactExt})`;

  const footerTableXml = `      <hp:tbl id="1003" zOrder="2" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="9" noAdjust="0">
        <hp:sz width="${actualTableWidth}" widthRelTo="ABSOLUTE" height="4200" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="60" bottom="0"/>
        <hp:inMargin left="180" right="180" top="90" bottom="90"/>
        <hp:tr>
${buildCell({
    colAddr: 0,
    rowAddr: 0,
    width: actualTableWidth,
    height: 4200,
    borderFillId: 9,
    vertAlign: 'CENTER',
    paragraphsXml: [
      makeParagraph(`■ ${room.name} 사용 수칙 및 안전 안내`, 6, 0),
      makeParagraph(rulesText || '사용 후 정리정돈 및 전원 차단 확인 바랍니다.', 7, 0),
      makeParagraph(legendLine, 5, 0),
    ].join('\n'),
  })}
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
        <hp:footNotePr>
          <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
          <hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/>
          <hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/>
          <hp:numbering type="CONTINUOUS" newNum="1"/>
          <hp:placement place="EACH_COLUMN" beneathText="0"/>
        </hp:footNotePr>
        <hp:endNotePr>
          <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
          <hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/>
          <hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/>
          <hp:numbering type="CONTINUOUS" newNum="1"/>
          <hp:placement place="END_OF_DOCUMENT" beneathText="0"/>
        </hp:endNotePr>
        <hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER">
          <hp:offset left="1417" right="1417" top="1417" bottom="1417"/>
        </hp:pageBorderFill>
      </hp:secPr>
      <hp:ctrl>
        <hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/>
      </hp:ctrl>
    </hp:run>
    <hp:run charPrIDRef="0">
${bannerTableXml}
    </hp:run>
  </hp:p>
  <hp:p id="2" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
${scheduleTableXml}
    </hp:run>
  </hp:p>
  <hp:p id="3" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
${footerTableXml}
    </hp:run>
  </hp:p>
</hs:sec>
`;
}
