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
  buildCanadaTsxYear,
  buildEuropeanYear,
  buildHkexYear,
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
  | 'XHKG';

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
  settlementCycle: (tradeDate: string) => number;
  buildYear: (year: number) => YearSchedule;
}

const MAX_TRADING_DAY_OFFSET = 10_000;

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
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
    if (!Number.isFinite(utcMs) || Math.abs(utcMs) > MAX_VALID_DATE_UTC_MS) {
      throw new RangeError(`utcMs must be a finite timestamp within ±8.64e15, got ${utcMs}`);
    }
    const local = utcMsToLocalDateAndTime(utcMs, this.timeZone);
    const session = this.getSession(local.date);
    if (!session) return false;
    if (utcMs < session.openUtcMs || utcMs >= session.closeUtcMs) return false;
    if (
      session.breakStartUtcMs !== null &&
      session.breakEndUtcMs !== null &&
      utcMs >= session.breakStartUtcMs &&
      utcMs < session.breakEndUtcMs
    ) {
      return false;
    }
    return true;
  }
}

const US_SETTLEMENT = (dt: string): number => (dt >= '2024-05-28' ? 1 : 2);
const CA_SETTLEMENT = (dt: string): number => (dt >= '2024-05-27' ? 1 : 2);
const T2_SETTLEMENT = (): number => 2;

const EXCHANGE_CONFIGS: Record<ExchangeMic, ExchangeConfig> = {
  XNYS: {
    mic: 'XNYS',
    name: 'New York Stock Exchange',
    timeZone: 'America/New_York',
    openLocal: '09:30',
    closeLocal: () => '16:00',
    settlementCycle: US_SETTLEMENT,
    buildYear: buildUsEquityYear,
  },
  XNAS: {
    mic: 'XNAS',
    name: 'NASDAQ Stock Market',
    timeZone: 'America/New_York',
    openLocal: '09:30',
    closeLocal: () => '16:00',
    settlementCycle: US_SETTLEMENT,
    buildYear: buildUsEquityYear,
  },
  XCBO: {
    mic: 'XCBO',
    name: 'Cboe Options Exchange',
    timeZone: 'America/New_York',
    openLocal: '09:30',
    closeLocal: () => '16:00',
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
