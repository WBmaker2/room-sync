import {
  BookingItem,
  DAY_LABELS,
  DAY_ORDER,
  DayOfWeek,
  RoomSpec,
  SemesterMeta,
  TIME_SLOT_PRESETS,
  WEEKDAY_ORDER,
  formatTimeRange,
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
  vertAlign?: 'TOP' | 'CENTER' | 'BOTTOM';
}): string {
  const { colAddr, rowAddr, width, height, borderFillId, paragraphsXml, vertAlign = 'CENTER' } = params;
  return `        <hp:tc name="" header="${rowAddr === 0 ? '1' : '0'}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${borderFillId}">
          <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${vertAlign}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
            ${paragraphsXml}
          </hp:subList>
          <hp:cellAddr colAddr="${colAddr}" rowAddr="${rowAddr}"/>
          <hp:cellSpan colSpan="1" rowSpan="1"/>
          <hp:cellSz width="${width}" height="${height}"/>
          <hp:cellMargin left="140" right="140" top="85" bottom="85"/>
        </hp:tc>`;
}

/**
 * 특별실 문 앞 부착용 A4 가로 주간 시간표 Contents/section0.xml 생성
 */
export function buildSignSectionXml(
  room: RoomSpec,
  roomBookings: BookingItem[],
  semesterMeta: SemesterMeta,
): string {
  paragraphSeq = 100;

  const hasSaturday = roomBookings.some((b) => b.day === 'sat');
  const activeDays: DayOfWeek[] = hasSaturday ? DAY_ORDER : WEEKDAY_ORDER;
  const colCount = activeDays.length + 1;

  const timeColWidth = 10600; // 약 37mm
  const dayColWidth = Math.floor((CONTENT_WIDTH - timeColWidth) / activeDays.length);
  const actualTableWidth = timeColWidth + dayColWidth * activeDays.length;

  // 1. 상단 배너 표 (1x1)
  const bannerTitle = `[ ${room.name} 주간 통합 사용 시간표 (${semesterMeta.semesterLabel}) ]`;
  const bannerSub = `${semesterMeta.schoolName} · 위치: ${room.location} · 최대 수용인원: ${room.maxCapacity}명 · 보유장비: ${room.equipment.join(', ')} · 관리담당: ${room.managerDept} ${room.managerName} (${room.contactExt})`;

  const bannerTableXml = `      <hp:tbl id="1001" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
        <hp:sz width="${actualTableWidth}" widthRelTo="ABSOLUTE" height="5200" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="0" bottom="180"/>
        <hp:inMargin left="200" right="200" top="140" bottom="140"/>
        <hp:tr>
${buildCell({
    colAddr: 0,
    rowAddr: 0,
    width: actualTableWidth,
    height: 5200,
    borderFillId: 3,
    paragraphsXml: [makeParagraph(bannerTitle, 1, 1), makeParagraph(bannerSub, 2, 1)].join('\n'),
  })}
        </hp:tr>
      </hp:tbl>`;

  // 2. 메인 주간 시간표 표 (header + TIME_SLOT_PRESETS 행)
  const headerRowHeight = 2500;
  const bodyRowHeight = 3650; // 10행 * 3650 = 36500 -> A4 가로 1장 딱 맞춤
  const totalRows = 1 + TIME_SLOT_PRESETS.length;
  const totalGridHeight = headerRowHeight + TIME_SLOT_PRESETS.length * bodyRowHeight;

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

  const bodyRowsXml = TIME_SLOT_PRESETS.map((slot, rowIdx) => {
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
      .map((day, colIdx) => {
        const matched = roomBookings
          .filter(
            (b) =>
              b.day === day &&
              intervalsOverlap(b.startMin, b.endMin, slot.startMin, slot.endMin),
          )
          .sort((a, b) => a.priority - b.priority || a.startMin - b.startMin);

        const paragraphsXml =
          matched.length === 0
            ? makeParagraph('-', 5, 1)
            : matched
                .flatMap((b) => [
                  makeParagraph(`[P${b.priority}] ${b.title}`, 4, 1),
                  makeParagraph(`${b.department} ${b.requester} (${b.attendees}명)`, 5, 1),
                ])
                .join('\n');

        return buildCell({
          colAddr: colIdx + 1,
          rowAddr: rAddr,
          width: dayColWidth,
          height: bodyRowHeight,
          borderFillId: priorityBorderFillId(matched),
          paragraphsXml,
        });
      })
      .join('\n');

    return `        <hp:tr>\n${timeCell}\n${dayCells}\n        </hp:tr>`;
  }).join('\n');

  const scheduleTableXml = `      <hp:tbl id="1002" zOrder="1" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${totalRows}" colCnt="${colCount}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${actualTableWidth}" widthRelTo="ABSOLUTE" height="${totalGridHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="120" bottom="180"/>
        <hp:inMargin left="120" right="120" top="60" bottom="60"/>
        <hp:tr>
${headerCells}
        </hp:tr>
${bodyRowsXml}
      </hp:tbl>`;

  // 3. 하단 사용 수칙 및 관리 담당자 안내 표 (1x1)
  const rulesText = room.usageRules
    .map((rule, i) => `${i + 1}. ${rule}`)
    .join('   |   ');
  const legendLine = `※ 우선순위 범례: [P1] 정규수업(고정) · [P2] 학사행사 · [P3] 방과후·늘봄·동아리 · [P4] 외부개방   |   대관 변경 문의: ${room.managerDept} ${room.managerName} (${room.contactExt})`;

  const footerTableXml = `      <hp:tbl id="1003" zOrder="2" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="9" noAdjust="0">
        <hp:sz width="${actualTableWidth}" widthRelTo="ABSOLUTE" height="4400" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="80" bottom="0"/>
        <hp:inMargin left="180" right="180" top="100" bottom="100"/>
        <hp:tr>
${buildCell({
    colAddr: 0,
    rowAddr: 0,
    width: actualTableWidth,
    height: 4400,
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
