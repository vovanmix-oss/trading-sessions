import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getCalendar, addCalendarDays } from '../src/index.js';
import { runCli } from '../src/cli.js';

describe('trading-sessions adversarial regressions', () => {
  it('rejects non-integer offsets in addTradingDays and addCalendarDays (prevents infinite loop)', () => {
    const nyse = getCalendar('XNYS');
    assert.throws(() => nyse.addTradingDays('2026-01-05', Number.NaN), RangeError);
    assert.throws(() => nyse.addTradingDays('2026-01-05', Number.POSITIVE_INFINITY), RangeError);
    assert.throws(() => nyse.addTradingDays('2026-01-05', 1.5), RangeError);
    assert.throws(() => addCalendarDays('2026-01-05', 1.5), RangeError);
    assert.throws(() => addCalendarDays('2026-01-05', Number.NaN), RangeError);
  });

  it('rejects non-finite timestamps in isOpenAt', () => {
    const nyse = getCalendar('XNYS');
    assert.throws(() => nyse.isOpenAt(Number.NaN), RangeError);
    assert.throws(() => nyse.isOpenAt(Number.POSITIVE_INFINITY), RangeError);
  });

  it('returns exit code 2 on invalid CLI subcommand, unknown MIC, or bad date', () => {
    assert.equal(runCli(['unknown']), 2);
    assert.equal(runCli(['session', 'XXXX', '2026-01-05']), 2);
    assert.equal(runCli(['session', 'XNYS', 'not-a-date']), 2);
    assert.equal(runCli(['list', '--json']), 0);
    assert.equal(runCli(['settle', 'XNYS', '2026-01-05', '--json']), 0);
  });
});
