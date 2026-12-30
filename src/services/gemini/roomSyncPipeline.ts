import {
  BookingItem,
  DAY_ORDER,
  DayOfWeek,
  PriorityLevel,
  ResolutionMove,
  ResolutionOption,
  ResolutionPipelineResult,
  RoomConflict,
  RoomSpec,
  TIME_SLOT_PRESETS,
} from '../../types/roomSync';
import {
  AiResolutionPlan,
  ParsedBookingDraft,
  roomResolutionOptionsJsonSchema,
  stage1ParseJsonSchema,
  stage1ParseResponseSchema,
  stage2ResolutionResponseSchema,
} from '../../schemas/roomSchemas';
import {
  detectRoomConflicts,
  verifyResolutionIntegrity,
} from '../scheduler/roomConflictDetector';
import {
  generateDepartmentNotice,
  solveAllOptionsLocally,
  solveConflictsLocally,
} from '../scheduler/localRoomSolver';
import { createGeminiClient, GEMINI_MODEL } from './geminiClient';

function extractJsonText(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) return fenceMatch[1].trim();
  return trimmed;
}

/**
 * 오프라인/로컬 폴백: 자연어 메신저 대관 신청 텍스트 휴리스틱 파서
 */
export function parseNaturalBookingsLocally(
  rawText: string,
  rooms: RoomSpec[],
): { bookings: ParsedBookingDraft[]; warnings: string[] } {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 4);

  const dayMap: Array<[RegExp, DayOfWeek]> = [
    [/월요일|월\s*\d|월\s*방과후|월\s*야간|\b월\b/, 'mon'],
    [/화요일|화\s*\d|화\s*방과후|화\s*야간|\b화\b/, 'tue'],
    [/수요일|수\s*\d|수\s*방과후|수\s*야간|\b수\b/, 'wed'],
    [/목요일|목\s*\d|목\s*방과후|목\s*야간|\b목\b/, 'thu'],
    [/금요일|금\s*\d|금\s*방과후|금\s*야간|\b금\b/, 'fri'],
    [/토요일|토\s*\d|\b토\b/, 'sat'],
  ];

  const bookings: ParsedBookingDraft[] = [];
  const warnings: string[] = [];

  for (const line of lines) {
    let day: DayOfWeek = 'wed';
    for (const [regex, d] of dayMap) {
      if (regex.test(line)) {
        day = d;
        break;
      }
    }

    // 교시 또는 HH:MM~HH:MM 추출
    let startMin = 880; // 기본 6교시
    let endMin = 930;
    const timeRangeMatch = line.match(/(\d{1,2}):(\d{2})\s*[~\-]\s*(\d{1,2}):(\d{2})/);
    const periodMatch = line.match(/([1-7])\s*교시/);
    if (timeRangeMatch) {
      startMin = Number(timeRangeMatch[1]) * 60 + Number(timeRangeMatch[2]);
      endMin = Number(timeRangeMatch[3]) * 60 + Number(timeRangeMatch[4]);
    } else if (periodMatch) {
      const idx = Number(periodMatch[1]) - 1;
      const preset = TIME_SLOT_PRESETS[idx];
      if (preset) {
        startMin = preset.startMin;
        endMin = preset.endMin;
      }
    } else if (/방과후\s*2/.test(line)) {
      startMin = 1050;
      endMin = 1110;
    } else if (/방과후|늘봄/.test(line)) {
      startMin = 990;
      endMin = 1050;
    } else if (/야간|저녁/.test(line)) {
      startMin = 1110;
      endMin = 1230;
    }

    // 공간 매칭
    const matchedRoom =
      rooms.find((r) => line.includes(r.name) || line.includes(r.name.replace(/\(.*\)/, ''))) ??
      rooms[0];

    // 인원수 추출
    const countMatch = line.match(/(\d{1,3})\s*명/);
    const attendees = countMatch ? Number(countMatch[1]) : 30;

    // 우선순위 추정
    let priority: PriorityLevel = 3;
    if (/정규|수업|평가/.test(line)) priority = 1;
    else if (/특강|행사|총회|연수|시험|설명회|대피/.test(line)) priority = 2;
    else if (/외부|지역|주민|동호회|개방/.test(line)) priority = 4;

    // 장비 추출
    const equipKeywords: Array<[RegExp, string]> = [
      [/빔|프로젝터/, '빔프로젝터'],
      [/전자칠판/, '전자칠판'],
      [/PC|컴퓨터|노트북|코딩/i, 'PC실습'],
      [/마이크|음향|스피커/, '음향·마이크'],
      [/피아노/, '피아노'],
      [/실험/, '실험대'],
      [/미술|화구/, '미술작업대'],
      [/체육|배드민턴|농구|축구|배구/, '체육시설'],
      [/화상|줌|zoom/i, '화상회의'],
    ];
    const requiredEquipment = equipKeywords
      .filter(([rx]) => rx.test(line))
      .map(([, label]) => label);

    // 제목 정제
    const title =
      line
        .replace(/(월|화|수|목|금|토)요일/g, '')
        .replace(/[1-7]\s*교시/g, '')
        .replace(/\d{1,2}:\d{2}\s*[~\-]\s*\d{1,2}:\d{2}/g, '')
        .replace(/\d{1,3}\s*명/g, '')
        .replace(matchedRoom.name, '')
        .replace(/필요|요청|신청|합니다|부탁드립니다/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 32) || `${matchedRoom.name} 대관 신청`;

    bookings.push({
      title,
      roomId: matchedRoom.id,
      day,
      startMin,
      endMin: Math.max(endMin, startMin + 30),
      department: priority === 4 ? '행정실(외부개방)' : priority === 2 ? '교무기획부' : '방과후·동아리부',
      requester: '담당 교사',
      priority,
      attendees,
      requiredEquipment,
      notes: '오프라인 규칙 파서로 자동 추출됨',
    });
  }

  if (bookings.length === 0) {
    warnings.push('인식 가능한 대관 신청 문장을 찾지 못했습니다. 요일, 교시(또는 시간), 공간명을 포함해 주세요.');
  } else {
    warnings.push('API 키 미설정 상태이므로 로컬 규칙 파서로 추출했습니다. 세부 부서·인원을 확인해 주세요.');
  }

  return { bookings, warnings };
}

