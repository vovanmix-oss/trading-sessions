import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  addCalendarDays,
  easterSunday,
  getCalendar,
  listSupportedExchanges,
  parseIsoDate,
  utcMsToLocalDateAndTime,
  zonedWallTimeToUtcMs,
} from '../dist/index.js';
import { runCli } from '../dist/cli.js';

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    console.error(`FAIL [${name}]:`, err);
    process.exit(1);
  }
}

const t0 = performance.now();

// 1-10: US Equities, Options, & CME RTH Futures (`XNYS`, `XNAS`, `XCBO`, `XCME`)
check('01-nyse-may-2024-t2-last-day', () => {
  assert.equal(getCalendar('XNYS').settlementDate('2024-05-24'), '2024-05-29');
});
check('02-nyse-may-2024-t1-double-settlement-day', () => {
  assert.equal(getCalendar('XNYS').settlementDate('2024-05-28'), '2024-05-29');
});
check('03-nyse-saturday-jan1-2022-did-not-close-dec31-2021', () => {
  assert.equal(getCalendar('XNYS').isSession('2021-12-31'), true);
});
check('04-nyse-juneteenth-open-2021-closed-2022', () => {
  const ny = getCalendar('XNYS');
  assert.equal(ny.isSession('2021-06-18'), true);
  assert.equal(ny.isSession('2022-06-20'), false);
});
check('05-nyse-2025-jimmy-carter-mourning-settlement-skip', () => {
  const ny = getCalendar('XNYS');
  assert.equal(ny.isSession('2025-01-09'), false);
  assert.equal(ny.settlementDate('2025-01-08'), '2025-01-10');
});
check('06-nyse-2026-july3-observed-full-closure-not-early-close', () => {
  const ny = getCalendar('XNYS');
  assert.equal(ny.isSession('2026-07-03'), false);
});
check('07-nyse-2027-sunday-july4-monday-july5-observed', () => {
  const ny = getCalendar('XNYS');
  assert.equal(ny.isSession('2027-07-05'), false);
});
check('08-nasdaq-2026-black-friday-1300-et-early-close', () => {
  const s = getCalendar('NASDAQ').getSession('2026-11-27');
  assert.equal(s.closeLocal, '13:00');
  assert.equal(s.tradingMinutes, 210);
});
check('09-cme-2026-black-friday-1215-ct-early-close', () => {
  const s = getCalendar('CME').getSession('2026-11-27');
  assert.equal(s.closeLocal, '12:15');
  assert.equal(s.tradingMinutes, 225);
});
check('10-cboe-pre-2024-options-always-settled-t1', () => {
  assert.equal(getCalendar('CBOE').settlementDate('2024-05-23'), '2024-05-24');
});

// 11-18: Canada (`XTSE`), UK (`XLON`), Europe (`XETR`, `XPAR`) & DST transitions
check('11-tsx-may27-2024-t1-transition-open-on-us-memorial-day', () => {
  const tsx = getCalendar('TSX');
  assert.equal(tsx.isSession('2024-05-27'), true);
  assert.equal(tsx.settlementDate('2024-05-27'), '2024-05-28');
});
check('12-tsx-2027-victoria-day-monday-before-may25', () => {
  assert.equal(getCalendar('XTSE').isSession('2027-05-24'), false);
});
check('13-tsx-2027-sat-sun-christmas-boxing-mon-tue-substitute', () => {
  const tsx = getCalendar('XTSE');
  assert.equal(tsx.isSession('2027-12-27'), false);
  assert.equal(tsx.isSession('2027-12-28'), false);
});
check('14-lse-2022-platinum-jubilee-and-state-funeral', () => {
  const lse = getCalendar('XLON');
  assert.equal(lse.isSession('2022-06-02'), false);
  assert.equal(lse.isSession('2022-06-03'), false);
  assert.equal(lse.isSession('2022-09-19'), false);
});
check('15-lse-2023-king-charles-coronation', () => {
  assert.equal(getCalendar('XLON').isSession('2023-05-08'), false);
});
check('16-lse-2026-bst-spring-and-autumn-dst-utc-windows', () => {
  const lse = getCalendar('XLON');
  const gmt = lse.getSession('2026-03-27');
  const bst = lse.getSession('2026-03-30');
  assert.equal(new Date(gmt.openUtcMs).toISOString(), '2026-03-27T08:00:00.000Z');
  assert.equal(new Date(bst.openUtcMs).toISOString(), '2026-03-30T07:00:00.000Z');
});
check('17-xetra-open-on-german-unity-day-oct3-closed-dec24-dec31', () => {
  const xetr = getCalendar('XETRA');
  assert.equal(xetr.isSession('2025-10-03'), true);
  assert.equal(xetr.isSession('2026-12-24'), false);
  assert.equal(xetr.isSession('2026-12-31'), false);
});
check('18-euronext-paris-1405-cet-half-day-dec24-and-dec31', () => {
  const xpar = getCalendar('XPAR');
  assert.equal(xpar.getSession('2026-12-24').closeLocal, '14:05');
  assert.equal(xpar.getSession('2026-12-31').closeLocal, '14:05');
});

