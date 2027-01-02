export interface YMD {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HHMM_RE = /^(?:[01]\d|2[0-3]):([0-5]\d)$/;

function makeUtcDate(year: number, monthIndex: number, day: number): Date {
  const dt = new Date(0);
  dt.setUTCFullYear(year, monthIndex, day);
  dt.setUTCHours(0, 0, 0, 0);
  return dt;
}

export function parseIsoDate(dateStr: string): YMD {
  if (typeof dateStr !== 'string') {
    throw new Error(`Invalid ISO date '${String(dateStr)}' (expected YYYY-MM-DD)`);
  }
  const m = ISO_DATE_RE.exec(dateStr);
  if (!m) {
    throw new Error(`Invalid ISO date '${dateStr}' (expected strict YYYY-MM-DD)`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1) {
    throw new RangeError(`Out-of-range calendar year in '${dateStr}' (expected 0001..9999)`);
  }
  const dt = makeUtcDate(year, month - 1, day);
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    throw new Error(`Out-of-range calendar date '${dateStr}'`);
  }
  return { year, month, day };
}

export function formatIsoDate(year: number, month: number, day: number): string {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new RangeError(`Year out of 4-digit ISO range (0001..9999): ${year}`);
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function dayOfWeek(year: number, month: number, day: number): number {
  return makeUtcDate(year, month - 1, day).getUTCDay(); // 0=Sun..6=Sat
}

export function addCalendarDays(dateStr: string, deltaDays: number): string {
  if (!Number.isInteger(deltaDays)) {
    throw new RangeError(`deltaDays must be an integer, got ${deltaDays}`);
  }
  const { year, month, day } = parseIsoDate(dateStr);
  const dt = makeUtcDate(year, month - 1, day + deltaDays);
  const outYear = dt.getUTCFullYear();
  if (outYear < 1 || outYear > 9999) {
    throw new RangeError(`Resulting calendar year ${outYear} is outside 4-digit ISO range 0001..9999`);
  }
  return formatIsoDate(outYear, dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Anonymous Gregorian computus for Easter Sunday (1583..4099).
 */
export function easterSunday(year: number): YMD {
  if (!Number.isInteger(year) || year < 1583 || year > 4099) {
    throw new RangeError(`easterSunday requires an integer Gregorian year in 1583..4099, got ${year}`);
  }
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
 * Nth weekday of month (n in 1..5, weekday in 0..6, e.g. 3rd Monday: n=3, weekday=1).
 */
export function nthWeekdayOfMonth(year: number, month: number, weekday: number, n: number): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`month must be 1..12, got ${month}`);
  }
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    throw new RangeError(`weekday must be 0..6, got ${weekday}`);
  }
  if (!Number.isInteger(n) || n < 1 || n > 5) {
    throw new RangeError(`nth occurrence must be 1..5, got ${n}`);
  }
  const firstDow = dayOfWeek(year, month, 1);
  const offset = (weekday - firstDow + 7) % 7;
  const day = 1 + offset + (n - 1) * 7;
  const maxDay = makeUtcDate(year, month, 0).getUTCDate();
  if (day > maxDay) {
    throw new RangeError(`No ${n}th weekday=${weekday} exists in ${year}-${String(month).padStart(2, '0')}`);
  }
  return formatIsoDate(year, month, day);
}

/**
 * Last weekday of month (e.g. Last Monday of May: weekday=1).
 */
export function lastWeekdayOfMonth(year: number, month: number, weekday: number): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`month must be 1..12, got ${month}`);
  }
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    throw new RangeError(`weekday must be 0..6, got ${weekday}`);
  }
  const lastDay = makeUtcDate(year, month, 0).getUTCDate();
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
  let y = 0,
    m = 0,
    d = 0,
    hh = 0,
    mm = 0,
    ss = 0;
  for (const p of parts) {
    if (p.type === 'year') y = Number(p.value);
    else if (p.type === 'month') m = Number(p.value);
    else if (p.type === 'day') d = Number(p.value);
    else if (p.type === 'hour') hh = Number(p.value) % 24;
    else if (p.type === 'minute') mm = Number(p.value);
    else if (p.type === 'second') ss = Number(p.value);
  }
  const dt = makeUtcDate(y, m - 1, d);
  dt.setUTCHours(hh, mm, ss, 0);
  return dt.getTime();
}

/**
 * Converts a local wall-clock date ("YYYY-MM-DD") and time ("HH:MM") in an IANA timezone
 * into an exact UTC epoch timestamp in milliseconds across any historical DST offset.
 * Nonexistent spring-forward gap times disambiguate deterministically forward (TC39 Temporal 'compatible').
 */
export function zonedWallTimeToUtcMs(dateStr: string, hhmm: string, timeZone: string): number {
  const { year, month, day } = parseIsoDate(dateStr);
  if (typeof hhmm !== 'string' || !HHMM_RE.test(hhmm)) {
    throw new Error(`Invalid wall-clock time '${String(hhmm)}' (expected strict HH:MM in 00:00..23:59)`);
  }
  const [hStr, mStr] = hhmm.split(':');
  const hour = Number(hStr);
  const minute = Number(mStr);
  const targetDt = makeUtcDate(year, month - 1, day);
  targetDt.setUTCHours(hour, minute, 0, 0);
  const targetAsUtc = targetDt.getTime();

  const rep0 = localTimestampAsUtcMs(timeZone, targetAsUtc);
  const guess1 = targetAsUtc + (targetAsUtc - rep0);
  const rep1 = localTimestampAsUtcMs(timeZone, guess1);
  if (rep1 === targetAsUtc) return guess1;

  const guess2 = guess1 + (targetAsUtc - rep1);
  const rep2 = localTimestampAsUtcMs(timeZone, guess2);
  if (rep2 === targetAsUtc) return guess2;

  // Nonexistent spring-forward DST gap: disambiguate forward using the pre-transition offset
  return Math.max(guess1, guess2);
}

export const MAX_VALID_DATE_UTC_MS = 8_640_000_000_000_000;

export function utcMsToLocalDateAndTime(utcMs: number, timeZone: string): { date: string; time: string } {
  if (!Number.isFinite(utcMs) || Math.abs(utcMs) > MAX_VALID_DATE_UTC_MS) {
    throw new RangeError(`utcMs must be a valid Date epoch timestamp within ±8.64e15, got ${utcMs}`);
  }
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs));
  let y = '',
    m = '',
    d = '',
    hh = '',
    mm = '';
  for (const p of parts) {
    if (p.type === 'year') y = p.value.padStart(4, '0');
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
    else if (p.type === 'hour') hh = String(Number(p.value) % 24).padStart(2, '0');
    else if (p.type === 'minute') mm = p.value;
  }
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}
