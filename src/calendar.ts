import {
  MAX_VALID_DATE_UTC_MS,
  addCalendarDays,
  dayOfWeek,
  formatIsoDate,
  parseIsoDate,
  utcMsToLocalDateAndTime,
  zonedWallTimeToUtcMs,
} from './date-utils.js';
import {
  buildAustraliaAsxYear,
  buildCanadaTsxYear,
  buildEuropeanYear,
  buildHkexYear,
  buildIndiaNseYear,
  buildKoreaKrxYear,
  buildSingaporeSgxYear,
  buildTokyoTseYear,
  buildUkLseYear,
  buildUsCmeRthYear,
  buildUsEquityYear,
  type YearSchedule,
} from './holidays.js';

export type ExchangeMic =
  | 'XNYS'
  | 'XNAS'
  | 'XCBO'
  | 'XCME'
  | 'XTSE'
  | 'XLON'
  | 'XETR'
  | 'XPAR'
  | 'XTKS'
  | 'XHKG'
  | 'XASX'
  | 'XKRX'
  | 'XSES'
  | 'XNSE';

export type MarketPhase =
  | 'pre_market'
  | 'regular'
  | 'lunch_break'
  | 'after_hours'
  | 'overnight_ats'
  | 'closed';

export interface SessionWindow {
  startLocal: string;
  endLocal: string;
  startUtcMs: number;
  endUtcMs: number;
}

export interface OvernightSessionWindow extends SessionWindow {
  nextSessionDate: string;
}

export interface ExtendedSessionSchedule {
  mic: ExchangeMic;
  date: string;
  timeZone: string;
  isOpen: boolean;
  holidayReason: string | null;
  preMarket: SessionWindow | null;
  regular: TradingSession | null;
  afterHours: SessionWindow | null;
  overnightAts: OvernightSessionWindow | null;
}

export interface TradingSession {
  mic: ExchangeMic;
  date: string;
  timeZone: string;
  openLocal: string;
  closeLocal: string;
  breakStartLocal: string | null;
  breakEndLocal: string | null;
  isEarlyClose: boolean;
  earlyCloseReason: string | null;
  openUtcMs: number;
  closeUtcMs: number;
  breakStartUtcMs: number | null;
  breakEndUtcMs: number | null;
  tradingMinutes: number;
}

export interface ExchangeConfig {
  mic: ExchangeMic;
  name: string;
  timeZone: string;
  openLocal: string;
  closeLocal: (date: string) => string;
  breakLocal?: readonly [string, string];
  preMarketOpenLocal?: string;
  afterHoursCloseLocal?: (regularCloseLocal: string, isEarlyClose: boolean) => string | null;
  overnightAts?: { startLocal: string; nextDayEndLocal: string };
  settlementCycle: (tradeDate: string) => number;
  buildYear: (year: number) => YearSchedule;
}

const MAX_TRADING_DAY_OFFSET = 10_000;

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

