import {
  addCalendarDays,
  dayOfWeek,
  easterSunday,
  formatIsoDate,
  lastWeekdayOfMonth,
  nthWeekdayOfMonth,
} from './date-utils.js';

export interface YearSchedule {
  holidays: Map<string, string>; // YYYY-MM-DD -> reason
  earlyCloses: Map<string, { closeLocal: string; reason: string }>;
}

function observeUsFixed(year: number, month: number, day: number): string | null {
  const dow = dayOfWeek(year, month, day);
  if (dow === 6) {
    // Saturday observed on preceding Friday (Note: if Jan 1 is Saturday, NYSE does NOT close Dec 31!)
    if (month === 1 && day === 1) return null;
    return addCalendarDays(formatIsoDate(year, month, day), -1);
  }
  if (dow === 0) {
    return addCalendarDays(formatIsoDate(year, month, day), 1);
  }
  return formatIsoDate(year, month, day);
}

const US_ADHOC_CLOSURES: Record<string, string> = {
  '2012-10-29': 'Hurricane Sandy',
  '2012-10-30': 'Hurricane Sandy',
  '2018-12-05': 'National Day of Mourning (George H.W. Bush)',
  '2025-01-09': 'National Day of Mourning (Jimmy Carter)',
};

export function buildUsEquityYear(year: number): YearSchedule {
  const holidays = new Map<string, string>();
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();

  const ny = observeUsFixed(year, 1, 1);
  if (ny) holidays.set(ny, "New Year's Day");
  if (year >= 1998) holidays.set(nthWeekdayOfMonth(year, 1, 1, 3), 'Martin Luther King Jr. Day');
  holidays.set(nthWeekdayOfMonth(year, 2, 1, 3), "Washington's Birthday");

  const easter = easterSunday(year);
  const easterStr = formatIsoDate(easter.year, easter.month, easter.day);
  holidays.set(addCalendarDays(easterStr, -2), 'Good Friday');

  holidays.set(lastWeekdayOfMonth(year, 5, 1), 'Memorial Day');
  if (year >= 2022) {
    const jt = observeUsFixed(year, 6, 19);
    if (jt) holidays.set(jt, 'Juneteenth National Independence Day');
  }
  const ind = observeUsFixed(year, 7, 4);
  if (ind) holidays.set(ind, 'Independence Day');
  holidays.set(nthWeekdayOfMonth(year, 9, 1, 1), 'Labor Day');

  const thanksgiving = nthWeekdayOfMonth(year, 11, 4, 4);
  holidays.set(thanksgiving, 'Thanksgiving Day');

  const xmas = observeUsFixed(year, 12, 25);
  if (xmas) holidays.set(xmas, 'Christmas Day');

  for (const [dt, reason] of Object.entries(US_ADHOC_CLOSURES)) {
    if (dt.startsWith(`${year}-`)) holidays.set(dt, reason);
  }

  // Early closes (13:00 ET):
  const blackFriday = addCalendarDays(thanksgiving, 1);
  if (!holidays.has(blackFriday)) {
    earlyCloses.set(blackFriday, { closeLocal: '13:00', reason: 'Day after Thanksgiving' });
  }
  const july4Dow = dayOfWeek(year, 7, 4);
  if (july4Dow >= 2 && july4Dow <= 5) {
    const july3 = formatIsoDate(year, 7, 3);
    if (!holidays.has(july3)) {
      earlyCloses.set(july3, { closeLocal: '13:00', reason: 'Day before Independence Day' });
    }
  }
  const dec24Dow = dayOfWeek(year, 12, 24);
  if (dec24Dow >= 1 && dec24Dow <= 5) {
    const dec24 = formatIsoDate(year, 12, 24);
    if (!holidays.has(dec24)) {
      earlyCloses.set(dec24, { closeLocal: '13:00', reason: 'Christmas Eve' });
    }
  }

  return { holidays, earlyCloses };
}

/**
 * CME RTH US Equity Index schedule (`America/Chicago`): shares US full-day closures,
 * with `12:15` CT (`13:15` ET) early closes on Black Friday, July 3, and Christmas Eve.
 */
