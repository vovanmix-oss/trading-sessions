import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'vitest';
import {
  addCalendarDays,
  easterSunday,
  formatIsoDate,
  getCalendar,
  lastWeekdayOfMonth,
  nthWeekdayOfMonth,
  parseIsoDate,
  utcMsToLocalDateAndTime,
  zonedWallTimeToUtcMs,
} from '../src/index.js';
import { isDirect, runCli } from '../src/cli.js';

describe('PR Review B regression suite for trading-sessions', () => {
  it('matches official HKEX 2027 Circular CT/077/26 (13 weekday holidays, 3 half-days; 2027-05-03 & 2027-12-28 OPEN) and 2023 Circular CT/058/22 (0 half-days)', () => {
    const hkex = getCalendar('XHKG');

    // Saturday statutory holidays in Hong Kong (Cap. 149) do NOT close Monday!
    assert.equal(hkex.isSession('2027-05-03'), true); // Sat May 1 Labour Day -> Mon May 3 OPEN
    assert.equal(hkex.isSession('2027-12-27'), false); // Sat Dec 25 + Sun Dec 26 -> Mon Dec 27 closed
    assert.equal(hkex.isSession('2027-12-28'), true); // Tue Dec 28 OPEN!
    assert.equal(hkex.isSession('2028-01-03'), true); // Sat Jan 1, 2028 -> Mon Jan 3 OPEN
    assert.equal(hkex.isSession('2028-07-03'), true); // Sat Jul 1, 2028 -> Mon Jul 3 OPEN

    // Count all 2027 weekday holidays and half-days on HKEX
    const weekdayHolidays2027: string[] = [];
    const halfDays2027: string[] = [];
    let cur = '2027-01-01';
    while (cur <= '2027-12-31') {
      const reason = hkex.holidayReason(cur);
      if (reason && reason !== 'Weekend') weekdayHolidays2027.push(cur);
      const s = hkex.getSession(cur);
      if (s?.isEarlyClose) halfDays2027.push(cur);
      cur = addCalendarDays(cur, 1);
    }
    assert.equal(weekdayHolidays2027.length, 13);
    assert.deepEqual(halfDays2027, ['2027-02-05', '2027-12-24', '2027-12-31']);

    // Official HKEX 2023 Circular CT/058/22: "There is no half-day trading day in Year 2023"
    const s2023 = hkex.sessionsInRange('2023-01-01', '2023-12-31');
    assert.equal(s2023.filter((s) => s.isEarlyClose).length, 0);
    assert.equal(hkex.isSession('2023-01-02'), false); // Sun Jan 1 -> Mon Jan 2 closed
    assert.equal(hkex.isSession('2023-07-03'), true); // Sat Jul 1 -> Mon Jul 3 OPEN!

    // Out-of-range lunar years throw RangeError rather than silently returning open LNY days
    assert.throws(() => hkex.isSession('2022-02-01'), RangeError);
    assert.throws(() => hkex.isSession('2031-01-29'), RangeError);
  });

  it('keeps XETRA (XETR) open on Oct 3 German Unity Day and closes CME (XCME) at 12:15 CT on US early-close days', () => {
    const xetra = getCalendar('XETR');
    assert.equal(xetra.isSession('2025-10-03'), true); // Friday Oct 3, 2025 -> OPEN on XETRA!
    assert.equal(xetra.isSession('2026-12-24'), false); // Closed Dec 24
    assert.equal(xetra.isSession('2026-12-31'), false); // Closed Dec 31

    const euronext = getCalendar('EURONEXT');
    assert.equal(euronext.getSession('2026-12-24')?.closeLocal, '14:05');
    assert.equal(euronext.getSession('2026-12-31')?.closeLocal, '14:05');

    const cme = getCalendar('XCME');
    const bfCme = cme.getSession('2026-11-27');
    assert.ok(bfCme);
    assert.equal(bfCme.isEarlyClose, true);
    assert.equal(bfCme.openLocal, '08:30');
    assert.equal(bfCme.closeLocal, '12:15'); // 12:15 America/Chicago (13:15 ET)
    assert.equal(bfCme.tradingMinutes, 225);
    assert.equal(new Date(bfCme.closeUtcMs).toISOString(), '2026-11-27T18:15:00.000Z');
  });

  it('handles TSE 2020-2021 Olympic holiday shifts, 1980..2099 bounds, year-4099 sessionsInRange boundary, and DST spring-forward gap', () => {
    const tse = getCalendar('JPX');
    assert.equal(tse.isSession('2020-07-23'), false); // Olympic Marine Day
    assert.equal(tse.isSession('2020-07-24'), false); // Olympic Sports Day
    assert.equal(tse.isSession('2021-07-22'), false);
    assert.equal(tse.isSession('2021-07-23'), false);
    assert.throws(() => tse.isSession('1979-03-21'), RangeError);
    assert.throws(() => tse.isSession('2100-03-21'), RangeError);

    // Nonexistent spring-forward wall time (2026-03-08 02:30 America/New_York) resolves deterministically forward to 07:30Z (03:30 EDT)
    const springGapMs = zonedWallTimeToUtcMs('2026-03-08', '02:30', 'America/New_York');
    assert.equal(new Date(springGapMs).toISOString(), '2026-03-08T07:30:00.000Z');
    assert.deepEqual(utcMsToLocalDateAndTime(springGapMs, 'America/New_York'), {
      date: '2026-03-08',
      time: '03:30',
    });

    // Date & calendar utility bounds
    assert.deepEqual(parseIsoDate('0050-01-05'), { year: 50, month: 1, day: 5 });
    assert.throws(() => parseIsoDate('0000-01-01'), RangeError);
    assert.throws(() => formatIsoDate(10000, 1, 1), RangeError);
    assert.throws(() => addCalendarDays('9999-12-31', 1), RangeError);
    assert.throws(() => easterSunday(1582), RangeError);
    assert.throws(() => nthWeekdayOfMonth(2026, 13, 1, 1), RangeError);
    assert.throws(() => nthWeekdayOfMonth(2026, 1, 7, 1), RangeError);
    assert.throws(() => nthWeekdayOfMonth(2026, 1, 1, 6), RangeError);
    assert.throws(() => nthWeekdayOfMonth(2026, 2, 1, 5), RangeError); // Feb 2026 has only 4 Mondays
    assert.throws(() => lastWeekdayOfMonth(2026, 0, 1), RangeError);
    assert.throws(() => lastWeekdayOfMonth(2026, 5, -1), RangeError);

    const nyse = getCalendar('XNYS');
    assert.equal(nyse.addTradingDays('2026-01-03', 0), '2026-01-05'); // Sat + 0 -> next active session Mon
    assert.equal(nyse.addTradingDays('2026-01-05', 0), '2026-01-05');
    assert.throws(() => nyse.addTradingDays('2026-01-05', 50_000), RangeError);
    assert.throws(() => nyse.settlementDate('2026-01-03'), /not an active session/);
    assert.throws(() => getCalendar('__proto__'), /Unsupported exchange/);

    // Year-4099 end boundary in sessionsInRange terminates cleanly without stepping out of range
    const endRange = nyse.sessionsInRange('4099-12-29', '4099-12-31');
    assert.ok(Array.isArray(endRange));
  });

  it('exercises CLI human-readable vs --json modes, flag validation (exit 2), default stdio, and CJS require()', () => {
    const runCap = (args: string[]) => {
      let out = '';
      let err = '';
      const code = runCli(args, {
        stdout: (s) => {
          out += s;
        },
        stderr: (s) => {
          err += s;
        },
      });
      return { code, out, err };
    };

    assert.equal(runCap(['--help']).code, 0);
    assert.equal(JSON.parse(runCap(['--help', '--json']).out).ok, true);

    // Human-readable outputs
    assert.match(runCap(['list']).out, /Supported exchanges \(10\)/);
    assert.match(runCap(['session', 'XNYS', '2026-11-27']).out, /Early Close: Day after Thanksgiving/);
    assert.match(runCap(['session', 'XNYS', '2026-12-25']).out, /CLOSED \(Christmas Day\)/);
    assert.match(runCap(['range', 'XNYS', '2026-11-25', '2026-11-27']).out, /2 trading session/);
    assert.match(runCap(['settle', 'XNYS', '2024-05-28']).out, /settles 2024-05-29/);

    // JSON outputs
    assert.equal(JSON.parse(runCap(['list', '--json']).out).length, 10);
    assert.equal(JSON.parse(runCap(['session', 'XNYS', '2026-12-25', '--json']).out).isOpen, false);
    assert.equal(JSON.parse(runCap(['range', 'XNYS', '2026-11-25', '2026-11-27', '--json']).out).length, 2);
    assert.equal(JSON.parse(runCap(['settle', 'XNYS', '2024-05-28', '--json']).out).settlementDate, '2024-05-29');

    // Error paths (exit 2, structured JSON on stdout when --json is set)
    for (const bad of [
      ['list', '--bogus', '--json'],
      ['list', 'extra'],
      ['--json'],
      ['session', 'XNYS'],
      ['range', 'XNYS', '2026-01-01'],
      ['settle', 'XNYS'],
      ['unknown-subcmd', '--json'],
      ['session', 'BADMIC', '2026-01-05', '--json'],
    ]) {
      const r = runCap(bad);
      assert.equal(r.code, 2, `Expected exit 2 for ${JSON.stringify(bad)}`);
      if (bad.includes('--json')) {
        const j = JSON.parse(r.out);
        assert.equal(j.ok, false);
        assert.equal(j.exitCode, 2);
      }
    }

    assert.equal(isDirect(import.meta.url, undefined), false);
    assert.equal(isDirect(import.meta.url, '/nonexistent/ts-cli.js'), false);

    const req = createRequire(import.meta.url);
    const cjs = req('../dist/index.cjs');
    assert.equal(typeof cjs.getCalendar, 'function');
    assert.equal(cjs.listSupportedExchanges().length, 10);
  });
});
