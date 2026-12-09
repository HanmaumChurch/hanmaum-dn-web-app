import { berlinToInstant, berlinWallTime, formatBerlinDateTime, parseTime } from './berlin-time';

describe('berlin-time', () => {
  describe('berlinToInstant', () => {
    it('uses UTC+1 in winter', () => {
      const r = berlinToInstant({ year: 2026, month: 12, day: 13, hour: 10, minute: 0 });
      expect(r.kind).toBe('ok');
      expect(r.kind === 'ok' && r.instant.toISOString()).toBe('2026-12-13T09:00:00.000Z');
    });

    it('uses UTC+2 in summer', () => {
      const r = berlinToInstant({ year: 2027, month: 7, day: 4, hour: 10, minute: 30 });
      expect(r.kind === 'ok' && r.instant.toISOString()).toBe('2027-07-04T08:30:00.000Z');
    });

    it('rejects the hour skipped when clocks go forward', () => {
      expect(berlinToInstant({ year: 2027, month: 3, day: 28, hour: 2, minute: 30 }).kind).toBe('gap');
    });

    it('rejects the hour that happens twice when clocks go back', () => {
      expect(berlinToInstant({ year: 2027, month: 10, day: 31, hour: 2, minute: 30 }).kind).toBe('ambiguous');
    });

    it('accepts the hours right around a switch', () => {
      const before = berlinToInstant({ year: 2027, month: 3, day: 28, hour: 1, minute: 59 });
      const after = berlinToInstant({ year: 2027, month: 3, day: 28, hour: 3, minute: 0 });
      expect(before.kind === 'ok' && before.instant.toISOString()).toBe('2027-03-28T00:59:00.000Z');
      expect(after.kind === 'ok' && after.instant.toISOString()).toBe('2027-03-28T01:00:00.000Z');
    });

    it('rejects a calendar date that does not exist', () => {
      expect(berlinToInstant({ year: 2027, month: 2, day: 30, hour: 10, minute: 0 }).kind).toBe('gap');
    });

    it('does not depend on the browser zone', () => {
      // Browser zone is whatever the test runner has; the result is fixed by Berlin rules.
      const r = berlinToInstant({ year: 2026, month: 12, day: 31, hour: 23, minute: 30 });
      expect(r.kind === 'ok' && r.instant.toISOString()).toBe('2026-12-31T22:30:00.000Z');
    });
  });

  it('berlinWallTime reads Berlin calendar parts', () => {
    expect(berlinWallTime(new Date('2027-07-04T22:30:00Z')))
      .toEqual({ year: 2027, month: 7, day: 5, hour: 0, minute: 30 });
  });

  describe('parseTime', () => {
    it('reads HH:mm and H:mm', () => {
      expect(parseTime('10:00')).toEqual({ hour: 10, minute: 0 });
      expect(parseTime(' 9:05 ')).toEqual({ hour: 9, minute: 5 });
      expect(parseTime('23:59')).toEqual({ hour: 23, minute: 59 });
    });

    it('reads digits without a colon', () => {
      expect(parseTime('1000')).toEqual({ hour: 10, minute: 0 });
      expect(parseTime('930')).toEqual({ hour: 9, minute: 30 });
    });

    it('rejects anything else', () => {
      for (const v of ['', '24:00', '10:60', '10', '10:0', 'ab:cd', '10:00:00', '2500', '1060']) {
        expect(parseTime(v)).withContext(v).toBeNull();
      }
    });
  });

  describe('formatBerlinDateTime', () => {
    it('formats in Berlin time with a Korean weekday', () => {
      expect(formatBerlinDateTime('2026-12-13T09:00:00Z', 'ko')).toBe('2026.12.13 (일) 10:00');
    });

    it('formats with an English weekday', () => {
      expect(formatBerlinDateTime('2027-07-04T08:30:00Z', 'en')).toBe('2027.07.04 (Sun) 10:30');
    });
  });
});