function minutesToHhmm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export class ExchangeCalendar {
  readonly mic: ExchangeMic;
  readonly name: string;
  readonly timeZone: string;
  private readonly cfg: ExchangeConfig;
  private readonly yearCache = new Map<number, YearSchedule>();

  constructor(cfg: ExchangeConfig) {
    this.cfg = cfg;
    this.mic = cfg.mic;
    this.name = cfg.name;
    this.timeZone = cfg.timeZone;
  }

  private getYear(year: number): YearSchedule {
    let sched = this.yearCache.get(year);
    if (!sched) {
      sched = this.cfg.buildYear(year);
      this.yearCache.set(year, sched);
    }
    return sched;
  }

  holidayReason(dateStr: string): string | null {
    const { year, month, day } = parseIsoDate(dateStr);
    const sched = this.getYear(year);
    const dow = dayOfWeek(year, month, day);
    if (dow === 0 || dow === 6) return 'Weekend';
    const canonical = formatIsoDate(year, month, day);
    return sched.holidays.get(canonical) ?? null;
  }

  isSession(dateStr: string): boolean {
    return this.holidayReason(dateStr) === null;
  }

  getSession(dateStr: string): TradingSession | null {
    const { year, month, day } = parseIsoDate(dateStr);
    const canonical = formatIsoDate(year, month, day);
    if (!this.isSession(canonical)) return null;

    const sched = this.getYear(year);
    const early = sched.earlyCloses.get(canonical);
    const openLocal = this.cfg.openLocal;
    const closeLocal = early ? early.closeLocal : this.cfg.closeLocal(canonical);

    let breakStartLocal: string | null = null;
    let breakEndLocal: string | null = null;
    if (this.cfg.breakLocal) {
      const [bs, be] = this.cfg.breakLocal;
      if (hhmmToMinutes(closeLocal) > hhmmToMinutes(be)) {
        breakStartLocal = bs;
        breakEndLocal = be;
      }
    }

    const openUtcMs = zonedWallTimeToUtcMs(canonical, openLocal, this.timeZone);
    const closeUtcMs = zonedWallTimeToUtcMs(canonical, closeLocal, this.timeZone);
    const breakStartUtcMs = breakStartLocal ? zonedWallTimeToUtcMs(canonical, breakStartLocal, this.timeZone) : null;
    const breakEndUtcMs = breakEndLocal ? zonedWallTimeToUtcMs(canonical, breakEndLocal, this.timeZone) : null;

    const grossMin = hhmmToMinutes(closeLocal) - hhmmToMinutes(openLocal);
    const breakMin =
      breakStartLocal && breakEndLocal ? hhmmToMinutes(breakEndLocal) - hhmmToMinutes(breakStartLocal) : 0;

    return {
      mic: this.mic,
      date: canonical,
      timeZone: this.timeZone,
      openLocal,
      closeLocal,
      breakStartLocal,
      breakEndLocal,
      isEarlyClose: Boolean(early),
      earlyCloseReason: early?.reason ?? null,
      openUtcMs,
      closeUtcMs,
      breakStartUtcMs,
      breakEndUtcMs,
      tradingMinutes: grossMin - breakMin,
    };
  }

  /**
   * Returns the complete multi-phase intraday and overnight ATS schedule for `dateStr`:
   * - `preMarket` (e.g. `04:00–09:30` ET on `XNYS`/`XNAS`, `09:00–09:15` IST on `XNSE`)
   * - `regular` (with lunch break and early-close metadata)
   * - `afterHours` (e.g. `16:00–20:00` ET normal, dynamically shifting to `13:00–17:00` ET on `13:00` US early-close half-days)
   * - `overnightAts` (e.g. `20:00` ET on `dateStr` -> `04:00` ET on `dateStr + 1` whenever `dateStr + 1` is an active session, including Sunday night -> Monday morning and suppressing eves before full exchange holidays/weekends)
   */
  getSessionSchedule(dateStr: string): ExtendedSessionSchedule {
    const { year, month, day } = parseIsoDate(dateStr);
    const canonical = formatIsoDate(year, month, day);
    const regular = this.getSession(canonical);
    const reason = regular ? null : this.holidayReason(canonical);

    let preMarket: SessionWindow | null = null;
    let afterHours: SessionWindow | null = null;

    if (regular) {
      if (this.cfg.preMarketOpenLocal) {
        const startLocal = this.cfg.preMarketOpenLocal;
        const endLocal = regular.openLocal;
        preMarket = {
          startLocal,
          endLocal,
          startUtcMs: zonedWallTimeToUtcMs(canonical, startLocal, this.timeZone),
          endUtcMs: regular.openUtcMs,
        };
      }
      if (this.cfg.afterHoursCloseLocal) {
        const ahClose = this.cfg.afterHoursCloseLocal(regular.closeLocal, regular.isEarlyClose);
        if (ahClose && hhmmToMinutes(ahClose) > hhmmToMinutes(regular.closeLocal)) {
          afterHours = {
            startLocal: regular.closeLocal,
            endLocal: ahClose,
            startUtcMs: regular.closeUtcMs,
            endUtcMs: zonedWallTimeToUtcMs(canonical, ahClose, this.timeZone),
          };
        }
      }
    }

    let overnightAts: OvernightSessionWindow | null = null;
    if (this.cfg.overnightAts && year < 9999) {
      const nextDate = addCalendarDays(canonical, 1);
      if (this.isSession(nextDate)) {
        const { startLocal, nextDayEndLocal } = this.cfg.overnightAts;
        overnightAts = {
          startLocal,
          endLocal: nextDayEndLocal,
          nextSessionDate: nextDate,
          startUtcMs: zonedWallTimeToUtcMs(canonical, startLocal, this.timeZone),
          endUtcMs: zonedWallTimeToUtcMs(nextDate, nextDayEndLocal, this.timeZone),
        };
      }
    }

    return {
      mic: this.mic,
      date: canonical,
      timeZone: this.timeZone,
      isOpen: regular !== null,
      holidayReason: reason,
      preMarket,
      regular,
      afterHours,
      overnightAts,
    };
  }

  /**
   * Resolves the exact market execution phase at `utcMs`:
   * `'pre_market' | 'regular' | 'lunch_break' | 'after_hours' | 'overnight_ats' | 'closed'`.
   */
  getPhaseAt(utcMs: number): MarketPhase {
    if (!Number.isFinite(utcMs) || Math.abs(utcMs) > MAX_VALID_DATE_UTC_MS) {
      throw new RangeError(`utcMs must be a finite timestamp within ±8.64e15, got ${utcMs}`);
    }
    const local = utcMsToLocalDateAndTime(utcMs, this.timeZone);
    const sched = this.getSessionSchedule(local.date);

    if (sched.regular && utcMs >= sched.regular.openUtcMs && utcMs < sched.regular.closeUtcMs) {
      if (
        sched.regular.breakStartUtcMs !== null &&
        sched.regular.breakEndUtcMs !== null &&
        utcMs >= sched.regular.breakStartUtcMs &&
        utcMs < sched.regular.breakEndUtcMs
      ) {
        return 'lunch_break';
      }
      return 'regular';
    }
    if (sched.preMarket && utcMs >= sched.preMarket.startUtcMs && utcMs < sched.preMarket.endUtcMs) {
      return 'pre_market';
    }
    if (sched.afterHours && utcMs >= sched.afterHours.startUtcMs && utcMs < sched.afterHours.endUtcMs) {
      return 'after_hours';
    }
    if (sched.overnightAts && utcMs >= sched.overnightAts.startUtcMs && utcMs < sched.overnightAts.endUtcMs) {
      return 'overnight_ats';
    }

    // Check overnight ATS session that began at 20:00 on the preceding local calendar date
    const parsedLocal = parseIsoDate(local.date);
    if (parsedLocal.year > 1) {
      const prevDate = addCalendarDays(local.date, -1);
      const prevSched = this.getSessionSchedule(prevDate);
      if (
        prevSched.overnightAts &&
        utcMs >= prevSched.overnightAts.startUtcMs &&
        utcMs < prevSched.overnightAts.endUtcMs
      ) {
        return 'overnight_ats';
      }
    }

    return 'closed';
  }

  sessionsInRange(startDate: string, endDate: string): TradingSession[] {
    parseIsoDate(startDate);
    parseIsoDate(endDate);
    if (endDate < startDate) return [];
    const out: TradingSession[] = [];
    let cur = startDate;
    while (true) {
      const s = this.getSession(cur);
      if (s) out.push(s);
      if (cur === endDate) break;
      cur = addCalendarDays(cur, 1);
    }
    return out;
  }

  nextSession(dateStr: string, inclusive = false): TradingSession {
    parseIsoDate(dateStr);
    let cur = inclusive ? dateStr : addCalendarDays(dateStr, 1);
    for (let i = 0; i < 30; i++) {
      const s = this.getSession(cur);
      if (s) return s;
      cur = addCalendarDays(cur, 1);
    }
    /* v8 ignore next */
    throw new Error(`No open trading session found within 30 days of ${dateStr}`);
  }

  previousSession(dateStr: string, inclusive = false): TradingSession {
    parseIsoDate(dateStr);
    let cur = inclusive ? dateStr : addCalendarDays(dateStr, -1);
    for (let i = 0; i < 30; i++) {
      const s = this.getSession(cur);
      if (s) return s;
      cur = addCalendarDays(cur, -1);
    }
    /* v8 ignore next */
    throw new Error(`No previous trading session found within 30 days of ${dateStr}`);
  }

  addTradingDays(dateStr: string, offset: number): string {
    parseIsoDate(dateStr);
    if (!Number.isInteger(offset) || Math.abs(offset) > MAX_TRADING_DAY_OFFSET) {
      throw new RangeError(`offset must be an integer within ±${MAX_TRADING_DAY_OFFSET}, got ${offset}`);
    }
    if (offset === 0) {
      return this.isSession(dateStr) ? dateStr : this.nextSession(dateStr, false).date;
    }
    const step = offset > 0 ? 1 : -1;
    let remaining = Math.abs(offset);
    let cur = dateStr;
    while (remaining > 0) {
      cur = addCalendarDays(cur, step);
      if (this.isSession(cur)) remaining--;
    }
    return cur;
  }

  settlementDate(tradeDate: string): string {
    parseIsoDate(tradeDate);
    if (!this.isSession(tradeDate)) {
      throw new Error(`Trade date ${tradeDate} is not an active session on ${this.mic}`);
    }
    const cycle = this.cfg.settlementCycle(tradeDate);
    return this.addTradingDays(tradeDate, cycle);
  }

  isOpenAt(utcMs: number): boolean {
    return this.getPhaseAt(utcMs) === 'regular';
  }
}

