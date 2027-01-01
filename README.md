# trading-sessions

Zero-dependency TypeScript global stock exchange calendar, trading-session, lunch-break, early-close, DST-accurate UTC window, and settlement-date (`T+1` / `T+2`) engine for **Node.js 18+, Bun, Deno, Cloudflare Workers, and browsers**.

## Supported Exchanges (ISO 10383 MIC + Aliases)

- **`XNYS` / `NYSE`**, **`XNAS` / `NASDAQ`**, **`XCBO` / `CBOE`**, **`XCME` / `CME`**: Full US holiday rules (including Juneteenth from 2022+), Black Friday / July 3 / Dec 24 `13:00` ET early closes, historical ad-hoc closures (Hurricane Sandy 2012, George H.W. Bush 2018, Jimmy Carter `2025-01-09`), and automatic **`T+2 -> T+1` settlement transition on May 28, 2024**.
- **`XTSE` / `TSX`**: Canadian statutory holidays, cascading Christmas/Boxing Day rules, Dec 24 `13:00` ET early close, and **May 27, 2024 `T+1` transition**.
- **`XLON` / `LSE`**: UK bank holidays, Easter/Spring/Summer rules, Dec 24 / Dec 31 `12:30` London early closes, and royal closures (`2022-06-02`, `2022-06-03`, `2022-09-19`, `2023-05-08`).
- **`XETR` / `XETRA`** & **`XPAR` / `EURONEXT`**: Good Friday, Easter Monday, Labour Day, German Unity Day (`XETR`), Christmas Eve/Day/Boxing Day, and New Year's Eve rules (`14:05` CET half-days on Euronext).
- **`XTKS` / `TSE`**: Tokyo Stock Exchange including `11:30–12:30` JST lunch break, astronomical Vernal & Autumnal Equinox formulas (`1980–2099`), Japanese Substitute & Citizens' Holiday sandwich rules (for example, `2026-09-22`), Year-End (`Dec 31` + `Jan 1–3`) closures, and the **November 5, 2024 close extension from `15:00` to `15:30` JST**.
- **`XHKG` / `HKEX`**: Hong Kong Stock Exchange including `12:00–13:00` HKT lunch break, Lunar New Year / Ching Ming / Buddha's Birthday / Tuen Ng / Mid-Autumn / Chung Yeung calendars, and `12:00` HKT half-days on Lunar New Year's Eve (including Friday `2024-02-09`), Christmas Eve, and New Year's Eve (with automatic lunch-break suppression).

## Programmatic & CLI Quickstart

```ts
import { getCalendar } from 'trading-sessions';

const nyse = getCalendar('XNYS');
nyse.isSession('2025-01-09'); // false ('National Day of Mourning (Jimmy Carter)')
nyse.settlementDate('2025-01-08'); // '2025-01-10' (T+1 skipping Jan 9 closure)

const session = nyse.getSession('2026-11-27');
// { mic: 'XNYS', date: '2026-11-27', isEarlyClose: true, closeLocal: '13:00', openUtcMs, closeUtcMs, tradingMinutes: 210, ... }

nyse.isOpenAt(Date.parse('2026-03-09T14:00:00Z')); // true (EDT DST open at 13:30Z)
nyse.addTradingDays('2026-07-02', 1); // '2026-07-06' (skips observed July 3 Independence Day + weekend)
```

```bash
npx trading-sessions list --json
npx trading-sessions session XNYS 2026-11-27 --json
npx trading-sessions range XTKS 2026-09-18 2026-09-25 --json
npx trading-sessions settle XNYS 2024-05-28 --json
```

Exit codes: `0` success, `2` usage, unknown MIC, or invalid ISO date error.

## Real-World Multi-Exchange Verification

Reproduce the 10-exchange 2025–2026 schedule & settlement verification benchmark locally:

```bash
npm run build && npm run verify:real
```

## License

MIT
