import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEMESTER_META,
  SAMPLE_ROOMS,
  createSampleBookings,
} from '../data/sampleSchoolData';
import { buildRoomIcsCalendar } from '../services/export/roomIcsExporter';

describe('roomIcsExporter', () => {
  it('RFC 5545 규격(.ics) 캘린더를 CRLF 개행 및 75바이트 폴딩 규칙으로 생성한다', () => {
    const bookings = createSampleBookings();
    const { icsContent, fileName } = buildRoomIcsCalendar(
      SAMPLE_ROOMS,
      bookings,
      DEFAULT_SEMESTER_META,
      'ai-lab',
    );

    expect(fileName).toContain('AI정보실');
    expect(fileName.endsWith('.ics')).toBe(true);
    expect(icsContent).toContain('BEGIN:VCALENDAR\r\n');
    expect(icsContent).toContain('TZID:Asia/Seoul\r\n');
    expect(icsContent).toContain('RRULE:FREQ=WEEKLY;');
    expect(icsContent.endsWith('END:VCALENDAR\r\n')).toBe(true);

    const encoder = new TextEncoder();
    const lines = icsContent.split('\r\n').filter((l) => l.length > 0);
    for (const line of lines) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});
