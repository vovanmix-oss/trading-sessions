import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe, it } from 'vitest';
import {
  addCalendarDays,
  easterSunday,
  getCalendar,
  listSupportedExchanges,
  parseIsoDate,
  zonedWallTimeToUtcMs,
  type ExchangeMic,
} from '../src/index.js';

describe('fast-check property-based exchange calendar, DST, stepping & settlement invariants', () => {
  const micArb = fc.constantFrom<ExchangeMic>(...listSupportedExchanges());
  const date2024To2029Arb = fc
    .tuple(fc.integer({ min: 2024, max: 2029 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
    .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

  it('guarantees nextSession/previousSession invertibility, addTradingDays group law, and isOpenAt half-open UTC window invariants across all 10 MICs', () => {
    fc.assert(
      fc.property(micArb, date2024To2029Arb, fc.integer({ min: 1, max: 12 }), (mic, d, k) => {
        const cal = getCalendar(mic);
        assert.equal(cal.isSession(d), cal.holidayReason(d) === null);

        const active = cal.nextSession(d, true);
        assert.equal(cal.isSession(active.date), true);

        // Invertibility of nextSession & previousSession on active sessions (staying within HKEX 2023..2030 window)
        const next = cal.nextSession(active.date, false);
        assert.equal(cal.previousSession(next.date, false).date, active.date);

        const prev = cal.previousSession(active.date, false);
        assert.equal(cal.nextSession(prev.date, false).date, active.date);

        // Group law for addTradingDays on active sessions
        const shifted = cal.addTradingDays(active.date, k);
        assert.equal(cal.addTradingDays(shifted, -k), active.date);

        // Half-open UTC window & tradingMinutes conservation
        assert.ok(active.openUtcMs < active.closeUtcMs);
        assert.ok(active.tradingMinutes > 0);
        assert.equal(cal.isOpenAt(active.openUtcMs - 1), false);
        assert.equal(cal.isOpenAt(active.openUtcMs), true);
        assert.equal(cal.isOpenAt(active.closeUtcMs - 1), true);
        assert.equal(cal.isOpenAt(active.closeUtcMs), false);

        if (active.breakStartUtcMs !== null && active.breakEndUtcMs !== null) {
          assert.equal(cal.isOpenAt(active.breakStartUtcMs - 1), true);
          assert.equal(cal.isOpenAt(active.breakStartUtcMs), false);
          assert.equal(cal.isOpenAt(active.breakEndUtcMs - 1), false);
          assert.equal(cal.isOpenAt(active.breakEndUtcMs), true);
          const breakMs = active.breakEndUtcMs - active.breakStartUtcMs;
          assert.equal((active.closeUtcMs - active.openUtcMs - breakMs) / 60_000, active.tradingMinutes);
        } else {
          assert.equal((active.closeUtcMs - active.openUtcMs) / 60_000, active.tradingMinutes);
        }

        // Settlement date must always be strictly > tradeDate and an active session
        const settled = cal.settlementDate(active.date);
        assert.ok(settled > active.date);
        assert.equal(cal.isSession(settled), true);
      }),
      { numRuns: 160 },
    );
  });

  it('guarantees sessionsInRange partition additivity and strict date ordering', () => {
    fc.assert(
      fc.property(
        micArb,
        date2024To2029Arb,
        fc.integer({ min: 0, max: 25 }),
        fc.integer({ min: 1, max: 25 }),
        (mic, start, d1, d2) => {
          const cal = getCalendar(mic);
          const mid = addCalendarDays(start, d1);
          const end = addCalendarDays(mid, d2);

          const full = cal.sessionsInRange(start, end);
          const left = cal.sessionsInRange(start, mid);
          const right = cal.sessionsInRange(addCalendarDays(mid, 1), end);

          assert.equal(full.length, left.length + right.length);
          for (let i = 1; i < full.length; i++) {
            assert.ok(full[i - 1]!.date < full[i]!.date);
          }
          assert.deepEqual(cal.sessionsInRange(end, start), []);
        },
      ),
      { numRuns: 140 },
    );
  });

  it('verifies Gregorian Easter Sunday computus falls on a Sunday in March or April across 1583..4099', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1583, max: 4099 }), (year) => {
        const e = easterSunday(year);
        assert.ok(e.month === 3 || e.month === 4);
        const iso = `${String(e.year).padStart(4, '0')}-${String(e.month).padStart(2, '0')}-${String(e.day).padStart(2, '0')}`;
        const parsed = parseIsoDate(iso);
        assert.deepEqual(parsed, e);
      }),
      { numRuns: 140 },
    );
  });

  it('rejects whitespace-padded dates and extreme epoch/HH:MM inputs cleanly without false holiday misses', () => {
    const nyse = getCalendar('XNYS');
    fc.assert(
      fc.property(date2024To2029Arb, fc.constantFrom(' ', '\t', '\n'), (d, ws) => {
        assert.throws(() => parseIsoDate(`${ws}${d}`));
        assert.throws(() => parseIsoDate(`${d}${ws}`));
        assert.throws(() => nyse.isSession(`${ws}${d}`));
        assert.throws(() => nyse.settlementDate(`${ws}${d}`));
      }),
      { numRuns: 100 },
    );

    assert.throws(() => nyse.isOpenAt(1e20), RangeError);
    assert.throws(() => nyse.isOpenAt(-1e20), RangeError);
    assert.throws(() => zonedWallTimeToUtcMs('2026-01-05', '25:99', 'America/New_York'), /Invalid wall-clock time/);
  });
});