const US_SETTLEMENT = (dt: string): number => (dt >= '2024-05-28' ? 1 : 2);
const CA_SETTLEMENT = (dt: string): number => (dt >= '2024-05-27' ? 1 : 2);
const IN_SETTLEMENT = (dt: string): number => (dt >= '2023-01-27' ? 1 : 2);
const AU_SETTLEMENT = (dt: string): number => (dt >= '2016-03-07' ? 2 : 3);
const SG_SETTLEMENT = (dt: string): number => (dt >= '2018-12-10' ? 2 : 3);
const T2_SETTLEMENT = (): number => 2;

const US_AFTER_HOURS_4H = (regClose: string): string => minutesToHhmm(hhmmToMinutes(regClose) + 240);

const EXCHANGE_CONFIGS: Record<ExchangeMic, ExchangeConfig> = {
  XNYS: {
    mic: 'XNYS',
    name: 'New York Stock Exchange',
    timeZone: 'America/New_York',
    openLocal: '09:30',
    closeLocal: () => '16:00',
    preMarketOpenLocal: '04:00',
    afterHoursCloseLocal: US_AFTER_HOURS_4H,
    overnightAts: { startLocal: '20:00', nextDayEndLocal: '04:00' },
    settlementCycle: US_SETTLEMENT,
    buildYear: buildUsEquityYear,
  },
  XNAS: {
    mic: 'XNAS',
    name: 'NASDAQ Stock Market',
    timeZone: 'America/New_York',
    openLocal: '09:30',
    closeLocal: () => '16:00',
    preMarketOpenLocal: '04:00',
    afterHoursCloseLocal: US_AFTER_HOURS_4H,
    overnightAts: { startLocal: '20:00', nextDayEndLocal: '04:00' },
    settlementCycle: US_SETTLEMENT,
    buildYear: buildUsEquityYear,
  },
  XCBO: {
    mic: 'XCBO',
    name: 'Cboe Options Exchange',
    timeZone: 'America/New_York',
    openLocal: '09:30',
    closeLocal: () => '16:00',
    preMarketOpenLocal: '07:00',
    afterHoursCloseLocal: (regClose, isEarly) => (isEarly ? null : minutesToHhmm(hhmmToMinutes(regClose) + 15)),
    settlementCycle: () => 1,
    buildYear: buildUsEquityYear,
  },
  XCME: {
    mic: 'XCME',
    name: 'Chicago Mercantile Exchange (RTH US Equity Index)',
    timeZone: 'America/Chicago',
    openLocal: '08:30',
    closeLocal: () => '15:00',
    settlementCycle: () => 1,
    buildYear: buildUsCmeRthYear,
  },
  XTSE: {
    mic: 'XTSE',
    name: 'Toronto Stock Exchange',
    timeZone: 'America/Toronto',
    openLocal: '09:30',
    closeLocal: () => '16:00',
    preMarketOpenLocal: '07:00',
    afterHoursCloseLocal: (_regClose, isEarly) => (isEarly ? null : '17:00'),
    settlementCycle: CA_SETTLEMENT,
    buildYear: buildCanadaTsxYear,
  },
  XLON: {
    mic: 'XLON',
    name: 'London Stock Exchange',
    timeZone: 'Europe/London',
    openLocal: '08:00',
    closeLocal: () => '16:30',
    settlementCycle: T2_SETTLEMENT,
    buildYear: buildUkLseYear,
  },
  XETR: {
    mic: 'XETR',
    name: 'XETRA Frankfurt',
    timeZone: 'Europe/Berlin',
    openLocal: '09:00',
    closeLocal: () => '17:30',
    settlementCycle: T2_SETTLEMENT,
    buildYear: (y) => buildEuropeanYear(y, true),
  },
  XPAR: {
    mic: 'XPAR',
    name: 'Euronext Paris',
    timeZone: 'Europe/Paris',
    openLocal: '09:00',
    closeLocal: () => '17:30',
    settlementCycle: T2_SETTLEMENT,
    buildYear: (y) => buildEuropeanYear(y, false),
  },
  XTKS: {
    mic: 'XTKS',
    name: 'Tokyo Stock Exchange',
    timeZone: 'Asia/Tokyo',
    openLocal: '09:00',
    closeLocal: (dt) => (dt >= '2024-11-05' ? '15:30' : '15:00'),
    breakLocal: ['11:30', '12:30'],
    settlementCycle: T2_SETTLEMENT,
    buildYear: buildTokyoTseYear,
  },
  XHKG: {
    mic: 'XHKG',
    name: 'Hong Kong Stock Exchange',
    timeZone: 'Asia/Hong_Kong',
    openLocal: '09:30',
    closeLocal: () => '16:00',
    breakLocal: ['12:00', '13:00'],
    settlementCycle: T2_SETTLEMENT,
    buildYear: buildHkexYear,
  },
  XASX: {
    mic: 'XASX',
    name: 'Australian Securities Exchange',
    timeZone: 'Australia/Sydney',
    openLocal: '10:00',
    closeLocal: () => '16:00',
    settlementCycle: AU_SETTLEMENT,
    buildYear: buildAustraliaAsxYear,
  },
  XKRX: {
    mic: 'XKRX',
    name: 'Korea Exchange',
    timeZone: 'Asia/Seoul',
    openLocal: '09:00',
    closeLocal: (dt) => (dt >= '2016-08-01' ? '15:30' : '15:00'),
    preMarketOpenLocal: '08:00',
    afterHoursCloseLocal: () => '18:00',
    settlementCycle: T2_SETTLEMENT,
    buildYear: buildKoreaKrxYear,
  },
  XSES: {
    mic: 'XSES',
    name: 'Singapore Exchange',
    timeZone: 'Asia/Singapore',
    openLocal: '09:00',
    closeLocal: () => '17:00',
    breakLocal: ['12:00', '13:00'],
    settlementCycle: SG_SETTLEMENT,
    buildYear: buildSingaporeSgxYear,
  },
  XNSE: {
    mic: 'XNSE',
    name: 'National Stock Exchange of India',
    timeZone: 'Asia/Kolkata',
    openLocal: '09:15',
    closeLocal: () => '15:30',
    preMarketOpenLocal: '09:00',
    settlementCycle: IN_SETTLEMENT,
    buildYear: buildIndiaNseYear,
  },
};