// 19-28: Tokyo (`XTKS`) & Hong Kong (`XHKG`) Asian Exchanges
check('19-tse-nov5-2024-close-extension-1500-to-1530-jst', () => {
  const tse = getCalendar('XTKS');
  assert.equal(tse.getSession('2024-11-01').tradingMinutes, 300);
  assert.equal(tse.getSession('2024-11-05').tradingMinutes, 330);
});
check('20-tse-lunch-break-1130-to-1230-jst-exact-boundaries', () => {
  const tse = getCalendar('XTKS');
  assert.equal(tse.isOpenAt(zonedWallTimeToUtcMs('2026-04-01', '11:29', 'Asia/Tokyo')), true);
  assert.equal(tse.isOpenAt(zonedWallTimeToUtcMs('2026-04-01', '11:30', 'Asia/Tokyo')), false);
  assert.equal(tse.isOpenAt(zonedWallTimeToUtcMs('2026-04-01', '12:29', 'Asia/Tokyo')), false);
  assert.equal(tse.isOpenAt(zonedWallTimeToUtcMs('2026-04-01', '12:30', 'Asia/Tokyo')), true);
});
check('21-tse-2026-silver-week-citizens-holiday-sandwich', () => {
  assert.equal(getCalendar('XTKS').holidayReason('2026-09-22'), "Citizens' Holiday");
});
check('22-tse-2027-sunday-vernal-equinox-monday-substitute', () => {
  const tse = getCalendar('XTKS');
  assert.equal(tse.isSession('2027-03-22'), false);
  assert.match(tse.holidayReason('2027-03-22'), /Vernal Equinox/);
});
check('23-tse-2020-tokyo-olympics-special-holiday-move', () => {
  const tse = getCalendar('XTKS');
  assert.equal(tse.isSession('2020-07-23'), false);
  assert.equal(tse.isSession('2020-07-24'), false);
});
check('24-hkex-2024-friday-lny-eve-1200-half-day-no-lunch-break', () => {
  const s = getCalendar('XHKG').getSession('2024-02-09');
  assert.equal(s.isEarlyClose, true);
  assert.equal(s.closeLocal, '12:00');
  assert.equal(s.breakStartLocal, null);
  assert.equal(s.tradingMinutes, 150);
});
check('25-hkex-2023-official-circular-zero-half-days', () => {
  const sessions = getCalendar('XHKG').sessionsInRange('2023-01-01', '2023-12-31');
  assert.equal(sessions.filter((s) => s.isEarlyClose).length, 0);
});
check('26-hkex-2027-official-circular-13-holidays-and-open-may3-dec28', () => {
  const hk = getCalendar('XHKG');
  assert.equal(hk.isSession('2027-05-03'), true);
  assert.equal(hk.isSession('2027-12-28'), true);
  let closedWeekdays = 0;
  for (let d = '2027-01-01'; d <= '2027-12-31'; d = addCalendarDays(d, 1)) {
    const r = hk.holidayReason(d);
    if (r && r !== 'Weekend') closedWeekdays += 1;
  }
  assert.equal(closedWeekdays, 13);
});
check('27-hkex-2030-sunday-lny-friday-feb1-full-session', () => {
  const s = getCalendar('XHKG').getSession('2030-02-01');
  assert.equal(s.isEarlyClose, false);
  assert.equal(s.closeLocal, '16:00');
});
check('28-hkex-out-of-range-year-throws-range-error', () => {
  assert.throws(() => getCalendar('XHKG').isSession('2031-02-01'), RangeError);
});

