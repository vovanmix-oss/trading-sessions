
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { getCalendar } from '../src/index.js';

test('HKEX observes Chinese Lunar New Year holidays and half-day Lunar New Year Eve', () => {
  const hk = getCalendar('XHKG');
  assert.equal(hk.isSession('2026-02-17'), false);
  assert.equal(hk.isSession('2026-02-16'), true);
  assert.equal(hk.getSession('2026-02-16')?.isEarlyClose, true);
});
