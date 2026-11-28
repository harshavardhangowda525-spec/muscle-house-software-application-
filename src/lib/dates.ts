/** Calendar-date helpers working on "YYYY-MM-DD" strings (no time zones). */
export type DurationUnit = 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

export function parseISODate(s: string): { y: number; m: number; d: number } {
  const match = ISO.exec(s);
  if (!match) throw new Error('Invalid date');
  const y = +match[1], m = +match[2], d = +match[3];
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) throw new Error('Invalid date');
  return { y, m, d };
}

export function isValidISODate(s: string): boolean {
  try { parseISODate(s); return true; } catch { return false; }
}

export function toISO(y: number, m: number, d: number): string {
  return `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
}

export function addDays(s: string, n: number): string {
  const { y, m, d } = parseISODate(s);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Membership expiry (inclusive last day).
 *
 * Rule for month/year plans: the period ends the day before the same calendar day
 * `n` months later. When that day does not exist in the target month
 * (e.g. 31 Jan + 1 month, 29 Feb + 1 year), the membership ends on the last day of
 * the target month instead. This never gives the member less than the full
 * calendar months, and is applied identically everywhere.
 *
 * Day/week plans: start + (n days | n*7 days) − 1.
 */
export function computeExpiry(start: string, duration: number, unit: DurationUnit): string {
  if (!Number.isInteger(duration) || duration < 1) throw new Error('Invalid duration');
  if (unit === 'DAYS') return addDays(start, duration - 1);
  if (unit === 'WEEKS') return addDays(start, duration * 7 - 1);
  const months = unit === 'YEARS' ? duration * 12 : duration;
  const { y, m, d } = parseISODate(start);
  const total = (y * 12 + (m - 1)) + months;
  const ty = Math.floor(total / 12);
  const tm = (total % 12) + 1;
  const dim = daysInMonth(ty, tm);
  if (d > dim) return toISO(ty, tm, dim);
  return addDays(toISO(ty, tm, d), -1);
}

/** Today's date in the gym computer's local time zone. */
export function todayISO(now: Date = new Date()): string {
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function ageOn(dob: string, on: string): number {
  const a = parseISODate(dob), b = parseISODate(on);
  let age = b.y - a.y;
  if (b.m < a.m || (b.m === a.m && b.d < a.d)) age--;
  return age;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatDate(s: string | null | undefined): string {
  if (!s) return '—';
  try {
    const { y, m, d } = parseISODate(s);
    return `${d.toString().padStart(2, '0')} ${MONTHS[m - 1]} ${y}`;
  } catch { return s; }
}

export function formatDateTime(dt: Date | string | null | undefined): string {
  if (!dt) return '—';
  const x = typeof dt === 'string' ? new Date(dt) : dt;
  const h = x.getHours(), min = x.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${x.getDate().toString().padStart(2, '0')} ${MONTHS[x.getMonth()]} ${x.getFullYear()}, ${h12}:${min.toString().padStart(2, '0')} ${ampm}`;
}

export function durationLabel(n: number, unit: DurationUnit | string): string {
  const u = unit === 'DAYS' ? 'day' : unit === 'WEEKS' ? 'week' : unit === 'YEARS' ? 'year' : 'month';
  return `${n} ${u}${n === 1 ? '' : 's'}`;
}