// 29-38: DST, Leap Years, Bounds, Stepping, & CLI Contracts
check('29-us-dst-spring-forward-and-fall-back-nyse-utc-windows', () => {
  const ny = getCalendar('XNYS');
  assert.equal(new Date(ny.getSession('2026-03-06').openUtcMs).toISOString(), '2026-03-06T14:30:00.000Z');
  assert.equal(new Date(ny.getSession('2026-03-09').openUtcMs).toISOString(), '2026-03-09T13:30:00.000Z');
  assert.equal(new Date(ny.getSession('2026-10-30').openUtcMs).toISOString(), '2026-10-30T13:30:00.000Z');
  assert.equal(new Date(ny.getSession('2026-11-02').openUtcMs).toISOString(), '2026-11-02T14:30:00.000Z');
});
check('30-nonexistent-spring-forward-wall-time-disambiguates-forward', () => {
  const ms = zonedWallTimeToUtcMs('2026-03-08', '02:15', 'America/New_York');
  assert.deepEqual(utcMsToLocalDateAndTime(ms, 'America/New_York'), { date: '2026-03-08', time: '03:15' });
});
check('31-leap-year-2024-feb29-valid-session-2026-feb29-rejected', () => {
  assert.equal(getCalendar('XNYS').isSession('2024-02-29'), true);
  assert.throws(() => getCalendar('XNYS').isSession('2026-02-29'));
});
check('32-strict-iso-rejects-whitespace-padded-christmas-bypass', () => {
  assert.throws(() => getCalendar('XNYS').isSession(' 2026-12-25 '));
  assert.throws(() => parseIsoDate('2026-1-5'));
});
check('33-easter-computus-known-historical-and-future-dates', () => {
  assert.deepEqual(easterSunday(2024), { year: 2024, month: 3, day: 31 });
  assert.deepEqual(easterSunday(2026), { year: 2026, month: 4, day: 5 });
  assert.deepEqual(easterSunday(2027), { year: 2027, month: 3, day: 28 });
});
check('34-isOpenAt-rejects-1e20-and-nan-with-range-error', () => {
  assert.throws(() => getCalendar('XNYS').isOpenAt(1e20), RangeError);
  assert.throws(() => getCalendar('XNYS').isOpenAt(Number.NaN), RangeError);
});
check('35-all-10-mics-have-240-to-260-sessions-in-2027', () => {
  for (const mic of listSupportedExchanges()) {
    const n = getCalendar(mic).sessionsInRange('2027-01-01', '2027-12-31').length;
    assert.ok(n >= 240 && n <= 260, `${mic} 2027 sessions=${n}`);
  }
});
check('36-cli-session-json-exit-0', () => {
  let out = '';
  const code = runCli(['session', 'XHKG', '2027-02-05', '--json'], {
    stdout: (s) => {
      out += s;
    },
    stderr: () => {},
  });
  assert.equal(code, 0);
  const j = JSON.parse(out);
  assert.equal(j.isEarlyClose, true);
  assert.equal(j.closeLocal, '12:00');
});
check('37-cli-unknown-flag-json-error-on-stdout-exit-2', () => {
  let out = '';
  const code = runCli(['list', '--unknown-flag', '--json'], {
    stdout: (s) => {
      out += s;
    },
    stderr: () => {},
  });
  assert.equal(code, 2);
  assert.equal(JSON.parse(out).ok, false);
});
check('38-cli-human-readable-settle-output-exit-0', () => {
  let out = '';
  const code = runCli(['settle', 'XNYS', '2025-01-08'], {
    stdout: (s) => {
      out += s;
    },
    stderr: () => {},
  });
  assert.equal(code, 0);
  assert.match(out, /2025-01-10/);
});

const ms = (performance.now() - t0).toFixed(1);
console.log(`trading-sessions verify:wild OK — ${passed}/38 wild global exchange calendar, DST, settlement & CLI scenarios passed in ${ms} ms`);