export function buildUsCmeRthYear(year: number): YearSchedule {
  const base = buildUsEquityYear(year);
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();
  for (const [dt, info] of base.earlyCloses) {
    earlyCloses.set(dt, { closeLocal: '12:15', reason: info.reason });
  }
  return { holidays: base.holidays, earlyCloses };
}

function addWeekendSubstitutePair(
  holidays: Map<string, string>,
  year: number,
  month: number,
  day1: number,
  name1: string,
  name2: string,
): void {
  const dow1 = dayOfWeek(year, month, day1);
  if (dow1 === 6) {
    // Sat + Sun -> observed Mon + Tue (UK & Canada)
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 2), `${name1} (Observed)`);
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 3), `${name2} (Observed)`);
  } else if (dow1 === 0) {
    // Sun + Mon -> Mon is name2, Tue is name1 substitute
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 1), name2);
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 2), `${name1} (Observed)`);
  } else if (dow1 === 5) {
    // Fri + Sat -> Fri is name1, Mon is name2 substitute
    holidays.set(formatIsoDate(year, month, day1), name1);
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 3), `${name2} (Observed)`);
  } else {
    holidays.set(formatIsoDate(year, month, day1), name1);
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 1), name2);
  }
}

function observeNextMonday(year: number, month: number, day: number): string {
  const dow = dayOfWeek(year, month, day);
  if (dow === 6) return addCalendarDays(formatIsoDate(year, month, day), 2);
  if (dow === 0) return addCalendarDays(formatIsoDate(year, month, day), 1);
  return formatIsoDate(year, month, day);
}

/**
 * Hong Kong General Holidays Ordinance (Cap. 149): ONLY Sunday general holidays carry over
 * to Monday; Saturday general holidays fall on Saturday with NO Monday market closure.
 */
function observeHkSundayOnly(year: number, month: number, day: number): string | null {
  const dow = dayOfWeek(year, month, day);
  if (dow === 6) return null;
  if (dow === 0) return addCalendarDays(formatIsoDate(year, month, day), 1);
  return formatIsoDate(year, month, day);
}

function addHkChristmasHolidays(holidays: Map<string, string>, year: number): void {
  const dow25 = dayOfWeek(year, 12, 25);
  if (dow25 === 6) {
    // Dec 25 Sat (not substituted in HK), Dec 26 Sun -> only Monday Dec 27 is First Weekday after Christmas!
    holidays.set(formatIsoDate(year, 12, 27), 'First Weekday after Christmas');
  } else if (dow25 === 0) {
    // Dec 25 Sun -> Mon Dec 26 & Tue Dec 27 closed
    holidays.set(formatIsoDate(year, 12, 26), 'First Weekday after Christmas');
    holidays.set(formatIsoDate(year, 12, 27), 'Second Weekday after Christmas');
  } else if (dow25 === 5) {
    // Dec 25 Fri, Dec 26 Sat -> Fri Dec 25 & Mon Dec 28 closed
    holidays.set(formatIsoDate(year, 12, 25), 'Christmas Day');
    holidays.set(formatIsoDate(year, 12, 28), 'First Weekday after Christmas');
  } else {
    holidays.set(formatIsoDate(year, 12, 25), 'Christmas Day');
    holidays.set(formatIsoDate(year, 12, 26), 'First Weekday after Christmas');
  }
}

const UK_ADHOC_CLOSURES: Record<string, string> = {
  '2022-06-02': 'Spring Bank Holiday (Platinum Jubilee Move)',
  '2022-06-03': 'Platinum Jubilee Bank Holiday',
  '2022-09-19': 'State Funeral of Queen Elizabeth II',
  '2023-05-08': 'Coronation of King Charles III',
};

