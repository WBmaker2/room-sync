import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEMESTER_META,
  SAMPLE_BLOCKOUTS,
  SAMPLE_ROOMS,
  SAMPLE_SHARED_RESOURCES,
  createSampleBookings,
  createSampleRequests,
} from '../data/sampleSchoolData';
import { getActiveTimeSlots } from '../types/roomSync';
import {
  buildTeacherApplyPortalUrl,
  decodeApplyPortalPayload,
  decodeRequestTicket,
  encodeRequestTicket,
  extractRequestTicketsFromText,
} from '../services/collab/serverlessRequestCodec';
import {
  computeWorkspaceDiff,
  mergeWorkspaces,
} from '../services/collab/workspaceDiff';
import { findBestEmptySlots } from '../services/scheduler/emptySlotFinder';
import {
  buildWeeklyNoticeHwpx,
  buildWeeklyNoticeSummary,
} from '../services/export/weeklyNoticeHwpxBuilder';
import { HWPX_MIMETYPE } from '../services/export/roomSignHwpxBuilder';

describe('RoomSync v4.0 Zero-Backend Suite', () => {
  const sampleBookings = createSampleBookings();
  const sampleRequests = createSampleRequests();

  describe('Track 1: 무서버 교직원 신청 포털(#apply) & RSREQ 티켓 일괄 추출', () => {
    it('전체 공간·시정표·예약을 #apply URL로 압축 인코딩/복원한다', async () => {
      const url = await buildTeacherApplyPortalUrl(
        SAMPLE_ROOMS,
        sampleBookings,
        DEFAULT_SEMESTER_META,
        'https://wbmaker2.github.io/room-sync/',
      );
      expect(url).toContain('#apply=');
      const hash = url.slice(url.indexOf('#'));
      const decoded = await decodeApplyPortalPayload(hash);

      expect(decoded).not.toBeNull();
      expect(decoded!.semesterMeta.schoolName).toBe(DEFAULT_SEMESTER_META.schoolName);
      expect(decoded!.rooms.length).toBe(SAMPLE_ROOMS.length);
      expect(decoded!.bookings.length).toBe(sampleBookings.length);
      expect(decoded!.timeSlots.length).toBeGreaterThanOrEqual(7);
    });

    it('단일 신청서를 3가지 형식(메신저 문구, RSREQ 코드, #inbox-add URL)으로 생성하고 일괄 추출·중복 제거한다', () => {
      const t1 = encodeRequestTicket(
        {
          purpose: '프로젝트 발표회',
          booking: {
            roomId: 'ai-lab',
            day: 'thu',
            startMin: 880,
            endMin: 930,
            title: '2학년 융합 프로젝트 발표',
            department: '2학년부',
            requester: '김하늘',
            priority: 2,
            attendees: 30,
            requiredEquipment: [],
            recurrence: 'single_date',
            specificDate: '2026-09-17',
          },
        },
        {
          roomName: 'AI정보실',
          schoolName: '한빛중학교',
          baseUrl: 'https://wbmaker2.github.io/room-sync/',
        },
      );

      const t2 = encodeRequestTicket(
        {
          purpose: '동아리 연습',
          booking: {
            roomId: 'music-room',
            day: 'fri',
            startMin: 990,
            endMin: 1050,
            title: '오케스트라 합주',
            department: '예술체육부',
            requester: '박소연',
            priority: 3,
            attendees: 24,
            requiredEquipment: [],
            recurrence: 'weekly',
          },
        },
        {
          roomName: '음악실',
          baseUrl: 'https://wbmaker2.github.io/room-sync/',
        },
      );

      expect(t1.ticketCode.startsWith('RSREQ:v1:')).toBe(true);
      expect(t1.inboxUrl).toContain('#inbox-add=');
      expect(t1.messengerText).toContain(t1.ticketCode);
      expect(t1.messengerText).toContain(t1.inboxUrl);

      // 단일 디코딩 확인
      const decodedUrl = decodeRequestTicket(t1.inboxUrl);
      expect(decodedUrl?.draft.booking.title).toBe('2학년 융합 프로젝트 발표');
      expect(decodedUrl?.draft.booking.specificDate).toBe('2026-09-17');

      // 메신저 원문에 중복·손상 티켓이 섞여 있어도 정확히 2건만 추출
      const bulkChat = `
        김하늘 선생님: ${t1.messengerText}
        박소연 선생님: 안녕하세요! 접수 링크 보냅니다 ${t2.inboxUrl}
        (재전송) ${t1.ticketCode}
        손상된코드 RSREQ:v1:invalid_broken_payload_123456
      `;
      const extracted = extractRequestTicketsFromText(bulkChat);
      expect(extracted.tickets.length).toBe(2);
      expect(extracted.duplicateCount).toBe(1);
      expect(extracted.invalidCount).toBe(1);
    });
  });

  describe('Track 2: 스마트 JSON Diff & Merge (덮어쓰기 방지)', () => {
    it('추가·수정·삭제를 정확히 감지하고 비파괴 병합(merge_additive)을 수행한다', () => {
      const current = {
        rooms: SAMPLE_ROOMS,
        bookings: sampleBookings.slice(0, 10),
        requests: sampleRequests.slice(0, 1),
        semesterMeta: DEFAULT_SEMESTER_META,
      };

      const modifiedFirst = { ...current.bookings[0], title: '수정된 수업명', attendees: 34 };
      const addedNew = {
        ...current.bookings[0],
        id: 'bk-brand-new-999',
        title: '신규 외부 강사 특강',
        day: 'fri' as const,
        startMin: 940,
        endMin: 990,
      };

      const incoming = {
        rooms: SAMPLE_ROOMS,
        bookings: [modifiedFirst, ...current.bookings.slice(2), addedNew], // index 1 removed
        requests: [...sampleRequests],
        semesterMeta: DEFAULT_SEMESTER_META,
      };

      const diff = computeWorkspaceDiff(current, incoming);
      expect(diff.addedBookings.map((b) => b.id)).toEqual(['bk-brand-new-999']);
      expect(diff.modifiedBookings.length).toBe(1);
      expect(diff.modifiedBookings[0].changedFields).toContain('제목');
      expect(diff.removedBookings.length).toBe(1);

      const { merged, stats } = mergeWorkspaces(current, incoming, {
        mode: 'merge_additive',
      });
      expect(stats.added).toBe(1);
      expect(stats.removed).toBe(0);
      expect(merged.bookings.length).toBe(11); // 기존 10건 보존 + 신규 1건 추가
      expect(merged.bookings[0].title).toBe(current.bookings[0].title);
    });
  });

  describe('Track 3: 스마트 빈 공간 찾기 (EmptySlotFinder)', () => {
    it('정원·필수장비·외부개방 제한·공사통제를 모두 반영해 충돌 0건 빈 슬롯만 추천한다', () => {
      const timeSlots = getActiveTimeSlots(DEFAULT_SEMESTER_META);
      const recs = findBestEmptySlots({
        rooms: SAMPLE_ROOMS,
        bookings: sampleBookings,
        timeSlots,
        sharedResources: SAMPLE_SHARED_RESOURCES,
        blockouts: SAMPLE_BLOCKOUTS,
        activeWeekMonday: '2026-10-12', // 시청각실 공사 통제 주차
        query: {
          days: ['mon', 'tue', 'wed', 'thu', 'fri'],
          slotGroup: 'all',
          minCapacity: 30,
          requiredEquipment: ['빔프로젝터'],
          priority: 4, // 외부개방 허용 공간만
        },
        limit: 15,
      });

      expect(recs.length).toBeGreaterThan(0);
      for (const rec of recs) {
        expect(rec.room.maxCapacity).toBeGreaterThanOrEqual(30);
        expect(rec.room.equipment).toContain('빔프로젝터');
        expect(rec.room.allowExternalOpen).toBe(true);
        // 공사 통제 공간(av-hall)은 제외되어야 함
        expect(rec.room.id).not.toBe('av-hall');
      }
    });
  });

  describe('Track 4: 주간 대관 확정 안내문 (.hwpx & 메신저 공지)', () => {
    it('주간 안내문 텍스트와 OWPML 규격 .hwpx 바이너리를 정상 생성한다', async () => {
      const input = {
        rooms: SAMPLE_ROOMS,
        bookings: sampleBookings,
        blockouts: SAMPLE_BLOCKOUTS,
        semesterMeta: DEFAULT_SEMESTER_META,
        activeWeekMonday: null,
      };
      const summary = buildWeeklyNoticeSummary(input);
      expect(summary.messengerText).toContain('한빛중학교');
      expect(summary.messengerText).toContain('주요 학사 행사');

      const { bytes } = await buildWeeklyNoticeHwpx(input);
      const zip = await JSZip.loadAsync(bytes);
      const mime = await zip.file('mimetype')?.async('string');
      const sec0 = await zip.file('Contents/section0.xml')?.async('string');

      expect(mime).toBe(HWPX_MIMETYPE);
      expect(sec0).toContain('주간 특별실·강당 대관 확정 안내문');
      expect(sec0).toContain('한빛중학교');
    });
  });
});