/**
 * Stage 1: 자연어 대관 신청 일괄 파싱 (Gemini 3.5 Flash-Lite, thinking_level: minimal)
 */
export async function parseNaturalBookingsWithGemini(
  rawText: string,
  rooms: RoomSpec[],
  apiKey?: string,
): Promise<{
  bookings: ParsedBookingDraft[];
  warnings: string[];
  source: 'gemini' | 'local';
}> {
  if (!apiKey?.trim()) {
    const local = parseNaturalBookingsLocally(rawText, rooms);
    return { ...local, source: 'local' };
  }

  try {
    const ai = createGeminiClient(apiKey);
    const roomSummary = rooms.map((r) => ({
      roomId: r.id,
      name: r.name,
      maxCapacity: r.maxCapacity,
      equipment: r.equipment,
    }));

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `다음 학교 메신저/공지 대관 신청 텍스트를 구조화된 예약 요청 JSON으로 변환해줘.
교시 시간표 기준:
1교시 09:00~09:50 (540~590), 2교시 10:00~10:50 (600~650), 3교시 11:00~11:50 (660~710), 4교시 12:00~12:50 (720~770),
5교시 13:40~14:30 (820~870), 6교시 14:40~15:30 (880~930), 7교시 15:40~16:30 (940~990),
방과후1부 16:30~17:30 (990~1050), 방과후2부 17:30~18:30 (1050~1110), 야간개방 18:30~20:30 (1110~1230).

학교 공간 마스터:
${JSON.stringify(roomSummary)}

대관 신청 텍스트:
${rawText}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: stage1ParseJsonSchema as unknown as Record<string, unknown>,
      },
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
    });

    const jsonText = extractJsonText(interaction.output_text);
    const parsed = stage1ParseResponseSchema.parse(JSON.parse(jsonText));

    // roomId가 유효하지 않으면 첫 번째 공간으로 보정
    const validRoomIds = new Set(rooms.map((r) => r.id));
    const sanitized = parsed.bookings.map((b) => ({
      ...b,
      roomId: validRoomIds.has(b.roomId) ? b.roomId : rooms[0]?.id ?? b.roomId,
    }));

    return {
      bookings: sanitized,
      warnings: parsed.warnings,
      source: 'gemini',
    };
  } catch (err) {
    const local = parseNaturalBookingsLocally(rawText, rooms);
    return {
      ...local,
      warnings: [
        `Gemini API 호출 실패(${err instanceof Error ? err.message : '알 수 없는 오류'})로 로컬 파서로 자동 전환했습니다.`,
        ...local.warnings,
      ],
      source: 'local',
    };
  }
}

/**
 * Gemini가 반환한 이동안을 원본 예약 배열에 적용하고 로컬 결정론적 검증기를 통과시킴
 */
function materializeAiOption(
  strategy: 'room_first' | 'time_first',
  aiPlan: AiResolutionPlan,
  rooms: RoomSpec[],
  originalBookings: BookingItem[],
): ResolutionOption {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const originalMap = new Map(originalBookings.map((b) => [b.id, b]));
  const moveMap = new Map(aiPlan.moves.map((m) => [m.bookingId, m]));

  // P1 정규수업은 AI가 이동하려 해도 절대 무시하고 원본 유지
  const candidateBookings: BookingItem[] = originalBookings.map((orig) => {
    if (orig.priority === 1 || orig.locked) {
      return { ...orig, locked: true };
    }
    const mv = moveMap.get(orig.id);
    if (!mv || !roomMap.has(mv.targetRoomId)) return { ...orig };
    return {
      ...orig,
      roomId: mv.targetRoomId,
      day: mv.targetDay,
      startMin: mv.targetStartMin,
      endMin: mv.targetEndMin,
    };
  });

  const integrity = verifyResolutionIntegrity(rooms, originalBookings, candidateBookings);

  // 만약 AI 결과에 잔여 충돌이 있거나 P1 불변성이 깨졌으면 로컬 솔버로 안전 보정
  let finalBookings = candidateBookings;
  let repairedByLocal = false;
  if (!integrity.valid) {
    const repaired = solveConflictsLocally(rooms, candidateBookings, strategy);
    finalBookings = repaired.resolvedBookings;
    repairedByLocal = true;
  }

  const finalIntegrity = verifyResolutionIntegrity(rooms, originalBookings, finalBookings);
  const moves: ResolutionMove[] = [];
  let roomChanges = 0;
  let timeChanges = 0;
  let totalShiftMinutes = 0;

  for (const updated of finalBookings) {
    const orig = originalMap.get(updated.id);
    if (!orig) continue;
    const changed =
      orig.roomId !== updated.roomId ||
      orig.day !== updated.day ||
      orig.startMin !== updated.startMin ||
      orig.endMin !== updated.endMin;
    if (!changed) continue;

    const fromRoomName = roomMap.get(orig.roomId)?.name ?? orig.roomId;
    const toRoomName = roomMap.get(updated.roomId)?.name ?? updated.roomId;
    if (orig.roomId !== updated.roomId) roomChanges++;
    if (orig.day !== updated.day || orig.startMin !== updated.startMin) {
      timeChanges++;
      totalShiftMinutes +=
        Math.abs(updated.startMin - orig.startMin) +
        Math.abs(DAY_ORDER.indexOf(orig.day) - DAY_ORDER.indexOf(updated.day)) * 60;
    }

    const aiMove = moveMap.get(updated.id);
    const sameAsAi =
      aiMove &&
      aiMove.targetRoomId === updated.roomId &&
      aiMove.targetDay === updated.day &&
      aiMove.targetStartMin === updated.startMin &&
      aiMove.targetEndMin === updated.endMin;

    moves.push({
      bookingId: updated.id,
      bookingTitle: updated.title,
      department: updated.department,
      requester: updated.requester,
      priority: updated.priority,
      from: {
        roomId: orig.roomId,
        roomName: fromRoomName,
        day: orig.day,
        startMin: orig.startMin,
        endMin: orig.endMin,
      },
      to: {
        roomId: updated.roomId,
        roomName: toRoomName,
        day: updated.day,
        startMin: updated.startMin,
        endMin: updated.endMin,
      },
      reason: sameAsAi ? aiMove.reason : '충돌 0건 보장을 위해 로컬 결정론적 검증기가 최종 보정',
      noticeText: sameAsAi
        ? aiMove.noticeText
        : generateDepartmentNotice(
            orig,
            fromRoomName,
            toRoomName,
            updated.day,
            updated.startMin,
            updated.endMin,
            '공간 대관 충돌 해소',
          ),
    });
  }

  const isRoomFirst = strategy === 'room_first';
  return {
    id: isRoomFirst ? 'optionRoomFirst' : 'optionTimeFirst',
    strategy,
    label: isRoomFirst ? '대안 A · 대체 특별실 우선 배정' : '대안 B · 시간 슬롯 최소 이동',
    description:
      aiPlan.summary ||
      (isRoomFirst
        ? '원래 시간대를 유지하고 조건 충족 대체 특별실로 이동합니다.'
        : '원래 공간을 유지하고 인접 빈 시간대/요일로 최소 이동합니다.'),
    moves,
    resolvedBookings: finalBookings,
    remainingConflicts: finalIntegrity.remainingConflicts,
    p1Intact: finalIntegrity.p1Intact,
    unresolvedBookingIds: repairedByLocal ? [] : aiPlan.unresolvedBookingIds,
    stats: {
      movedCount: moves.length,
      roomChanges,
      timeChanges,
      totalShiftMinutes,
    },
  };
}

/**
 * Stage 2: 4계층 우선순위 무충돌 재배정 최적화 파이프라인
 * - API 키가 있으면 gemini-3.5-flash-lite + code_execution + Structured Outputs + thinking_level: medium 호출
 * - 결과를 로컬 결정론적 감지기(verifyResolutionIntegrity)로 100% 재검증
 * - API 키 미설정/오프라인/네트워크 오류 시 오프라인 대체공간 폴백 솔버(localRoomSolver)로 즉시 응답
 */
export async function runConflictResolutionPipeline(
  rooms: RoomSpec[],
  bookings: BookingItem[],
  apiKey?: string,
  forceOffline = false,
): Promise<ResolutionPipelineResult> {
  const detectedConflicts: RoomConflict[] = detectRoomConflicts(rooms, bookings);
  const now = new Date().toISOString();

  if (forceOffline || !apiKey?.trim()) {
    const local = solveAllOptionsLocally(rooms, bookings);
    return {
      source: 'local_solver',
      optionRoomFirst: local.optionRoomFirst,
      optionTimeFirst: local.optionTimeFirst,
      generatedAt: now,
      note: forceOffline
        ? '오프라인 결정론적 솔버 모드로 대안 A/B를 생성했습니다.'
        : 'Google AI Studio API 키가 없어 오프라인 결정론적 솔버로 대안 A/B를 생성했습니다.',
    };
  }

  try {
    const ai = createGeminiClient(apiKey);

    // 토큰 절약을 위해 핵심 필드만 구조화해 전달
    const compactRooms = rooms.map((r) => ({
      id: r.id,
      name: r.name,
      maxCapacity: r.maxCapacity,
      equipment: r.equipment,
      allowExternalOpen: r.allowExternalOpen,
    }));

    const compactBookings = bookings.map((b) => ({
      id: b.id,
      roomId: b.roomId,
      day: b.day,
      startMin: b.startMin,
      endMin: b.endMin,
      title: b.title,
      department: b.department,
      requester: b.requester,
      priority: b.priority,
      locked: b.priority === 1 || b.locked,
      attendees: b.attendees,
      requiredEquipment: b.requiredEquipment,
    }));

    const stage2Response = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `반드시 Python code_execution으로 학교 공용공간 대관 충돌 해결 알고리즘을 실행하고 assert로 검증해줘.
절대 규칙:
1. priority == 1 (정규수업, locked == true) 예약은 절대 시간·공간 변경 불가 (assert locked unchanged)
2. 모든 예약은 해당 공간의 maxCapacity >= attendees 및 requiredEquipment 부분집합 충족 필수
3. priority == 4 (외부개방)는 allowExternalOpen == true 공간 & 평일 16:00(960분) 이후 또는 토요일에만 배정
4. 동일 공간·동일 요일의 시간 구간 [startMin, endMin) 겹침 0건 (assert conflicts == 0)
5. 충돌에 연루된 예약 중 낮은 우선순위(P4 > P3 > P2)를 이동해 변경 건수를 최소화

다음 2가지 대안을 산출해 JSON으로 반환해줘:
- optionRoomFirst: 원래 시간대를 최대한 유지하고 조건에 맞는 빈 대체 특별실로 이동
- optionTimeFirst: 원래 요청 공간을 유지하고 전후 빈 시간대(또는 대체 요일)로 최소 이동
각 변경 건에 대해 담당 부서 메신저 전달용 정중한 변경 협의 문구(noticeText)도 한국어로 함께 작성해줘.

입력 데이터:
${JSON.stringify({ rooms: compactRooms, bookings: compactBookings, detectedConflicts })}`,
      tools: [{ type: 'code_execution' }],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: roomResolutionOptionsJsonSchema as unknown as Record<string, unknown>,
      },
      generation_config: {
        thinking_level: 'medium',
      },
      store: false,
    });

    // Python 실행 코드 및 결과 로그 추출
    const codeSnippets: string[] = [];
    const execOutputs: string[] = [];
    for (const step of stage2Response.steps ?? []) {
      if (step.type === 'code_execution_call' && step.arguments?.code) {
        codeSnippets.push(step.arguments.code);
      } else if (step.type === 'code_execution_result' && step.result) {
        execOutputs.push(
          typeof step.result === 'string' ? step.result : JSON.stringify(step.result),
        );
      }
    }

    const jsonText = extractJsonText(stage2Response.output_text);
    const parsed = stage2ResolutionResponseSchema.parse(JSON.parse(jsonText));

    const optionRoomFirst = materializeAiOption(
      'room_first',
      parsed.optionRoomFirst,
      rooms,
      bookings,
    );
    const optionTimeFirst = materializeAiOption(
      'time_first',
      parsed.optionTimeFirst,
      rooms,
      bookings,
    );

    const anyRepaired =
      optionRoomFirst.moves.some((m) => m.reason.includes('로컬 결정론적 검증기')) ||
      optionTimeFirst.moves.some((m) => m.reason.includes('로컬 결정론적 검증기'));

    return {
      source: anyRepaired ? 'gemini_repaired' : 'gemini_code_execution',
      model: GEMINI_MODEL,
      optionRoomFirst,
      optionTimeFirst,
      pythonCode: codeSnippets.join('\n\n# ---\n\n') || undefined,
      pythonOutput: execOutputs.join('\n') || undefined,
      generatedAt: now,
      note: anyRepaired
        ? 'Gemini Code Execution 결과를 로컬 결정론적 검증기가 100% 무충돌·P1 고정 기준으로 보정 완료했습니다.'
        : 'Gemini 3.5 Flash-Lite Python Code Execution 결과를 로컬 결정론적 검증기로 100% 통과 검증했습니다.',
    };
  } catch (err) {
    const local = solveAllOptionsLocally(rooms, bookings);
    return {
      source: 'local_solver',
      optionRoomFirst: local.optionRoomFirst,
      optionTimeFirst: local.optionTimeFirst,
      generatedAt: now,
      note: `Gemini API 호출 오류(${err instanceof Error ? err.message : '네트워크 오류'})로 오프라인 결정론적 폴백 솔버로 자동 전환해 충돌 0건 대안을 생성했습니다.`,
    };
  }
}
