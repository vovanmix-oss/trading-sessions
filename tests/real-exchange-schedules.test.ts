import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getCalendar, listSupportedExchanges } from '../src/index.js';

describe('Real-World 2024-2027 Official Exchange Holiday & Settlement Corpus', () => {
  it('verifies HKEX Friday 2024-02-09 Lunar New Year Eve 12:00 HKT half-day (when LNY Day falls on Saturday)', () => {
    const hkex = getCalendar('XHKG');
    const lnyEve2024 = hkex.getSession('2024-02-09');
    assert.ok(lnyEve2024);
    assert.equal(lnyEve2024.isEarlyClose, true);
    assert.equal(lnyEve2024.closeLocal, '12:00');
    assert.equal(lnyEve2024.breakStartLocal, null); // no afternoon lunch break on 12:00 half-day
    assert.equal(lnyEve2024.tradingMinutes, 150);
    assert.equal(hkex.isSession('2024-02-12'), false);
    assert.equal(hkex.isSession('2024-02-13'), false);
  });

  it('verifies NYSE 2025-01-09 Jimmy Carter National Day of Mourning, 2026 holiday calendar, and DST UTC boundaries', () => {
    const nyse = getCalendar('XNYS');
    assert.equal(nyse.isSession('2025-01-09'), false);
    assert.match(nyse.holidayReason('2025-01-09') ?? '', /Carter/i);
    // Trade on Wed 2025-01-08 settles T+1 on Fri 2025-01-10 skipping Jan 9 closure!
    assert.equal(nyse.settlementDate('2025-01-08'), '2025-01-10');

    // July 4, 2026 is Saturday -> observed Friday July 3, 2026 (full closure, NOT early close!)
    assert.equal(nyse.isSession('2026-07-03'), false);
    assert.match(nyse.holidayReason('2026-07-03') ?? '', /Independence/i);

    // US DST transition: Friday 2026-03-06 (EST, UTC-5 -> 14:30Z..21:00Z) vs Monday 2026-03-09 (EDT, UTC-4 -> 13:30Z..20:00Z)
    const est = nyse.getSession('2026-03-06')!;
    const edt = nyse.getSession('2026-03-09')!;
    assert.equal(new Date(est.openUtcMs).toISOString(), '2026-03-06T14:30:00.000Z');
    assert.equal(new Date(edt.openUtcMs).toISOString(), '2026-03-09T13:30:00.000Z');
  });

  it('verifies TSE 2026 Silver Week Citizens Holiday (2026-09-22) and annual session counts across all 10 global MICs', () => {
    const tse = getCalendar('XTKS');
    assert.equal(tse.isSession('2026-09-21'), false); // Respect for the Aged Day
    assert.equal(tse.isSession('2026-09-22'), false); // Citizens' Holiday sandwich
    assert.equal(tse.isSession('2026-09-23'), false); // Autumnal Equinox Day

    for (const mic of listSupportedExchanges()) {
      const cal = getCalendar(mic);
      const sessions2026 = cal.sessionsInRange('2026-01-01', '2026-12-31');
      assert.ok(sessions2026.length >= 240 && sessions2026.length <= 256, `${mic} 2026 count=${sessions2026.length}`);
    }
  });
});
