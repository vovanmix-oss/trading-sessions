import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getCalendar, listSupportedExchanges, zonedWallTimeToUtcMs } from '../src/index.js';

test('NYSE (XNYS): holidays, Juneteenth epoch, ad-hoc closures, Black Friday early close, and DST UTC timestamps', () => {
  const nyse = getCalendar('NYSE');
  assert.equal(nyse.mic, 'XNYS');

  // Juneteenth introduced in 2022 (open in 2021, closed in 2022+)
  assert.equal(nyse.isSession('2021-06-18'), true);
  assert.equal(nyse.isSession('2022-06-20'), false); // June 19, 2022 was Sunday -> Monday observed
  assert.equal(nyse.holidayReason('2022-06-20'), 'Juneteenth National Independence Day');

  // Historical ad-hoc closures
  assert.equal(nyse.isSession('2012-10-29'), false);
  assert.equal(nyse.holidayReason('2025-01-09'), 'National Day of Mourning (Jimmy Carter)');

  // 2026 Thanksgiving (Nov 26) closed, Black Friday (Nov 27) early close 13:00 EST (210 min)
  assert.equal(nyse.isSession('2026-11-26'), false);
  const bf = nyse.getSession('2026-11-27');
  assert.ok(bf);
  assert.equal(bf.isEarlyClose, true);
  assert.equal(bf.closeLocal, '13:00');
  assert.equal(bf.tradingMinutes, 210);
  // Nov 27 is EST (UTC-5): 09:30 -> 14:30 UTC, 13:00 -> 18:00 UTC
  assert.equal(new Date(bf.openUtcMs).toISOString(), '2026-11-27T14:30:00.000Z');
  assert.equal(new Date(bf.closeUtcMs).toISOString(), '2026-11-27T18:00:00.000Z');

  // Summer EDT (UTC-4): July 6, 2026 09:30 -> 13:30 UTC (Note: July 4, 2026 is Saturday -> July 3 Friday observed holiday!)
  assert.equal(nyse.isSession('2026-07-03'), false);
  const jul6 = nyse.getSession('2026-07-06');
  assert.ok(jul6);
  assert.equal(new Date(jul6.openUtcMs).toISOString(), '2026-07-06T13:30:00.000Z');
});

test('US & Canada May 2024 T+2 -> T+1 settlement transition double-settlement day', () => {
  const nyse = getCalendar('XNYS');
  // Friday May 24, 2024 was last US T+2 trade date; Monday May 27 was Memorial Day; settles Wednesday May 29!
  assert.equal(nyse.settlementDate('2024-05-24'), '2024-05-29');
  // Tuesday May 28, 2024 was first US T+1 trade date -> ALSO settles Wednesday May 29!
  assert.equal(nyse.settlementDate('2024-05-28'), '2024-05-29');

  // Canada TSX transitioned one day earlier on Monday May 27, 2024 (open because Memorial Day is US-only)
  const tsx = getCalendar('TSX');
  assert.equal(tsx.isSession('2024-05-27'), true);
  assert.equal(tsx.settlementDate('2024-05-27'), '2024-05-28');
});

test('Tokyo (XTKS) lunch break, Nov 5, 2024 15:00 -> 15:30 extension, and Citizens Holiday sandwich', () => {
  const tse = getCalendar('TSE');
  const before = tse.getSession('2024-11-01');
  assert.ok(before);
  assert.equal(before.closeLocal, '15:00');
  assert.equal(before.tradingMinutes, 300); // 6h gross - 1h lunch = 300m

  const after = tse.getSession('2024-11-05');
  assert.ok(after);
  assert.equal(after.closeLocal, '15:30');
  assert.equal(after.tradingMinutes, 330); // 6.5h gross - 1h lunch = 330m

  // Verify isOpenAt returns false during 11:30..12:30 JST lunch break
  const morningUtc = zonedWallTimeToUtcMs('2024-11-05', '10:15', 'Asia/Tokyo');
  const lunchUtc = zonedWallTimeToUtcMs('2024-11-05', '12:00', 'Asia/Tokyo');
  const afternoonUtc = zonedWallTimeToUtcMs('2024-11-05', '15:15', 'Asia/Tokyo');
  assert.equal(tse.isOpenAt(morningUtc), true);
  assert.equal(tse.isOpenAt(lunchUtc), false);
  assert.equal(tse.isOpenAt(afternoonUtc), true);

  // September 2026 Silver Week: Mon Sep 21 (Respect for Aged), Wed Sep 23 (Autumnal Equinox) -> Tue Sep 22 is Citizens' Holiday!
  assert.equal(tse.isSession('2026-09-21'), false);
  assert.equal(tse.isSession('2026-09-22'), false);
  assert.equal(tse.holidayReason('2026-09-22'), "Citizens' Holiday");
  assert.equal(tse.isSession('2026-09-23'), false);
});

test('London (XLON) & Hong Kong (XHKG) special closures and half-day break suppression', () => {
  const lse = getCalendar('LSE');
  assert.equal(lse.holidayReason('2022-09-19'), 'State Funeral of Queen Elizabeth II');
  const xmasEveUk = lse.getSession('2026-12-24');
  assert.ok(xmasEveUk);
  assert.equal(xmasEveUk.closeLocal, '12:30');

  const hkex = getCalendar('HKEX');
  const xmasEveHk = hkex.getSession('2026-12-24');
  assert.ok(xmasEveHk);
  assert.equal(xmasEveHk.closeLocal, '12:00');
  assert.equal(xmasEveHk.breakStartLocal, null); // Half-day closes at 12:00, no afternoon session
  assert.equal(xmasEveHk.tradingMinutes, 150);
  assert.equal(listSupportedExchanges().length, 10);
});
