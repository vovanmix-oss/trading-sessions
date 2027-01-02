# trading-sessions

Zero-dependency TypeScript global stock & equity-index exchange trading calendar across **14 ISO 10383 MICs**, **multi-phase intraday & 24-hour overnight ATS session engine** (`pre_market`, `regular`, `lunch_break`, `after_hours`, `overnight_ats`, `closed`), early-close half-day schedule, DST-accurate UTC window resolver, and **`T+1` / `T+2` / `T+3` historical settlement-regime engine**.

Runs natively on **Node.js >= 18.18.0, Bun, Deno, Cloudflare Workers, and browsers** with zero runtime dependencies.

## Highlights

- **14 Global Exchanges (`ISO 10383` MICs + Aliases):**
  - **Americas:** `XNYS` (`NYSE`), `XNAS` (`NASDAQ`), `XCBO` (`CBOE`), `XCME` (`CME` RTH US Equity Index `08:30–15:00` CT / `12:15` CT early close), `XTSE` (`TSX` Toronto).
  - **Europe & UK:** `XLON` (`LSE` London, including Royal closures & `12:30` half-days), `XETR` (`XETRA` Frankfurt, open Oct 3 German Unity Day, closed Dec 24/31), `XPAR` (`EURONEXT` Paris, `14:05` CET half-days Dec 24/31).
  - **Asia-Pacific:** `XTKS` (`TSE`/`JPX` Tokyo `1980..2099`, astronomical equinoxes, 2020/2021 Olympic shifts, and Nov 5, 2024 `15:30` JST close extension), `XHKG` (`HKEX` Hong Kong `2010..2030`, Cap. 149 Sunday-only substitution & `12:00` half-days), `XASX` (`ASX` Sydney, ANZAC weekday-only rule & `14:10` early closes), `XKRX` (`KRX`/`KOSPI` Seoul `2010..2030`, Seollal/Chuseok substitute holidays & year-end market close), `XSES` (`SGX` Singapore `2010..2030`, `12:00–13:00` lunch break & `12:00` eve half-days), and `XNSE` (`NSE`/`BSE` India `2010..2030`, `09:00–09:15` pre-open & Jan 27, 2023 `T+1` cutover).
- **Multi-Phase Extended & 24-Hour Overnight Sessions (`getSessionSchedule` & `getPhaseAt`):** Models US equity pre-market (`04:00–09:30` ET), regular hours (`09:30–16:00` ET or `09:30–13:00` ET early close), dynamic post-market (`16:00–20:00` ET normal, snapping to **`13:00–17:00` ET** on `13:00` early-close days), and 24-hour overnight ATS (`20:00` ET -> `04:00` ET Sun–Thu, automatically suppressed on eves preceding full market holidays and weekends).
- **Exact Historical Settlement Transitions (`settlementDate`):** Automatically switches `T+2 -> T+1` on `2024-05-28` (`XNYS`/`XNAS`), `2024-05-27` (`XTSE`), and `2023-01-27` (`XNSE`), and `T+3 -> T+2` on `2016-03-07` (`XASX`) and `2018-12-10` (`XSES`).

## Quick Start

```ts
import { getCalendar } from 'trading-sessions';

const nyse = getCalendar('XNYS');
const bf = nyse.getSessionSchedule('2026-11-27'); // Black Friday early close
console.log(bf.preMarket?.startLocal, bf.regular?.closeLocal, bf.afterHours?.endLocal); // '04:00' '13:00' '17:00'
console.log(bf.overnightAts); // null (Saturday follows Friday)

const sunNightUtc = Date.parse('2026-11-30T02:30:00Z'); // Sunday 21:30 ET before open Monday
console.log(nyse.getPhaseAt(sunNightUtc)); // 'overnight_ats'
```

```bash
npx trading-sessions list --json
npx trading-sessions schedule XNYS 2026-11-27 --json
npx trading-sessions phase XNAS 2026-11-30T02:30:00Z --json
npx trading-sessions settle XNSE 2026-01-23 --json
```

## License

MIT
