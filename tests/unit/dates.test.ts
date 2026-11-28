import { describe, expect, it } from 'vitest';
import { computeExpiry, addDays, ageOn, isValidISODate } from '@/lib/dates';

describe('membership expiry calculation', () => {
  it('ends the day before the same date n months later', () => {
    expect(computeExpiry('2026-12-01', 3, 'MONTHS')).toBe('2027-02-28');
    expect(computeExpiry('2026-01-15', 1, 'MONTHS')).toBe('2026-02-14');
    expect(computeExpiry('2026-03-10', 12, 'MONTHS')).toBe('2027-03-09');
  });
  it('clamps end-of-month starts to the last day of the target month', () => {
    expect(computeExpiry('2026-01-31', 1, 'MONTHS')).toBe('2026-02-28');
    expect(computeExpiry('2028-01-31', 1, 'MONTHS')).toBe('2028-02-29'); // leap year
    expect(computeExpiry('2026-03-31', 1, 'MONTHS')).toBe('2026-04-30');
    expect(computeExpiry('2026-08-31', 6, 'MONTHS')).toBe('2027-02-28');
  });
  it('handles leap-day starts for yearly plans', () => {
    expect(computeExpiry('2028-02-29', 1, 'YEARS')).toBe('2029-02-28');
    expect(computeExpiry('2028-02-29', 4, 'YEARS')).toBe('2032-02-28');
  });
  it('crosses year boundaries', () => {
    expect(computeExpiry('2026-11-15', 3, 'MONTHS')).toBe('2027-02-14');
    expect(computeExpiry('2026-12-31', 2, 'MONTHS')).toBe('2027-02-28');
  });
  it('supports day and week plans inclusively', () => {
    expect(computeExpiry('2026-02-25', 7, 'DAYS')).toBe('2026-03-03');
    expect(computeExpiry('2028-02-25', 7, 'DAYS')).toBe('2028-03-02');
    expect(computeExpiry('2026-01-01', 2, 'WEEKS')).toBe('2026-01-14');
  });
  it('rejects invalid input', () => {
    expect(() => computeExpiry('2026-02-30', 1, 'MONTHS')).toThrow();
    expect(() => computeExpiry('2026-02-01', 0, 'MONTHS')).toThrow();
    expect(isValidISODate('2027-02-29')).toBe(false);
    expect(isValidISODate('2028-02-29')).toBe(true);
  });
  it('computes ages and day offsets', () => {
    expect(ageOn('2010-06-15', '2026-06-14')).toBe(15);
    expect(ageOn('2010-06-15', '2026-06-15')).toBe(16);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
