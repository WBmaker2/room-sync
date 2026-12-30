import { z } from 'zod';

export const dayOfWeekSchema = z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
export const priorityLevelSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

// Stage 1: 자연어 대관 신청 일괄 파싱 검증기 (Zod)
export const parsedBookingDraftSchema = z.object({
  title: z.string().min(1),
  roomId: z.string().min(1),
  day: dayOfWeekSchema,
  startMin: z.number().int().min(420).max(1380),
  endMin: z.number().int().min(430).max(1410),
  department: z.string().min(1),
  requester: z.string().min(1),
  priority: priorityLevelSchema,
  attendees: z.number().int().min(1).max(2000),
  requiredEquipment: z.array(z.string()).default([]),
  notes: z.string().optional(),
});

export const stage1ParseResponseSchema = z.object({
  bookings: z.array(parsedBookingDraftSchema),
  warnings: z.array(z.string()).default([]),
});

export type ParsedBookingDraft = z.infer<typeof parsedBookingDraftSchema>;
export type Stage1ParseResponse = z.infer<typeof stage1ParseResponseSchema>;

// Stage 2: 무충돌 재배정 대안 A/B 응답 검증기 (Zod)
export const aiMoveItemSchema = z.object({
  bookingId: z.string().min(1),
  targetRoomId: z.string().min(1),
  targetDay: dayOfWeekSchema,
  targetStartMin: z.number().int().min(420).max(1380),
  targetEndMin: z.number().int().min(430).max(1410),
  reason: z.string().min(1),
  noticeText: z.string().min(1),
});

export const aiResolutionPlanSchema = z.object({
  summary: z.string(),
  moves: z.array(aiMoveItemSchema),
  unresolvedBookingIds: z.array(z.string()).default([]),
});

export const stage2ResolutionResponseSchema = z.object({
  optionRoomFirst: aiResolutionPlanSchema,
  optionTimeFirst: aiResolutionPlanSchema,
});

export type AiMoveItem = z.infer<typeof aiMoveItemSchema>;
export type AiResolutionPlan = z.infer<typeof aiResolutionPlanSchema>;
export type Stage2ResolutionResponse = z.infer<typeof stage2ResolutionResponseSchema>;

// Gemini Structured Output JSON Schemas (Draft-07 compatible for response_format.schema)
export const stage1ParseJsonSchema = {
  type: 'object',
  properties: {
    bookings: {
      type: 'array',
      description: '자연어 대관 요청에서 추출된 구조화 예약 목록',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: '행사·수업·활동명' },
          roomId: { type: 'string', description: '제공된 공간 마스터 중 가장 적합한 roomId' },
          day: {
            type: 'string',
            enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
            description: '요일 코드',
          },
          startMin: {
            type: 'integer',
            description: '시작 시각 (자정 기준 분, 예: 09:00=540, 14:40=880)',
          },
          endMin: {
            type: 'integer',
            description: '종료 시각 (자정 기준 분, 예: 15:30=930)',
          },
          department: { type: 'string', description: '요청 부서명' },
          requester: { type: 'string', description: '담당 교사 또는 신청자명' },
          priority: {
            type: 'integer',
            enum: [1, 2, 3, 4],
            description: '1=정규수업, 2=학사행사, 3=방과후/늘봄/동아리, 4=외부개방',
          },
          attendees: { type: 'integer', description: '예상 참여 인원수' },
          requiredEquipment: {
            type: 'array',
            items: { type: 'string' },
            description: '필수 장비 목록 (제공된 장비 태그 기준)',
          },
          notes: { type: 'string', description: '특이사항' },
        },
        required: [
          'title',
          'roomId',
          'day',
          'startMin',
          'endMin',
          'department',
          'requester',
          'priority',
          'attendees',
          'requiredEquipment',
        ],
      },
    },
    warnings: {
      type: 'array',
      items: { type: 'string' },
      description: '모호하거나 추정 보완한 항목에 대한 안내 메시지',
    },
  },
  required: ['bookings', 'warnings'],
} as const;

const aiResolutionOptionSchemaObj = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: '대안 전략 요약 설명' },
    moves: {
      type: 'array',
      description: '충돌 해소를 위해 공간 또는 시간이 변경되는 예약 항목 목록 (변경 없는 예약 및 P1 정규수업은 제외)',
      items: {
        type: 'object',
        properties: {
          bookingId: { type: 'string', description: '이동 대상 booking.id' },
          targetRoomId: { type: 'string', description: '재배정된 roomId' },
          targetDay: {
            type: 'string',
            enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
            description: '재배정된 요일 코드',
          },
          targetStartMin: { type: 'integer', description: '재배정된 시작 분' },
          targetEndMin: { type: 'integer', description: '재배정된 종료 분' },
          reason: { type: 'string', description: '변경 사유 한 줄 요약' },
          noticeText: {
            type: 'string',
            description: '해당 부서 메신저 전달용 정중한 변경 협의 안내 문구',
          },
        },
        required: [
          'bookingId',
          'targetRoomId',
          'targetDay',
          'targetStartMin',
          'targetEndMin',
          'reason',
          'noticeText',
        ],
      },
    },
    unresolvedBookingIds: {
      type: 'array',
      items: { type: 'string' },
      description: '물리적 슬롯 부족으로 이동 불가했던 예약 ID (가능하면 빈 배열)',
    },
  },
  required: ['summary', 'moves', 'unresolvedBookingIds'],
} as const;

export const roomResolutionOptionsJsonSchema = {
  type: 'object',
  properties: {
    optionRoomFirst: {
      ...aiResolutionOptionSchemaObj,
      description: '대안 A: 원래 시간대를 최대한 유지하고 조건에 맞는 빈 대체 특별실로 이동',
    },
    optionTimeFirst: {
      ...aiResolutionOptionSchemaObj,
      description: '대안 B: 원래 요청 공간을 유지하고 전후 빈 시간대 또는 대체 요일로 최소 이동',
    },
  },
  required: ['optionRoomFirst', 'optionTimeFirst'],
} as const;