export function buildUkLseYear(year: number): YearSchedule {
  const holidays = new Map<string, string>();
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();

  holidays.set(observeNextMonday(year, 1, 1), "New Year's Day");
  const e = easterSunday(year);
  const eStr = formatIsoDate(e.year, e.month, e.day);
  holidays.set(addCalendarDays(eStr, -2), 'Good Friday');
  holidays.set(addCalendarDays(eStr, 1), 'Easter Monday');

  holidays.set(nthWeekdayOfMonth(year, 5, 1, 1), 'Early May Bank Holiday');
  if (year !== 2022) {
    holidays.set(lastWeekdayOfMonth(year, 5, 1), 'Spring Bank Holiday');
  }
  holidays.set(lastWeekdayOfMonth(year, 8, 1), 'Summer Bank Holiday');
  addWeekendSubstitutePair(holidays, year, 12, 25, 'Christmas Day', 'Boxing Day');

  for (const [dt, r] of Object.entries(UK_ADHOC_CLOSURES)) {
    if (dt.startsWith(`${year}-`)) holidays.set(dt, r);
  }

  for (const [m, d, label] of [
    [12, 24, 'Christmas Eve'],
    [12, 31, "New Year's Eve"],
  ] as const) {
    const dow = dayOfWeek(year, m, d);
    const iso = formatIsoDate(year, m, d);
    if (dow >= 1 && dow <= 5 && !holidays.has(iso)) {
      earlyCloses.set(iso, { closeLocal: '12:30', reason: label });
    }
  }

  return { holidays, earlyCloses };
}

export function buildCanadaTsxYear(year: number): YearSchedule {
  const holidays = new Map<string, string>();
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();

  holidays.set(observeNextMonday(year, 1, 1), "New Year's Day");
  holidays.set(nthWeekdayOfMonth(year, 2, 1, 3), 'Family Day');
  const e = easterSunday(year);
  holidays.set(addCalendarDays(formatIsoDate(e.year, e.month, e.day), -2), 'Good Friday');

  // Victoria Day: Monday preceding May 25
  const may24Dow = dayOfWeek(year, 5, 24);
  const backToMon = (may24Dow - 1 + 7) % 7;
  holidays.set(formatIsoDate(year, 5, 24 - backToMon), 'Victoria Day');

  holidays.set(observeNextMonday(year, 7, 1), 'Canada Day');
  holidays.set(nthWeekdayOfMonth(year, 8, 1, 1), 'Civic Holiday');
  holidays.set(nthWeekdayOfMonth(year, 9, 1, 1), 'Labour Day');
  holidays.set(nthWeekdayOfMonth(year, 10, 1, 2), 'Thanksgiving Day');
  addWeekendSubstitutePair(holidays, year, 12, 25, 'Christmas Day', 'Boxing Day');

  const dec24 = formatIsoDate(year, 12, 24);
  const dec24Dow = dayOfWeek(year, 12, 24);
  if (dec24Dow >= 1 && dec24Dow <= 5 && !holidays.has(dec24)) {
    earlyCloses.set(dec24, { closeLocal: '13:00', reason: 'Christmas Eve' });
  }
  return { holidays, earlyCloses };
}

export function buildEuropeanYear(year: number, includeDec24And31FullClosure: boolean): YearSchedule {
  const holidays = new Map<string, string>();
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();

  if (dayOfWeek(year, 1, 1) >= 1 && dayOfWeek(year, 1, 1) <= 5) {
    holidays.set(formatIsoDate(year, 1, 1), "New Year's Day");
  }
  const e = easterSunday(year);
  const eStr = formatIsoDate(e.year, e.month, e.day);
  holidays.set(addCalendarDays(eStr, -2), 'Good Friday');
  holidays.set(addCalendarDays(eStr, 1), 'Easter Monday');

  if (dayOfWeek(year, 5, 1) >= 1 && dayOfWeek(year, 5, 1) <= 5) {
    holidays.set(formatIsoDate(year, 5, 1), 'Labour Day');
  }
  // Note: Deutsche Börse XETRA trades normally on Oct 3 (German Unity Day)!

  for (const [d, label] of [
    [24, 'Christmas Eve'],
    [25, 'Christmas Day'],
    [26, 'Boxing Day / St. Stephen Day'],
  ] as const) {
    const dow = dayOfWeek(year, 12, d);
    if (dow >= 1 && dow <= 5) {
      if (d === 24 && !includeDec24And31FullClosure) {
        earlyCloses.set(formatIsoDate(year, 12, 24), { closeLocal: '14:05', reason: label });
      } else {
        holidays.set(formatIsoDate(year, 12, d), label);
      }
    }
  }
  const dec31Dow = dayOfWeek(year, 12, 31);
  if (dec31Dow >= 1 && dec31Dow <= 5) {
    if (includeDec24And31FullClosure) {
      holidays.set(formatIsoDate(year, 12, 31), "New Year's Eve");
    } else {
      earlyCloses.set(formatIsoDate(year, 12, 31), { closeLocal: '14:05', reason: "New Year's Eve" });
    }
  }
  return { holidays, earlyCloses };
}

