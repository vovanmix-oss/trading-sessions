# trading-sessions

Zero-dependency TypeScript global exchange calendar, trading-session, lunch-break, early-close, and settlement-date (`T+1` / `T+2`) engine — bringing Python `exchange-calendars` capabilities to Node.js, Bun, Deno, and browsers.

## Supported Exchanges (ISO 10383 MIC + Aliases)

- **`XNYS` / `NYSE`**, **`XNAS` / `NASDAQ`**, **`XCBO` / `CBOE`**, **`XCME` / `CME`**: Full US holiday rules (including Juneteenth from 2022+), Black Friday / July 3 / Dec 24 `13:00` ET early closes, historical ad-hoc closures (Hurricane Sandy 2012, Bush 2018, Carter Jan 9, 2025), and automatic **`T+2 -> T+1` settlement switchover on May 28, 2024**.
- **`XTSE` / `TSX`**: Canadian statutory holidays, cascading Boxing Day rules, and **May 27, 2024 `T+1` transition**.
- **`XLON` / `LSE`**: UK bank holidays, Easter/Spring/Late-Summer rules, Dec 24 / Dec 31 `12:30` London early closes, and ad-hoc royal holidays (Sep 19, 2022; May 8, 2023).
- **`XETR` / `XETRA`** & **`XPAR` / `EURONEXT`**: Good Friday, Easter Monday, Labour Day, Christmas Eve/Day/Boxing Day, New Year's Eve rules.
- **`XTKS` / `TSE`**: Tokyo Stock Exchange including `11:30–12:30` JST lunch break, astronomical Vernal/Autumnal Equinox holidays, Japanese Substitute & Citizens' Holiday sandwich rules, Year-End (`Dec 31` + `Jan 1–3`) closures, and the **November 5, 2024 closing extension from `15:00` to `15:30` JST**.
- **`XHKG` / `HKEX`**: Hong Kong Stock Exchange including `12:00–13:00` HKT lunch break and Christmas/New Year Eve afternoon half-days.

## Quick Start

```ts
import { getCalendar } from 'trading-sessions';

const nyse = getCalendar('XNYS');
nyse.isSession('2026-11-26'); // false (Thanksgiving)
nyse.getSession('2026-11-27'); // { date: '2026-11-27', isEarlyClose: true, closeLocal: '13:00', openUtcMs, closeUtcMs, ... }
nyse.settlementDate('2024-05-24'); // '2024-05-29' (last T+2 day across Memorial Day)
nyse.settlementDate('2024-05-28'); // '2024-05-29' (first T+1 day!)
```

## License

MIT