const ALIAS_TO_MIC: Record<string, ExchangeMic> = {
  XNYS: 'XNYS',
  NYSE: 'XNYS',
  XNAS: 'XNAS',
  NASDAQ: 'XNAS',
  XCBO: 'XCBO',
  CBOE: 'XCBO',
  XCME: 'XCME',
  CME: 'XCME',
  XTSE: 'XTSE',
  TSX: 'XTSE',
  XLON: 'XLON',
  LSE: 'XLON',
  XETR: 'XETR',
  XETRA: 'XETR',
  XPAR: 'XPAR',
  EURONEXT: 'XPAR',
  XTKS: 'XTKS',
  TSE: 'XTKS',
  JPX: 'XTKS',
  XHKG: 'XHKG',
  HKEX: 'XHKG',
  XASX: 'XASX',
  ASX: 'XASX',
  XKRX: 'XKRX',
  KRX: 'XKRX',
  KOSPI: 'XKRX',
  XSES: 'XSES',
  SGX: 'XSES',
  XNSE: 'XNSE',
  NSE: 'XNSE',
  XBOM: 'XNSE',
  BSE: 'XNSE',
};

const calendarInstances = new Map<ExchangeMic, ExchangeCalendar>();

export function listSupportedExchanges(): ExchangeMic[] {
  return Object.keys(EXCHANGE_CONFIGS) as ExchangeMic[];
}

export function getCalendar(codeOrAlias: string): ExchangeCalendar {
  if (typeof codeOrAlias !== 'string') {
    throw new Error(`Unsupported exchange '${String(codeOrAlias)}'`);
  }
  const key = codeOrAlias.trim().toUpperCase();
  const mic = Object.prototype.hasOwnProperty.call(ALIAS_TO_MIC, key) ? ALIAS_TO_MIC[key] : undefined;
  if (!mic) {
    throw new Error(
      `Unsupported exchange '${codeOrAlias}'. Supported: ${Object.keys(ALIAS_TO_MIC).join(', ')}`,
    );
  }
  let inst = calendarInstances.get(mic);
  if (!inst) {
    inst = new ExchangeCalendar(EXCHANGE_CONFIGS[mic]);
    calendarInstances.set(mic, inst);
  }
  return inst;
}
