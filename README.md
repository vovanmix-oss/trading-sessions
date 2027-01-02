# trading-sessions

Zero-dependency TypeScript global stock & equity-index exchange calendar, trading-session, lunch-break, early-close, DST-accurate UTC window, and regular-way settlement-date (`T+1` / `T+2`) engine for **Node.js >= 18.18.0, Bun, Deno, Cloudflare Workers, and browsers**.

## Supported Exchanges (ISO 10383 MIC + Aliases)

- **`XNYS` / `NYSE`**, **`XNAS` / `NASDAQ`**, **`XCBO` / `CBOE`**: Full US equity/options holiday rules (including Juneteenth from 2022+), Black Friday / July 3 / Dec 24 `13:00` ET early closes, historical ad-hoc closures (Hurricane Sandy 2012, George H.W. Bush 2018, Jimmy Carter `2025-01-09`), and automatic **`T+2 -> T+1` equity settlement transition on May 28, 2024** (`XCBO` listed options `T+1`).
- **`XCME` / `CME`**: CME Regular Trading Hours (`08:30–15:00` `America/Chicago`) US Equity Index schedule with `12:15` CT (`13:15` ET) early closes on Black Friday, July 3, and Dec 24 (`T+1` daily settlement).
- **`XTSE` / `TSX`**: Canadian statutory holidays, cascading Christmas/Boxing Day rules, Dec 24 `13:00` ET early close, and **May 27, 2024 `T+1` transition**.
- **`XLON` / `LSE`**: UK bank holidays, Easter/Spring/Summer rules, Dec 24 / Dec 31 `12:30` London early closes, and royal closures (`2022-06-02`, `2022-06-03`, `2022-09-19`, `2023-05-08`).
- **`XETR` / `XETRA`** & **`XPAR` / `EURONEXT`**: Good Friday, Easter Monday, Labour Day, Christmas Eve/Day/Boxing Day, and New Year's Eve rules (`XETR` full closure on Dec 24 & Dec 31 while trading normally on Oct 3 German Unity Day; `XPAR` `14:05` CET half-days on Dec 24 & Dec 31).
- **`XTKS` / `TSE` / `JPX`**: Tokyo Stock Exchange (`1980–2099`) including `11:30–12:30` JST lunch break, astronomical Vernal & Autumnal Equinox formulas, Japanese Substitute & Citizens' Holiday sandwich rules (for example, `2026-09-22`), 2020–2021 Tokyo Olympic statutory holiday shifts, Year-End (`Dec 31` + `Jan 1–3`) closures, and the **November 5, 2024 close extension from `15:00` to `15:30` JST**.
- **`XHKG` / `HKEX`**: Hong Kong Stock Exchange (`2023–2030` official HKEX circular lunar calendars; throws `RangeError` outside `2023..2030`) including `12:00–13:00` HKT lunch break, Cap. 149 Sunday-only statutory holiday substitution (Saturday statutory holidays do not close the following Monday), and `12:00` HKT half-days on weekday Lunar New Year's Eve, Christmas Eve, and New Year's Eve (with automatic lunch-break suppression).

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
npx trading-sessions list
npx trading-sessions session XNYS 2026-11-27 --json
npx trading-sessions range XTKS 2026-09-18 2026-09-25 --json
npx trading-sessions settle XNYS 2024-05-28 --json
```

Exit codes: `0` success, `2` usage, unknown flag/MIC, or invalid/out-of-range ISO date (emits structured JSON on stdout when `--json` is passed).

## Real-World & Wild Multi-Exchange Verification

```bash
npm run verify:real
npm run verify:wild
```

- `npm run verify:real`: Benchmarks 20,000+ calendar day lookups across all 10 global exchanges (`2025–2026`).
- `npm run verify:wild`: Runs 38 wild global exchange scenarios (official HKEX 2023 `CT/058/22` & 2027 `CT/077/26` circular counts, XETRA Oct 3 open trading day, CME `12:15` CT Black Friday close, US/Canada May 2024 double-settlement day, US/UK/EU DST transitions, TSE Nov 2024 close extension & Silver Week, and CLI `--json` contracts).

## License

MIT