export function buildTokyoTseYear(year: number): YearSchedule {
  if (!Number.isInteger(year) || year < 1980 || year > 2099) {
    throw new RangeError(`Tokyo Stock Exchange (XTKS) equinox calendar supports years 1980..2099, got ${year}`);
  }
  const baseNational = new Map<string, string>();
  const holidays = new Map<string, string>([
    [formatIsoDate(year, 1, 1), "New Year's Day"],
    [formatIsoDate(year, 1, 2), 'Market Holiday (Jan 2)'],
    [formatIsoDate(year, 1, 3), 'Market Holiday (Jan 3)'],
    [formatIsoDate(year, 12, 31), 'Market Holiday (Dec 31)'],
  ]);

  baseNational.set(formatIsoDate(year, 1, 1), "New Year's Day");
  baseNational.set(nthWeekdayOfMonth(year, 1, 1, 2), 'Coming of Age Day');
  baseNational.set(formatIsoDate(year, 2, 11), 'National Foundation Day');
  if (year >= 2020) baseNational.set(formatIsoDate(year, 2, 23), "Emperor's Birthday");
  else if (year >= 1989 && year <= 2018) baseNational.set(formatIsoDate(year, 12, 23), "Emperor's Birthday");

  // Astronomical Vernal & Autumnal Equinox formulas (1980..2099 JST)
  const vernalDay = Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  const autumnalDay = Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  baseNational.set(formatIsoDate(year, 3, vernalDay), 'Vernal Equinox Day');
  baseNational.set(formatIsoDate(year, 4, 29), 'Showa Day');
  baseNational.set(formatIsoDate(year, 5, 3), 'Constitution Memorial Day');
  baseNational.set(formatIsoDate(year, 5, 4), 'Greenery Day');
  baseNational.set(formatIsoDate(year, 5, 5), "Children's Day");

  // Tokyo 2020/2021 Olympic special statutory holiday shifts
  if (year === 2020) {
    baseNational.set('2020-07-23', 'Marine Day');
    baseNational.set('2020-07-24', 'Sports Day');
    baseNational.set('2020-08-10', 'Mountain Day');
  } else if (year === 2021) {
    baseNational.set('2021-07-22', 'Marine Day');
    baseNational.set('2021-07-23', 'Sports Day');
    baseNational.set('2021-08-08', 'Mountain Day');
  } else {
    baseNational.set(nthWeekdayOfMonth(year, 7, 1, 3), 'Marine Day');
    if (year >= 2016) baseNational.set(formatIsoDate(year, 8, 11), 'Mountain Day');
    baseNational.set(nthWeekdayOfMonth(year, 10, 1, 2), 'Sports Day');
  }

  baseNational.set(nthWeekdayOfMonth(year, 9, 1, 3), 'Respect for the Aged Day');
  baseNational.set(formatIsoDate(year, 9, autumnalDay), 'Autumnal Equinox Day');
  baseNational.set(formatIsoDate(year, 11, 3), 'Culture Day');
  baseNational.set(formatIsoDate(year, 11, 23), 'Labor Thanksgiving Day');

  const sortedNat = Array.from(baseNational.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  for (const [dt, name] of sortedNat) {
    holidays.set(dt, name);
  }
  for (const [dt, name] of sortedNat) {
    const [yStr, mStr, dStr] = dt.split('-');
    if (dayOfWeek(Number(yStr), Number(mStr), Number(dStr)) === 0) {
      let sub = addCalendarDays(dt, 1);
      while (baseNational.has(sub)) {
        sub = addCalendarDays(sub, 1);
      }
      holidays.set(sub, `${name} (Substitute)`);
    }
  }
  for (const [dt] of sortedNat) {
    const mid = addCalendarDays(dt, 1);
    const after = addCalendarDays(dt, 2);
    const [yStr, mStr, dStr] = mid.split('-');
    const dow = dayOfWeek(Number(yStr), Number(mStr), Number(dStr));
    if (dow >= 1 && dow <= 6 && !holidays.has(mid) && baseNational.has(after)) {
      holidays.set(mid, "Citizens' Holiday");
    }
  }

  return { holidays, earlyCloses: new Map() };
}

export const HKEX_SUPPORTED_YEAR_RANGE = [2023, 2030] as const;

const HKEX_LUNAR_HOLIDAYS: Record<number, readonly [string, string][]> = {
  2023: [
    ['2023-01-22', 'Lunar New Year Day'],
    ['2023-01-23', 'Second Day of Lunar New Year'],
    ['2023-01-24', 'Third Day of Lunar New Year'],
    ['2023-01-25', 'Fourth Day of Lunar New Year'],
    ['2023-04-05', 'Ching Ming Festival'],
    ['2023-05-26', "Buddha's Birthday"],
    ['2023-06-22', 'Tuen Ng Festival'],
    ['2023-09-30', 'Day Following Mid-Autumn Festival'],
    ['2023-10-23', 'Chung Yeung Festival'],
  ],
  2024: [
    ['2024-02-10', 'Lunar New Year Day'],
    ['2024-02-12', 'Lunar New Year Holiday'],
    ['2024-02-13', 'Lunar New Year Holiday'],
    ['2024-04-04', 'Ching Ming Festival'],
    ['2024-05-15', "Buddha's Birthday"],
    ['2024-06-10', 'Tuen Ng Festival'],
    ['2024-09-18', 'Day Following Mid-Autumn Festival'],
    ['2024-10-11', 'Chung Yeung Festival'],
  ],
  2025: [
    ['2025-01-29', 'Lunar New Year Day'],
    ['2025-01-30', 'Second Day of Lunar New Year'],
    ['2025-01-31', 'Third Day of Lunar New Year'],
    ['2025-04-04', 'Ching Ming Festival'],
    ['2025-05-05', "Buddha's Birthday"],
    ['2025-05-31', 'Tuen Ng Festival'],
    ['2025-10-07', 'Day Following Mid-Autumn Festival'],
    ['2025-10-29', 'Chung Yeung Festival'],
  ],
  2026: [
    ['2026-02-17', 'Lunar New Year Day'],
    ['2026-02-18', 'Second Day of Lunar New Year'],
    ['2026-02-19', 'Third Day of Lunar New Year'],
    ['2026-04-06', 'Day Following Ching Ming Festival'],
    ['2026-05-25', "Day Following Buddha's Birthday"],
    ['2026-06-19', 'Tuen Ng Festival'],
    ['2026-09-26', 'Day Following Mid-Autumn Festival'],
    ['2026-10-19', 'Day Following Chung Yeung Festival'],
  ],
  2027: [
    ['2027-02-06', 'Lunar New Year Day'],
    ['2027-02-08', 'Third Day of Lunar New Year'],
    ['2027-02-09', 'Fourth Day of Lunar New Year'],
    ['2027-04-05', 'Ching Ming Festival'],
    ['2027-05-13', "Buddha's Birthday"],
    ['2027-06-09', 'Tuen Ng Festival'],
    ['2027-09-16', 'Day Following Mid-Autumn Festival'],
    ['2027-10-08', 'Chung Yeung Festival'],
  ],
  2028: [
    ['2028-01-26', 'Lunar New Year Day'],
    ['2028-01-27', 'Second Day of Lunar New Year'],
    ['2028-01-28', 'Third Day of Lunar New Year'],
    ['2028-04-04', 'Ching Ming Festival'],
    ['2028-05-02', "Buddha's Birthday"],
    ['2028-05-29', 'Day Following Tuen Ng Festival'],
    ['2028-10-04', 'Day Following Mid-Autumn Festival'],
    ['2028-10-26', 'Chung Yeung Festival'],
  ],
  2029: [
    ['2029-02-13', 'Lunar New Year Day'],
    ['2029-02-14', 'Second Day of Lunar New Year'],
    ['2029-02-15', 'Third Day of Lunar New Year'],
    ['2029-04-04', 'Ching Ming Festival'],
    ['2029-05-21', "Day Following Buddha's Birthday"],
    ['2029-06-16', 'Tuen Ng Festival'],
    ['2029-09-24', 'Day Following Mid-Autumn Festival'],
    ['2029-10-16', 'Chung Yeung Festival'],
  ],
  2030: [
    ['2030-02-03', 'Lunar New Year Day'],
    ['2030-02-04', 'Second Day of Lunar New Year'],
    ['2030-02-05', 'Third Day of Lunar New Year'],
    ['2030-02-06', 'Fourth Day of Lunar New Year'],
    ['2030-04-05', 'Ching Ming Festival'],
    ['2030-05-09', "Buddha's Birthday"],
    ['2030-06-05', 'Tuen Ng Festival'],
    ['2030-09-13', 'Day Following Mid-Autumn Festival'],
    ['2030-10-05', 'Chung Yeung Festival'],
  ],
};

export function buildHkexYear(year: number): YearSchedule {
  const lunarRows = HKEX_LUNAR_HOLIDAYS[year];
  if (!lunarRows) {
    throw new RangeError(
      `HKEX (XHKG) lunar holiday schedule is supported for years ${HKEX_SUPPORTED_YEAR_RANGE[0]}..${HKEX_SUPPORTED_YEAR_RANGE[1]}, got ${year}`,
    );
  }
  const holidays = new Map<string, string>();
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();

  const ny = observeHkSundayOnly(year, 1, 1);
  if (ny) holidays.set(ny, "New Year's Day");
  const e = easterSunday(year);
  const eStr = formatIsoDate(e.year, e.month, e.day);
  holidays.set(addCalendarDays(eStr, -2), 'Good Friday');
  holidays.set(addCalendarDays(eStr, 1), 'Easter Monday');
  const labour = observeHkSundayOnly(year, 5, 1);
  if (labour) holidays.set(labour, 'Labour Day');
  const hksar = observeHkSundayOnly(year, 7, 1);
  if (hksar) holidays.set(hksar, 'HKSAR Establishment Day');
  const nat = observeHkSundayOnly(year, 10, 1);
  if (nat) holidays.set(nat, 'National Day');
  addHkChristmasHolidays(holidays, year);

  for (const [iso, label] of lunarRows) {
    const [yS, mS, dS] = iso.split('-');
    const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
    if (dow >= 1 && dow <= 5) {
      holidays.set(iso, label);
    }
  }
  const lnyFirst = lunarRows[0]?.[0];
  if (lnyFirst) {
    const lnyEve = addCalendarDays(lnyFirst, -1);
    const [yS, mS, dS] = lnyEve.split('-');
    const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
    if (dow >= 1 && dow <= 5 && !holidays.has(lnyEve)) {
      earlyCloses.set(lnyEve, { closeLocal: '12:00', reason: "Lunar New Year's Eve" });
    }
  }

  for (const [m, d, label] of [
    [12, 24, 'Christmas Eve'],
    [12, 31, "New Year's Eve"],
  ] as const) {
    const iso = formatIsoDate(year, m, d);
    const dow = dayOfWeek(year, m, d);
    if (dow >= 1 && dow <= 5 && !holidays.has(iso)) {
      earlyCloses.set(iso, { closeLocal: '12:00', reason: label });
    }
  }
  return { holidays, earlyCloses };
}
