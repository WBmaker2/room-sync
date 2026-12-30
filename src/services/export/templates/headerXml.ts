/**
 * OWPML Contents/header.xml 템플릿
 * 특별실 문 앞 부착용 A4 가로 큰 글꼴 시간표 스타일 정의:
 * - borderFillIDRef:
 *   1: 테두리 없음 / 투명
 *   2: 일반 표 셀 (흰 배경, 실선 테두리)
 *   3: 상단 배너 (네이비 슬레이트 #1E293B)
 *   4: 시간표 헤더 행/열 (#E2E8F0)
 *   5: P1 정규수업 셀 (#F1F5F9)
 *   6: P2 학사행사 셀 (#EEF2FF)
 *   7: P3 방과후·늘봄·동아리 셀 (#F0FDFA)
 *   8: P4 외부개방 셀 (#FFFBEB)
 *   9: 하단 사용 수칙 박스 (#F8FAFC)
 * - charPrIDRef:
 *   0: 기본 본문 10pt (#0F172A)
 *   1: 배너 타이틀 16pt Bold 흰색 (#FFFFFF)
 *   2: 배너 부제목 10pt 연슬레이트 (#E2E8F0)
 *   3: 표 헤더 11pt Bold (#0F172A)
 *   4: 셀 예약명 10pt Bold (#0F172A)
 *   5: 셀 부가정보 8.5pt (#475569)
 *   6: 수칙 제목 10pt Bold (#1E293B)
 *   7: 수칙 본문 9pt (#334155)
 * - paraPrIDRef:
 *   0: 왼쪽 정렬 (줄간격 130%)
 *   1: 가운데 정렬 (줄간격 125%)
 *   2: 오른쪽 정렬 (줄간격 125%)
 */
export function buildHeaderXml(): string {
  const fontLangs = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];
  const fontFacesXml = fontLangs
    .map(
      (lang) => `      <hh:fontface lang="${lang}" fontCnt="2">
        <hh:font id="0" face="맑은 고딕" type="TTF" isEmbedded="0"/>
        <hh:font id="1" face="함초롬돋움" type="TTF" isEmbedded="0"/>
      </hh:fontface>`,
    )
    .join('\n');

  const borderFillSolid = (id: number, bgHex: string, borderHex = '#CBD5E1', width = '0.15 mm') => `      <hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">
        <hh:slash type="NONE" Crooked="0" isCounter="0"/>
        <hh:backSlash type="NONE" Crooked="0" isCounter="0"/>
        <hh:leftBorder type="SOLID" width="${width}" color="${borderHex}"/>
        <hh:rightBorder type="SOLID" width="${width}" color="${borderHex}"/>
        <hh:topBorder type="SOLID" width="${width}" color="${borderHex}"/>
        <hh:bottomBorder type="SOLID" width="${width}" color="${borderHex}"/>
        <hh:diagonal type="NONE" width="0.1 mm" color="#000000"/>
        <hc:fillBrush>
          <hc:winBrush faceColor="${bgHex}" hatchColor="#000000" alpha="0"/>
        </hc:fillBrush>
      </hh:borderFill>`;

  const charPr = (id: number, height: number, color: string, bold = false) => `      <hh:charPr id="${id}" height="${height}" textColor="${color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">
        <hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
        <hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>
        <hh:spacing hangul="-2" latin="-2" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
        <hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>
        <hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>${bold ? '\n        <hh:bold/>' : ''}
      </hh:charPr>`;

  const paraPr = (id: number, horizontal: 'LEFT' | 'CENTER' | 'RIGHT', lineSpacing = 128) => `      <hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">
        <hh:align horizontal="${horizontal}" vertical="BASELINE"/>
        <hh:heading type="NONE" idRef="0" level="0"/>
        <hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/>
        <hh:autoSpacing eAsianEng="0" eAsianNum="0"/>
        <hh:margin>
          <hc:intent value="0" unit="HWPUNIT"/>
          <hc:left value="0" unit="HWPUNIT"/>
          <hc:right value="0" unit="HWPUNIT"/>
          <hc:prev value="0" unit="HWPUNIT"/>
          <hc:next value="0" unit="HWPUNIT"/>
        </hh:margin>
        <hh:lineSpacing type="PERCENT" value="${lineSpacing}" unit="HWPUNIT"/>
        <hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/>
      </hh:paraPr>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hh:head xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" version="1.4" secCnt="1">
  <hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
  <hh:refList>
    <hh:fontfaces itemCnt="7">
${fontFacesXml}
    </hh:fontfaces>
    <hh:borderFills itemCnt="9">
      <hh:borderFill id="1" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">
        <hh:slash type="NONE" Crooked="0" isCounter="0"/>
        <hh:backSlash type="NONE" Crooked="0" isCounter="0"/>
        <hh:leftBorder type="NONE" width="0.1 mm" color="#000000"/>
        <hh:rightBorder type="NONE" width="0.1 mm" color="#000000"/>
        <hh:topBorder type="NONE" width="0.1 mm" color="#000000"/>
        <hh:bottomBorder type="NONE" width="0.1 mm" color="#000000"/>
        <hh:diagonal type="NONE" width="0.1 mm" color="#000000"/>
      </hh:borderFill>
${borderFillSolid(2, '#FFFFFF', '#CBD5E1', '0.15 mm')}
${borderFillSolid(3, '#1E293B', '#0F172A', '0.25 mm')}
${borderFillSolid(4, '#E2E8F0', '#94A3B8', '0.2 mm')}
${borderFillSolid(5, '#F1F5F9', '#94A3B8', '0.15 mm')}
${borderFillSolid(6, '#EEF2FF', '#818CF8', '0.15 mm')}
${borderFillSolid(7, '#F0FDFA', '#5EEAD4', '0.15 mm')}
${borderFillSolid(8, '#FFFBEB', '#FCD34D', '0.15 mm')}
${borderFillSolid(9, '#F8FAFC', '#CBD5E1', '0.2 mm')}
    </hh:borderFills>
    <hh:charProperties itemCnt="8">
${charPr(0, 1000, '#0F172A', false)}
${charPr(1, 1600, '#FFFFFF', true)}
${charPr(2, 950, '#E2E8F0', false)}
${charPr(3, 1100, '#0F172A', true)}
${charPr(4, 950, '#0F172A', true)}
${charPr(5, 800, '#475569', false)}
${charPr(6, 950, '#1E293B', true)}
${charPr(7, 850, '#334155', false)}
    </hh:charProperties>
    <hh:tabProperties itemCnt="1">
      <hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/>
    </hh:tabProperties>
    <hh:paraProperties itemCnt="3">
${paraPr(0, 'LEFT', 128)}
${paraPr(1, 'CENTER', 122)}
${paraPr(2, 'RIGHT', 122)}
    </hh:paraProperties>
    <hh:styles itemCnt="1">
      <hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/>
    </hh:styles>
  </hh:refList>
  <hh:compatibleDocument targetProgram="HWP201X">
    <hh:layoutCompatibility/>
  </hh:compatibleDocument>
  <hh:docOption>
    <hh:linkinfo path="" pageInherit="0" footnoteInherit="0"/>
  </hh:docOption>
</hh:head>
`;
}
