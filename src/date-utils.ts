export interface YMD {
  year: number;
  month: number; // 1..12
  day: number;   // 1..31
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(dateStr: string): YMD {
  const m = ISO_DATE_RE.exec(dateStr.trim());
  if (!m) {
    throw new Error(`Invalid ISO date '${dateStr}' (expected YYYY-MM-DD)`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    throw new Error(`Out-of-range calendar date '${dateStr}'`);
  }
  return { year, month, day };
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function dayOfWeek(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
}

export function addCalendarDays(dateStr: string, deltaDays: number): string {
  if (!Number.isInteger(deltaDays)) {
    throw new RangeError(`deltaDays must be an integer, got ${deltaDays}`);
  }
  const { year, month, day } = parseIsoDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Anonymous Gregorian computus for Easter Sunday (1583..4099).
 */
export function easterSunday(year: number): YMD {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

/**
 * Nth weekday of month (n >= 1, e.g. 3rd Monday: n=3, weekday=1).
 */
export function nthWeekdayOfMonth(year: number, month: number, weekday: number, n: number): string {
  const firstDow = dayOfWeek(year, month, 1);
  const offset = (weekday - firstDow + 7) % 7;
  const day = 1 + offset + (n - 1) * 7;
  return formatIsoDate(year, month, day);
}

/**
 * Last weekday of month (e.g. Last Monday of May: weekday=1).
 */
export function lastWeekdayOfMonth(year: number, month: number, weekday: number): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastDow = dayOfWeek(year, month, lastDay);
  const back = (lastDow - weekday + 7) % 7;
  return formatIsoDate(year, month, lastDay - back);
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = dtfCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    dtfCache.set(timeZone, fmt);
  }
  return fmt;
}

function localTimestampAsUtcMs(timeZone: string, utcMs: number): number {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs));
  let y = 0, m = 0, d = 0, hh = 0, mm = 0, ss = 0;
  for (const p of parts) {
    if (p.type === 'year') y = Number(p.value);
    else if (p.type === 'month') m = Number(p.value);
    else if (p.type === 'day') d = Number(p.value);
    else if (p.type === 'hour') hh = Number(p.value) % 24;
    else if (p.type === 'minute') mm = Number(p.value);
    else if (p.type === 'second') ss = Number(p.value);
  }
  return Date.UTC(y, m - 1, d, hh, mm, ss);
}

/**
 * Converts a local wall-clock date ("YYYY-MM-DD") and time ("HH:MM") in an IANA timezone
 * into an exact UTC epoch timestamp in milliseconds across any historical DST offset.
 */
export function zonedWallTimeToUtcMs(dateStr: string, hhmm: string, timeZone: string): number {
  const { year, month, day } = parseIsoDate(dateStr);
  const [hStr, mStr] = hhmm.split(':');
  const hour = Number(hStr);
  const minute = Number(mStr);
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);

  // Two-pass fixed-point iteration resolves DST transitions to exact UTC ms
  let guess = targetAsUtc;
  for (let i = 0; i < 3; i++) {
    const represented = localTimestampAsUtcMs(timeZone, guess);
    const diff = targetAsUtc - represented;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

export function utcMsToLocalDateAndTime(utcMs: number, timeZone: string): { date: string; time: string } {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs));
  let y = '', m = '', d = '', hh = '', mm = '';
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
    else if (p.type === 'hour') hh = String(Number(p.value) % 24).padStart(2, '0');
    else if (p.type === 'minute') mm = p.value;
  }
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}
