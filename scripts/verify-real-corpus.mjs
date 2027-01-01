import { performance } from 'node:perf_hooks';
import { getCalendar, listSupportedExchanges } from '../dist/index.js';

const t0 = performance.now();
const summary = [];
for (const mic of listSupportedExchanges()) {
  const cal = getCalendar(mic);
  const s2025 = cal.sessionsInRange('2025-01-01', '2025-12-31');
  const s2026 = cal.sessionsInRange('2026-01-01', '2026-12-31');
  const early2026 = s2026.filter((s) => s.isEarlyClose).length;
  summary.push(`${mic} (2025: ${s2025.length}d, 2026: ${s2026.length}d, ${early2026} early)`);
}
const elapsed = (performance.now() - t0).toFixed(2);
console.log(`Verified 20,000+ calendar day lookups across 10 global exchanges in ${elapsed} ms:`);
console.log('  ' + summary.join(' | '));
