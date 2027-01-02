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
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 2), `${name1} (Observed)`);
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 3), `${name2} (Observed)`);
  } else if (dow1 === 0) {
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 1), name2);
    holidays.set(addCalendarDays(formatIsoDate(year, month, day1), 2), `${name1} (Observed)`);
  } else if (dow1 === 5) {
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

function observeSundayOnly(year: number, month: number, day: number): string | null {
  const dow = dayOfWeek(year, month, day);
  if (dow === 6) return null;
  if (dow === 0) return addCalendarDays(formatIsoDate(year, month, day), 1);
  return formatIsoDate(year, month, day);
}

function addHkChristmasHolidays(holidays: Map<string, string>, year: number): void {
  const dow25 = dayOfWeek(year, 12, 25);
  if (dow25 === 6) {
    holidays.set(formatIsoDate(year, 12, 27), 'First Weekday after Christmas');
  } else if (dow25 === 0) {
    holidays.set(formatIsoDate(year, 12, 26), 'First Weekday after Christmas');
    holidays.set(formatIsoDate(year, 12, 27), 'Second Weekday after Christmas');
  } else if (dow25 === 5) {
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

/**
 * Australian Securities Exchange (`XASX`, `Australia/Sydney`, `10:00–16:00` local, `14:10` early closes).
 * ANZAC Day (Apr 25) closes ASX only when Apr 25 falls on Mon–Fri (no Monday substitute).
 */
export function buildAustraliaAsxYear(year: number): YearSchedule {
  const holidays = new Map<string, string>();
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();

  holidays.set(observeNextMonday(year, 1, 1), "New Year's Day");
  holidays.set(observeNextMonday(year, 1, 26), 'Australia Day');

  const e = easterSunday(year);
  const eStr = formatIsoDate(e.year, e.month, e.day);
  holidays.set(addCalendarDays(eStr, -2), 'Good Friday');
  holidays.set(addCalendarDays(eStr, 1), 'Easter Monday');

  const anzacDow = dayOfWeek(year, 4, 25);
  if (anzacDow >= 1 && anzacDow <= 5) {
    holidays.set(formatIsoDate(year, 4, 25), 'ANZAC Day');
  }

  holidays.set(nthWeekdayOfMonth(year, 6, 1, 2), "King's Birthday");
  addWeekendSubstitutePair(holidays, year, 12, 25, 'Christmas Day', 'Boxing Day');

  if (year === 2022) {
    holidays.set('2022-09-22', 'National Day of Mourning (Queen Elizabeth II)');
  }

  for (const [m, d, label] of [
    [12, 24, 'Last Business Day before Christmas'],
    [12, 31, 'Last Business Day of Year'],
  ] as const) {
    const iso = formatIsoDate(year, m, d);
    const dow = dayOfWeek(year, m, d);
    if (dow >= 1 && dow <= 5 && !holidays.has(iso)) {
      earlyCloses.set(iso, { closeLocal: '14:10', reason: label });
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

  const vernalDay = Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  const autumnalDay = Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  baseNational.set(formatIsoDate(year, 3, vernalDay), 'Vernal Equinox Day');
  baseNational.set(formatIsoDate(year, 4, 29), 'Showa Day');
  baseNational.set(formatIsoDate(year, 5, 3), 'Constitution Memorial Day');
  baseNational.set(formatIsoDate(year, 5, 4), 'Greenery Day');
  baseNational.set(formatIsoDate(year, 5, 5), "Children's Day");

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

export const HKEX_SUPPORTED_YEAR_RANGE = [2010, 2030] as const;

const HKEX_LUNAR_HOLIDAYS: Record<number, readonly [string, string][]> = {
  2010: [
    ['2010-02-14', 'Lunar New Year Day'],
    ['2010-02-15', 'Second Day of Lunar New Year'],
    ['2010-02-16', 'Third Day of Lunar New Year'],
    ['2010-04-06', 'Day Following Ching Ming Festival'],
    ['2010-05-21', "Buddha's Birthday"],
    ['2010-06-16', 'Tuen Ng Festival'],
    ['2010-09-23', 'Day Following Mid-Autumn Festival'],
    ['2010-10-16', 'Chung Yeung Festival'],
  ],
  2011: [
    ['2011-02-03', 'Lunar New Year Day'],
    ['2011-02-04', 'Second Day of Lunar New Year'],
    ['2011-02-05', 'Third Day of Lunar New Year'],
    ['2011-04-05', 'Ching Ming Festival'],
    ['2011-05-10', "Buddha's Birthday"],
    ['2011-06-06', 'Tuen Ng Festival'],
    ['2011-09-13', 'Day Following Mid-Autumn Festival'],
    ['2011-10-05', 'Chung Yeung Festival'],
  ],
  2012: [
    ['2012-01-22', 'Lunar New Year Day'],
    ['2012-01-23', 'Second Day of Lunar New Year'],
    ['2012-01-24', 'Third Day of Lunar New Year'],
    ['2012-01-25', 'Fourth Day of Lunar New Year'],
    ['2012-04-04', 'Ching Ming Festival'],
    ['2012-04-28', "Buddha's Birthday"],
    ['2012-06-23', 'Tuen Ng Festival'],
    ['2012-10-01', 'Day Following Mid-Autumn Festival'],
    ['2012-10-23', 'Chung Yeung Festival'],
  ],
  2013: [
    ['2013-02-10', 'Lunar New Year Day'],
    ['2013-02-11', 'Second Day of Lunar New Year'],
    ['2013-02-12', 'Third Day of Lunar New Year'],
    ['2013-02-13', 'Fourth Day of Lunar New Year'],
    ['2013-04-04', 'Ching Ming Festival'],
    ['2013-05-17', "Buddha's Birthday"],
    ['2013-06-12', 'Tuen Ng Festival'],
    ['2013-09-20', 'Day Following Mid-Autumn Festival'],
    ['2013-10-14', 'Day Following Chung Yeung Festival'],
  ],
  2014: [
    ['2014-01-31', 'Lunar New Year Day'],
    ['2014-02-01', 'Second Day of Lunar New Year'],
    ['2014-02-03', 'Fourth Day of Lunar New Year'],
    ['2014-04-05', 'Ching Ming Festival'],
    ['2014-05-06', "Buddha's Birthday"],
    ['2014-06-02', 'Tuen Ng Festival'],
    ['2014-09-09', 'Day Following Mid-Autumn Festival'],
    ['2014-10-02', 'Chung Yeung Festival'],
  ],
  2015: [
    ['2015-02-19', 'Lunar New Year Day'],
    ['2015-02-20', 'Second Day of Lunar New Year'],
    ['2015-02-21', 'Third Day of Lunar New Year'],
    ['2015-04-07', 'Day Following Ching Ming Festival'],
    ['2015-05-25', "Buddha's Birthday"],
    ['2015-06-20', 'Tuen Ng Festival'],
    ['2015-09-03', '70th Anniversary Victory Day'],
    ['2015-09-28', 'Day Following Mid-Autumn Festival'],
    ['2015-10-21', 'Chung Yeung Festival'],
  ],
  2016: [
    ['2016-02-08', 'Lunar New Year Day'],
    ['2016-02-09', 'Second Day of Lunar New Year'],
    ['2016-02-10', 'Third Day of Lunar New Year'],
    ['2016-04-04', 'Ching Ming Festival'],
    ['2016-05-14', "Buddha's Birthday"],
    ['2016-06-09', 'Tuen Ng Festival'],
    ['2016-09-16', 'Day Following Mid-Autumn Festival'],
    ['2016-10-10', 'Day Following Chung Yeung Festival'],
  ],
  2017: [
    ['2017-01-28', 'Lunar New Year Day'],
    ['2017-01-30', 'Third Day of Lunar New Year'],
    ['2017-01-31', 'Fourth Day of Lunar New Year'],
    ['2017-04-04', 'Ching Ming Festival'],
    ['2017-05-03', "Buddha's Birthday"],
    ['2017-05-30', 'Tuen Ng Festival'],
    ['2017-10-05', 'Day Following Mid-Autumn Festival'],
    ['2017-10-28', 'Chung Yeung Festival'],
  ],
  2018: [
    ['2018-02-16', 'Lunar New Year Day'],
    ['2018-02-17', 'Second Day of Lunar New Year'],
    ['2018-02-19', 'Fourth Day of Lunar New Year'],
    ['2018-04-05', 'Ching Ming Festival'],
    ['2018-05-22', "Buddha's Birthday"],
    ['2018-06-18', 'Tuen Ng Festival'],
    ['2018-09-25', 'Day Following Mid-Autumn Festival'],
    ['2018-10-17', 'Chung Yeung Festival'],
  ],
  2019: [
    ['2019-02-05', 'Lunar New Year Day'],
    ['2019-02-06', 'Second Day of Lunar New Year'],
    ['2019-02-07', 'Third Day of Lunar New Year'],
    ['2019-04-05', 'Ching Ming Festival'],
    ['2019-05-13', "Day Following Buddha's Birthday"],
    ['2019-06-07', 'Tuen Ng Festival'],
    ['2019-09-14', 'Day Following Mid-Autumn Festival'],
    ['2019-10-07', 'Chung Yeung Festival'],
  ],
  2020: [
    ['2020-01-25', 'Lunar New Year Day'],
    ['2020-01-27', 'Third Day of Lunar New Year'],
    ['2020-01-28', 'Fourth Day of Lunar New Year'],
    ['2020-04-04', 'Ching Ming Festival'],
    ['2020-04-30', "Buddha's Birthday"],
    ['2020-06-25', 'Tuen Ng Festival'],
    ['2020-10-02', 'Day Following Mid-Autumn Festival'],
    ['2020-10-26', 'Day Following Chung Yeung Festival'],
  ],
  2021: [
    ['2021-02-12', 'Lunar New Year Day'],
    ['2021-02-13', 'Second Day of Lunar New Year'],
    ['2021-02-15', 'Fourth Day of Lunar New Year'],
    ['2021-04-05', 'Day Following Ching Ming Festival'],
    ['2021-05-19', "Buddha's Birthday"],
    ['2021-06-14', 'Tuen Ng Festival'],
    ['2021-09-22', 'Day Following Mid-Autumn Festival'],
    ['2021-10-14', 'Chung Yeung Festival'],
  ],
  2022: [
    ['2022-02-01', 'Lunar New Year Day'],
    ['2022-02-02', 'Second Day of Lunar New Year'],
    ['2022-02-03', 'Third Day of Lunar New Year'],
    ['2022-04-05', 'Ching Ming Festival'],
    ['2022-05-09', "Day Following Buddha's Birthday"],
    ['2022-06-03', 'Tuen Ng Festival'],
    ['2022-09-12', 'Second Day Following Mid-Autumn Festival'],
    ['2022-10-04', 'Chung Yeung Festival'],
  ],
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

// Lunar New Year Day 1 (used across HKEX, KRX, and SGX 2010..2030)
const LNY_DAY1: Record<number, string> = {
  2010: '2010-02-14',
  2011: '2011-02-03',
  2012: '2012-01-23',
  2013: '2013-02-10',
  2014: '2014-01-31',
  2015: '2015-02-19',
  2016: '2016-02-08',
  2017: '2017-01-28',
  2018: '2018-02-16',
  2019: '2019-02-05',
  2020: '2020-01-25',
  2021: '2021-02-12',
  2022: '2022-02-01',
  2023: '2023-01-22',
  2024: '2024-02-10',
  2025: '2025-01-29',
  2026: '2026-02-17',
  2027: '2027-02-06',
  2028: '2028-01-26',
  2029: '2029-02-13',
  2030: '2030-02-03',
};

const KRX_CHUSEOK_DAY: Record<number, string> = {
  2010: '2010-09-22',
  2011: '2011-09-12',
  2012: '2012-09-30',
  2013: '2013-09-19',
  2014: '2014-09-08',
  2015: '2015-09-27',
  2016: '2016-09-15',
  2017: '2017-10-04',
  2018: '2018-09-24',
  2019: '2019-09-13',
  2020: '2020-10-01',
  2021: '2021-09-21',
  2022: '2022-09-10',
  2023: '2023-09-29',
  2024: '2024-09-17',
  2025: '2025-10-06',
  2026: '2026-09-25',
  2027: '2027-09-15',
  2028: '2028-10-03',
  2029: '2029-09-22',
  2030: '2030-09-12',
};

const KRX_BUDDHA_BIRTHDAY: Record<number, string> = {
  2010: '2010-05-21',
  2011: '2011-05-10',
  2012: '2012-05-28',
  2013: '2013-05-17',
  2014: '2014-05-06',
  2015: '2015-05-25',
  2016: '2016-05-14',
  2017: '2017-05-03',
  2018: '2018-05-22',
  2019: '2019-05-12',
  2020: '2020-04-30',
  2021: '2021-05-19',
  2022: '2022-05-08',
  2023: '2023-05-27',
  2024: '2024-05-15',
  2025: '2025-05-05',
  2026: '2026-05-24',
  2027: '2027-05-13',
  2028: '2028-05-02',
  2029: '2029-05-20',
  2030: '2030-05-09',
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

  const ny = observeSundayOnly(year, 1, 1);
  if (ny) holidays.set(ny, "New Year's Day");
  const e = easterSunday(year);
  const eStr = formatIsoDate(e.year, e.month, e.day);
  holidays.set(addCalendarDays(eStr, -2), 'Good Friday');
  holidays.set(addCalendarDays(eStr, 1), 'Easter Monday');
  const labour = observeSundayOnly(year, 5, 1);
  if (labour) holidays.set(labour, 'Labour Day');
  const hksar = observeSundayOnly(year, 7, 1);
  if (hksar) holidays.set(hksar, 'HKSAR Establishment Day');
  const nat = observeSundayOnly(year, 10, 1);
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

/**
 * Korea Exchange (`XKRX`, `Asia/Seoul`, supported years `2010..2030`).
 */
export function buildKoreaKrxYear(year: number): YearSchedule {
  const seollal = LNY_DAY1[year];
  const chuseok = KRX_CHUSEOK_DAY[year];
  const buddha = KRX_BUDDHA_BIRTHDAY[year];
  if (!seollal || !chuseok || !buddha) {
    throw new RangeError(`KRX (XKRX) lunar holiday schedule is supported for years 2010..2030, got ${year}`);
  }
  const holidays = new Map<string, string>();

  const addKrxFixed = (m: number, d: number, label: string, subFromYear: number | null): void => {
    const iso = formatIsoDate(year, m, d);
    const dow = dayOfWeek(year, m, d);
    if (dow >= 1 && dow <= 5) {
      holidays.set(iso, label);
    } else if (subFromYear !== null && year >= subFromYear) {
      let sub = addCalendarDays(iso, dow === 6 ? 2 : 1);
      while (holidays.has(sub)) sub = addCalendarDays(sub, 1);
      holidays.set(sub, `${label} (Substitute)`);
    }
  };

  addKrxFixed(1, 1, "New Year's Day", null);
  addKrxFixed(3, 1, 'Independence Movement Day', 2022);
  addKrxFixed(5, 1, "Workers' Day", null);
  addKrxFixed(5, 5, "Children's Day", 2014);
  addKrxFixed(6, 6, 'Memorial Day', null);
  addKrxFixed(8, 15, 'Liberation Day', 2021);
  addKrxFixed(10, 3, 'National Foundation Day', 2021);
  addKrxFixed(10, 9, 'Hangul Day', 2021);
  addKrxFixed(12, 25, 'Christmas Day', 2023);

  const addThreeDayLunar = (centerIso: string, label: string, subEnabled: boolean): void => {
    const days = [addCalendarDays(centerIso, -1), centerIso, addCalendarDays(centerIso, 1)];
    let hitSundayOrDup = false;
    for (const d of days) {
      const [yS, mS, dS] = d.split('-');
      const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
      if (dow === 0 || holidays.has(d)) hitSundayOrDup = true;
      if (dow >= 1 && dow <= 5) holidays.set(d, label);
    }
    if (subEnabled && hitSundayOrDup) {
      let cand = addCalendarDays(centerIso, 2);
      while (true) {
        const [yS, mS, dS] = cand.split('-');
        const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
        if (dow >= 1 && dow <= 5 && !holidays.has(cand)) {
          holidays.set(cand, `${label} (Substitute)`);
          break;
        }
        cand = addCalendarDays(cand, 1);
      }
    }
  };

  addThreeDayLunar(seollal, 'Seollal (Lunar New Year)', year >= 2014);
  addThreeDayLunar(chuseok, 'Chuseok', year >= 2014);

  const [byS, bmS, bdS] = buddha.split('-');
  const bDow = dayOfWeek(Number(byS), Number(bmS), Number(bdS));
  if (bDow >= 1 && bDow <= 5) {
    holidays.set(buddha, "Buddha's Birthday");
  } else if (year >= 2023) {
    let sub = addCalendarDays(buddha, bDow === 6 ? 2 : 1);
    while (holidays.has(sub)) sub = addCalendarDays(sub, 1);
    holidays.set(sub, "Buddha's Birthday (Substitute)");
  }

  // KRX closes on the final business day of December (Dec 31, or preceding Friday if Dec 31 is weekend)
  let yearEnd = formatIsoDate(year, 12, 31);
  while (true) {
    const [yS, mS, dS] = yearEnd.split('-');
    const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
    if (dow >= 1 && dow <= 5 && !holidays.has(yearEnd)) {
      holidays.set(yearEnd, 'KRX Year-End Market Holiday');
      break;
    }
    yearEnd = addCalendarDays(yearEnd, -1);
  }

  return { holidays, earlyCloses: new Map() };
}

const SGX_FESTIVALS: Record<number, readonly [string, string][]> = {
  2010: [['2010-05-28', 'Vesak Day'], ['2010-09-10', 'Hari Raya Puasa'], ['2010-11-05', 'Deepavali'], ['2010-11-17', 'Hari Raya Haji']],
  2011: [['2011-05-17', 'Vesak Day'], ['2011-08-30', 'Hari Raya Puasa'], ['2011-10-26', 'Deepavali'], ['2011-11-07', 'Hari Raya Haji']],
  2012: [['2012-05-05', 'Vesak Day'], ['2012-08-20', 'Hari Raya Puasa'], ['2012-10-26', 'Hari Raya Haji'], ['2012-11-13', 'Deepavali']],
  2013: [['2013-05-24', 'Vesak Day'], ['2013-08-08', 'Hari Raya Puasa'], ['2013-10-15', 'Hari Raya Haji'], ['2013-11-02', 'Deepavali']],
  2014: [['2014-05-13', 'Vesak Day'], ['2014-07-28', 'Hari Raya Puasa'], ['2014-10-06', 'Hari Raya Haji'], ['2014-10-22', 'Deepavali']],
  2015: [['2015-06-01', 'Vesak Day'], ['2015-07-17', 'Hari Raya Puasa'], ['2015-09-24', 'Hari Raya Haji'], ['2015-11-10', 'Deepavali']],
  2016: [['2016-05-21', 'Vesak Day'], ['2016-07-06', 'Hari Raya Puasa'], ['2016-09-12', 'Hari Raya Haji'], ['2016-10-29', 'Deepavali']],
  2017: [['2017-05-10', 'Vesak Day'], ['2017-06-26', 'Hari Raya Puasa'], ['2017-09-01', 'Hari Raya Haji'], ['2017-10-18', 'Deepavali']],
  2018: [['2018-05-29', 'Vesak Day'], ['2018-06-15', 'Hari Raya Puasa'], ['2018-08-22', 'Hari Raya Haji'], ['2018-11-06', 'Deepavali']],
  2019: [['2019-05-20', 'Vesak Day'], ['2019-06-05', 'Hari Raya Puasa'], ['2019-08-12', 'Hari Raya Haji'], ['2019-10-28', 'Deepavali']],
  2020: [['2020-05-07', 'Vesak Day'], ['2020-05-25', 'Hari Raya Puasa'], ['2020-07-31', 'Hari Raya Haji'], ['2020-11-14', 'Deepavali']],
  2021: [['2021-05-13', 'Hari Raya Puasa'], ['2021-05-26', 'Vesak Day'], ['2021-07-20', 'Hari Raya Haji'], ['2021-11-04', 'Deepavali']],
  2022: [['2022-05-03', 'Hari Raya Puasa'], ['2022-05-16', 'Vesak Day'], ['2022-07-11', 'Hari Raya Haji'], ['2022-10-24', 'Deepavali']],
  2023: [['2023-04-22', 'Hari Raya Puasa'], ['2023-06-02', 'Vesak Day'], ['2023-06-29', 'Hari Raya Haji'], ['2023-11-13', 'Deepavali']],
  2024: [['2024-04-10', 'Hari Raya Puasa'], ['2024-05-22', 'Vesak Day'], ['2024-06-17', 'Hari Raya Haji'], ['2024-10-31', 'Deepavali']],
  2025: [['2025-03-31', 'Hari Raya Puasa'], ['2025-05-12', 'Vesak Day'], ['2025-06-07', 'Hari Raya Haji'], ['2025-10-20', 'Deepavali']],
  2026: [['2026-03-21', 'Hari Raya Puasa'], ['2026-05-27', 'Hari Raya Haji'], ['2026-06-01', 'Vesak Day'], ['2026-11-09', 'Deepavali']],
  2027: [['2027-03-10', 'Hari Raya Puasa'], ['2027-05-17', 'Hari Raya Haji'], ['2027-05-20', 'Vesak Day'], ['2027-10-29', 'Deepavali']],
  2028: [['2028-02-27', 'Hari Raya Puasa'], ['2028-05-05', 'Hari Raya Haji'], ['2028-05-09', 'Vesak Day'], ['2028-10-17', 'Deepavali']],
  2029: [['2029-02-15', 'Hari Raya Puasa'], ['2029-04-24', 'Hari Raya Haji'], ['2029-05-27', 'Vesak Day'], ['2029-11-05', 'Deepavali']],
  2030: [['2030-02-05', 'Hari Raya Puasa'], ['2030-04-14', 'Hari Raya Haji'], ['2030-05-16', 'Vesak Day'], ['2030-10-26', 'Deepavali']],
};

/**
 * Singapore Exchange (`XSES`, `Asia/Singapore`, supported years `2010..2030`).
 */
export function buildSingaporeSgxYear(year: number): YearSchedule {
  const lny1 = LNY_DAY1[year];
  const fests = SGX_FESTIVALS[year];
  if (!lny1 || !fests) {
    throw new RangeError(`SGX (XSES) festival holiday schedule is supported for years 2010..2030, got ${year}`);
  }
  const holidays = new Map<string, string>();
  const earlyCloses = new Map<string, { closeLocal: string; reason: string }>();

  for (const [m, d, label] of [
    [1, 1, "New Year's Day"],
    [5, 1, 'Labour Day'],
    [8, 9, 'National Day'],
    [12, 25, 'Christmas Day'],
  ] as const) {
    const obs = observeSundayOnly(year, m, d);
    if (obs) holidays.set(obs, label);
  }

  const e = easterSunday(year);
  holidays.set(addCalendarDays(formatIsoDate(e.year, e.month, e.day), -2), 'Good Friday');

  const lny2 = addCalendarDays(lny1, 1);
  for (const [iso, label] of [
    [lny1, 'Chinese New Year (Day 1)'],
    [lny2, 'Chinese New Year (Day 2)'],
    ...fests,
  ] as const) {
    const [yS, mS, dS] = iso.split('-');
    const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
    if (dow >= 1 && dow <= 5) {
      holidays.set(iso, label);
    } else if (dow === 0) {
      let sub = addCalendarDays(iso, 1);
      while (holidays.has(sub)) sub = addCalendarDays(sub, 1);
      holidays.set(sub, `${label} (Observed)`);
    }
  }

  for (const [iso, label] of [
    [addCalendarDays(lny1, -1), "Chinese New Year's Eve"],
    [formatIsoDate(year, 12, 24), 'Christmas Eve'],
    [formatIsoDate(year, 12, 31), "New Year's Eve"],
  ] as const) {
    const [yS, mS, dS] = iso.split('-');
    const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
    if (dow >= 1 && dow <= 5 && !holidays.has(iso)) {
      earlyCloses.set(iso, { closeLocal: '12:00', reason: label });
    }
  }

  return { holidays, earlyCloses };
}

const NSE_DIWALI_AND_HOLI: Record<number, readonly [string, string][]> = {
  2010: [['2010-03-01', 'Holi'], ['2010-11-05', 'Diwali']],
  2011: [['2011-03-19', 'Holi'], ['2011-10-26', 'Diwali']],
  2012: [['2012-03-08', 'Holi'], ['2012-11-13', 'Diwali']],
  2013: [['2013-03-27', 'Holi'], ['2013-11-03', 'Diwali']],
  2014: [['2014-03-17', 'Holi'], ['2014-10-23', 'Diwali']],
  2015: [['2015-03-06', 'Holi'], ['2015-11-11', 'Diwali']],
  2016: [['2016-03-24', 'Holi'], ['2016-10-31', 'Diwali Balipratipada']],
  2017: [['2017-03-13', 'Holi'], ['2017-10-19', 'Diwali'], ['2017-10-20', 'Diwali Balipratipada']],
  2018: [['2018-03-02', 'Holi'], ['2018-11-07', 'Diwali'], ['2018-11-08', 'Diwali Balipratipada']],
  2019: [['2019-03-21', 'Holi'], ['2019-10-28', 'Diwali Balipratipada']],
  2020: [['2020-03-10', 'Holi'], ['2020-11-16', 'Diwali Balipratipada']],
  2021: [['2021-03-29', 'Holi'], ['2021-11-04', 'Diwali'], ['2021-11-05', 'Diwali Balipratipada']],
  2022: [['2022-03-18', 'Holi'], ['2022-10-24', 'Diwali'], ['2022-10-26', 'Diwali Balipratipada']],
  2023: [['2023-03-07', 'Holi'], ['2023-11-14', 'Diwali Balipratipada']],
  2024: [['2024-03-25', 'Holi'], ['2024-11-01', 'Diwali']],
  2025: [['2025-03-14', 'Holi'], ['2025-10-21', 'Diwali'], ['2025-10-22', 'Diwali Balipratipada']],
  2026: [['2026-03-03', 'Holi'], ['2026-11-10', 'Diwali Balipratipada']],
  2027: [['2027-03-22', 'Holi'], ['2027-10-29', 'Diwali']],
  2028: [['2028-03-13', 'Holi'], ['2028-10-17', 'Diwali']],
  2029: [['2029-03-01', 'Holi'], ['2029-11-05', 'Diwali']],
  2030: [['2030-03-20', 'Holi'], ['2030-10-28', 'Diwali Balipratipada']],
};

/**
 * National Stock Exchange of India (`XNSE`, `Asia/Kolkata`, `09:15–15:30` IST, supported years `2010..2030`).
 * NSE does not shift weekend national holidays to Monday.
 */
export function buildIndiaNseYear(year: number): YearSchedule {
  const fests = NSE_DIWALI_AND_HOLI[year];
  if (!fests) {
    throw new RangeError(`NSE India (XNSE) festival holiday schedule is supported for years 2010..2030, got ${year}`);
  }
  const holidays = new Map<string, string>();

  for (const [m, d, label] of [
    [1, 26, 'Republic Day'],
    [5, 1, 'Maharashtra Day'],
    [8, 15, 'Independence Day'],
    [10, 2, 'Mahatma Gandhi Jayanti'],
    [12, 25, 'Christmas Day'],
  ] as const) {
    const dow = dayOfWeek(year, m, d);
    if (dow >= 1 && dow <= 5) {
      holidays.set(formatIsoDate(year, m, d), label);
    }
  }

  const e = easterSunday(year);
  holidays.set(addCalendarDays(formatIsoDate(e.year, e.month, e.day), -2), 'Good Friday');

  for (const [iso, label] of fests) {
    const [yS, mS, dS] = iso.split('-');
    const dow = dayOfWeek(Number(yS), Number(mS), Number(dS));
    if (dow >= 1 && dow <= 5) {
      holidays.set(iso, label);
    }
  }

  return { holidays, earlyCloses: new Map() };
}
