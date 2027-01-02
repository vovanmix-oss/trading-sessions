import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  HKEX_SUPPORTED_YEAR_RANGE,
  getCalendar,
  listSupportedExchanges,
  zonedWallTimeToUtcMs,
} from '../src/index.js';
import { runCli } from '../src/cli.js';

describe('trading-sessions flagship deepening: Multi-Phase Extended/Overnight Sessions & 14 Global MICs', () => {
  it('models US equity pre-market, regular, dynamic early-close after-hours, and holiday-aware 24h overnight ATS', () => {
    const nyse = getCalendar('XNYS');

    // Standard Tuesday 2026-06-09 (EDT): 04:00-09:30 pre, 09:30-16:00 reg, 16:00-20:00 ah, 20:00-04:00(+1d) overnight
    const tue = nyse.getSessionSchedule('2026-06-09');
    expect(tue.isOpen).toBe(true);
    expect(tue.preMarket?.startLocal).toBe('04:00');
    expect(tue.preMarket?.endLocal).toBe('09:30');
    expect(tue.afterHours?.startLocal).toBe('16:00');
    expect(tue.afterHours?.endLocal).toBe('20:00');
    expect(tue.overnightAts?.startLocal).toBe('20:00');
    expect(tue.overnightAts?.endLocal).toBe('04:00');
    expect(tue.overnightAts?.nextSessionDate).toBe('2026-06-10');

    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '03:59', 'America/New_York'))).toBe('overnight_ats');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '04:00', 'America/New_York'))).toBe('pre_market');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '09:30', 'America/New_York'))).toBe('regular');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '16:00', 'America/New_York'))).toBe('after_hours');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '20:00', 'America/New_York'))).toBe('overnight_ats');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-10', '01:45', 'America/New_York'))).toBe('overnight_ats');

    // Black Friday 2026-11-27: regular closes 13:00 ET, after-hours shifts to 13:00-17:00 ET, no Friday-night overnight ATS!
    const bf = nyse.getSessionSchedule('2026-11-27');
    expect(bf.regular?.closeLocal).toBe('13:00');
    expect(bf.afterHours?.startLocal).toBe('13:00');
    expect(bf.afterHours?.endLocal).toBe('17:00');
    expect(bf.overnightAts).toBeNull();
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-11-27', '15:30', 'America/New_York'))).toBe('after_hours');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-11-27', '17:00', 'America/New_York'))).toBe('closed');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-11-27', '21:00', 'America/New_York'))).toBe('closed');

    // Wednesday night before Thanksgiving (2026-11-25) has NO overnight ATS because Thursday is closed;
    // Thanksgiving Thursday night (2026-11-26 20:00 ET) HAS overnight ATS leading into Black Friday 04:00 ET!
    expect(nyse.getSessionSchedule('2026-11-25').overnightAts).toBeNull();
    expect(nyse.getSessionSchedule('2026-11-26').overnightAts?.nextSessionDate).toBe('2026-11-27');
    expect(nyse.getPhaseAt(zonedWallTimeToUtcMs('2026-11-26', '21:15', 'America/New_York'))).toBe('overnight_ats');

    // Sunday night before open Monday vs Sunday night before MLK Monday holiday (2026-01-18 -> 2026-01-19 MLK Day)
    expect(nyse.getSessionSchedule('2026-01-18').overnightAts).toBeNull();
    expect(nyse.getSessionSchedule('2026-01-25').overnightAts?.nextSessionDate).toBe('2026-01-26');
  });

  it('verifies HKEX 2010..2030 expansion and XASX, XKRX, XSES, XNSE holiday, lunch-break & settlement rules', () => {
    expect(HKEX_SUPPORTED_YEAR_RANGE).toEqual([2010, 2030]);
    expect(listSupportedExchanges()).toHaveLength(14);

    const hkex = getCalendar('HKEX');
    expect(hkex.isSession('2015-09-03')).toBe(false); // 70th Anniversary Victory Day special HKEX closure
    expect(hkex.isSession('2022-02-01')).toBe(false); // 2022 LNY Day 1
    expect(hkex.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '12:30', 'Asia/Hong_Kong'))).toBe('lunch_break');

    // XASX (Sydney): ANZAC Day Sat 2026-04-25 does NOT close Mon 2026-04-27; Wed 2025-04-25 IS closed; Queen mourning 2022-09-22 closed
    const asx = getCalendar('ASX');
    expect(asx.isSession('2025-04-25')).toBe(false);
    expect(asx.isSession('2026-04-27')).toBe(true);
    expect(asx.isSession('2022-09-22')).toBe(false);
    expect(asx.getSession('2026-12-24')?.closeLocal).toBe('14:10');
    expect(asx.settlementDate('2016-03-04')).toBe('2016-03-09'); // T+3 before 2016-03-07
    expect(asx.settlementDate('2016-03-07')).toBe('2016-03-09'); // T+2 on/after 2016-03-07

    // XKRX (Korea): year-end last business day closed, pre-2016-08-01 15:00 close vs 15:30 close, pre/after-hours
    const krx = getCalendar('KOSPI');
    expect(krx.isSession('2026-12-31')).toBe(false);
    expect(krx.isSession('2022-12-30')).toBe(false); // Dec 31, 2022 was Sat -> Fri Dec 30 year-end close!
    expect(krx.getSession('2016-07-29')?.closeLocal).toBe('15:00');
    expect(krx.getSession('2016-08-01')?.closeLocal).toBe('15:30');
    expect(krx.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '08:30', 'Asia/Seoul'))).toBe('pre_market');
    expect(krx.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '16:30', 'Asia/Seoul'))).toBe('after_hours');
    expect(() => krx.isSession('2009-05-01')).toThrow(RangeError);

    // XSES (Singapore): 12:00-13:00 lunch break, 12:00 LNY Eve early close, T+3 -> T+2 on 2018-12-10
    const sgx = getCalendar('SGX');
    expect(sgx.isSession('2026-02-17')).toBe(false);
    expect(sgx.getSession('2026-02-16')?.closeLocal).toBe('12:00'); // LNY Eve half-day (no lunch break!)
    expect(sgx.getSession('2026-02-16')?.breakStartLocal).toBeNull();
    expect(sgx.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '12:15', 'Asia/Singapore'))).toBe('lunch_break');
    expect(sgx.settlementDate('2018-12-07')).toBe('2018-12-12'); // T+3
    expect(sgx.settlementDate('2018-12-10')).toBe('2018-12-12'); // T+2
    expect(() => sgx.isSession('2031-01-05')).toThrow(RangeError);

    // XNSE (India): 09:00-09:15 pre-open, 09:15-15:30 regular, weekend Aug 15 not shifted, T+2 -> T+1 on 2023-01-27
    const nse = getCalendar('NSE');
    expect(nse.isSession('2026-01-26')).toBe(false); // Republic Day Monday
    expect(nse.isSession('2026-08-17')).toBe(true); // Aug 15, 2026 is Saturday -> Monday Aug 17 OPEN
    expect(nse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '09:05', 'Asia/Kolkata'))).toBe('pre_market');
    expect(nse.getPhaseAt(zonedWallTimeToUtcMs('2026-06-09', '09:20', 'Asia/Kolkata'))).toBe('regular');
    expect(nse.settlementDate('2023-01-25')).toBe('2023-01-30'); // T+2 across Jan 26 Republic Day
    expect(nse.settlementDate('2023-01-27')).toBe('2023-01-30'); // T+1 on/after 2023-01-27
    expect(() => nse.isSession('2008-01-26')).toThrow(RangeError);

    // CBOE & TSX extended-hours early-close suppression
    const cboe = getCalendar('XCBO');
    expect(cboe.getSessionSchedule('2026-06-09').afterHours?.endLocal).toBe('16:15');
    expect(cboe.getSessionSchedule('2026-11-27').afterHours).toBeNull();
    const tsx = getCalendar('XTSE');
    expect(tsx.getSessionSchedule('2026-06-09').afterHours?.endLocal).toBe('17:00');
    expect(tsx.getSessionSchedule('2026-12-24').afterHours).toBeNull();
  });

  it('maintains annual weekday-session count invariants (238..258 trading days/yr) across all 14 MICs for 2015..2029', () => {
    for (const mic of listSupportedExchanges()) {
      const cal = getCalendar(mic);
      for (const year of [2015, 2020, 2024, 2026, 2029]) {
        const sessions = cal.sessionsInRange(`${year}-01-01`, `${year}-12-31`);
        assert.ok(
          sessions.length >= 238 && sessions.length <= 258,
          `${mic} ${year} had unexpected session count ${sessions.length}`,
        );
      }
    }
  });

  it('guarantees non-overlapping ordered UTC windows in getSessionSchedule across fuzzed dates', () => {
    const micArb = fc.constantFrom(...listSupportedExchanges());
    const dateArb = fc
      .tuple(fc.integer({ min: 2012, max: 2029 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
      .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

    fc.assert(
      fc.property(micArb, dateArb, (mic, dt) => {
        const cal = getCalendar(mic);
        const s = cal.getSessionSchedule(dt);
        if (s.regular) {
          if (s.preMarket) {
            expect(s.preMarket.startUtcMs).toBeLessThan(s.preMarket.endUtcMs);
            expect(s.preMarket.endUtcMs).toBe(s.regular.openUtcMs);
            expect(cal.getPhaseAt(s.preMarket.startUtcMs)).toBe('pre_market');
          }
          if (s.afterHours) {
            expect(s.afterHours.startUtcMs).toBe(s.regular.closeUtcMs);
            expect(s.afterHours.endUtcMs).toBeGreaterThan(s.afterHours.startUtcMs);
            expect(cal.getPhaseAt(s.afterHours.startUtcMs)).toBe('after_hours');
          }
        }
        if (s.overnightAts) {
          expect(s.overnightAts.startUtcMs).toBeLessThan(s.overnightAts.endUtcMs);
          expect(cal.getPhaseAt(s.overnightAts.startUtcMs)).toBe('overnight_ats');
        }
      }),
      { numRuns: 120 },
    );
  });

  it('supports schedule and phase CLI subcommands in text and JSON modes', () => {
    const run = (args: string[]) => {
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

    expect(run(['schedule', 'XNYS', '2026-06-09']).out).toMatch(/pre=04:00-09:30.*overnight=20:00-04:00/);
    expect(run(['schedule', 'XNYS', '2026-12-25']).out).toMatch(/CLOSED \(Christmas Day\)/);
    expect(JSON.parse(run(['schedule', 'XNYS', '2026-11-27', '--json']).out).afterHours.endLocal).toBe('17:00');

    expect(run(['phase', 'XNAS', '2026-06-09T09:00:00Z']).out).toMatch(/pre_market/);
    const epochMs = String(Date.parse('2026-06-09T14:30:00Z'));
    expect(JSON.parse(run(['phase', 'XNAS', epochMs, '--json']).out).phase).toBe('regular');

    expect(run(['phase', 'XNAS', 'not-a-timestamp', '--json']).code).toBe(2);
    expect(run(['schedule', 'XNAS']).code).toBe(2);
    expect(run(['phase', 'XNAS']).code).toBe(2);
  });
});
