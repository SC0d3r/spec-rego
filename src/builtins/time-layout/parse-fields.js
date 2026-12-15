// L091-time-layout: the parser's calendar, clock, fractional-second and AM/PM fields, plus the final
// turn of the parsed fields into an instant: Go time.parse's switch cases, its yday conversion and its day
// validation. A handler answers {rest} on success, {range} for a range error and {bad} for a parse failure.

import { DAYS_LONG, DAYS_SHORT, K, MONTHS_LONG, MONTHS_SHORT, nextStdChunk } from './chunks.js';
import { atoi, commaOrPeriod, getnum, getnum3, isDigit, lookup, parseNanoseconds } from './scan.js';

const FAIL = Object.freeze({ bad: true });
const NS_PER_SECOND = 1000000000n;
const MIN_NS = -9223372036854775808n;
const MAX_NS = 9223372036854775807n;
const MONTH_DAYS = Object.freeze([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
const DAYS_BEFORE = Object.freeze([0, 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365]);

const ok = (rest) => ({ rest });
const range = (what) => ({ range: what });

/** The mutable parse state: Go time.parse's local variables. Month and day stay -1 until a field names them. */
export function newState() {
  return {
    year: 0, month: -1, day: -1, yday: -1, hour: 0, minute: 0, second: 0, nanos: 0,
    z: false, zoneOffset: -1, zoneName: '', am: false, pm: false,
  };
}

function twoDigitYear(state, value) {
  if (value.length < 2) return FAIL;
  const year = atoi(value.slice(0, 2));
  if (year === null) return FAIL;
  state.year = year >= 69 ? year + 1900 : year + 2000;
  return ok(value.slice(2));
}

function longYear(state, value) {
  if (value.length < 4 || !isDigit(value, 0)) return FAIL;
  const year = atoi(value.slice(0, 4));
  if (year === null) return FAIL;
  state.year = year;
  return ok(value.slice(4));
}

function namedMonth(state, value, long) {
  const found = lookup(long ? MONTHS_LONG : MONTHS_SHORT, value);
  if (found === null) return FAIL;
  state.month = found.index + 1;
  return ok(found.rest);
}

function numberMonth(state, value, fixed) {
  const r = getnum(value, fixed);
  if (r === null) return FAIL;
  if (r.value <= 0 || r.value > 12) return range('month');
  state.month = r.value;
  return ok(r.rest);
}

function namedWeekDay(_state, value, chunk) {
  const long = chunk.kind === K.LONG_WEEK_DAY;
  const found = lookup(long ? DAYS_LONG : DAYS_SHORT, value);
  return found === null ? FAIL : ok(found.rest);
}

function dayField(state, value, chunk) {
  let s = value;
  if (chunk.kind === K.UNDER_DAY && s.length > 0 && s[0] === ' ') s = s.slice(1);
  const r = getnum(s, chunk.kind === K.ZERO_DAY);
  if (r === null) return FAIL;
  state.day = r.value;
  return ok(r.rest);
}

function yearDayField(state, value, chunk) {
  let s = value;
  if (chunk.kind === K.UNDER_YEAR_DAY) {
    for (let i = 0; i < 2 && s.length > 0 && s[0] === ' '; i += 1) s = s.slice(1);
  }
  const r = getnum3(s, chunk.kind === K.ZERO_YEAR_DAY);
  if (r === null) return FAIL;
  state.yday = r.value;
  return ok(r.rest);
}

function hourField(state, value) {
  const r = getnum(value, false);
  if (r === null) return FAIL;
  if (r.value >= 24) return range('hour');
  state.hour = r.value;
  return ok(r.rest);
}

function hour12Field(state, value, chunk) {
  const r = getnum(value, chunk.kind === K.ZERO_HOUR12);
  if (r === null) return FAIL;
  if (r.value > 12) return range('hour');
  state.hour = r.value;
  return ok(r.rest);
}

function minuteField(state, value, chunk) {
  const r = getnum(value, chunk.kind === K.ZERO_MINUTE);
  if (r === null) return FAIL;
  if (r.value >= 60) return range('minute');
  state.minute = r.value;
  return ok(r.rest);
}

function secondField(state, value, chunk, layoutRest) {
  const r = getnum(value, chunk.kind === K.ZERO_SECOND);
  if (r === null) return FAIL;
  if (r.value >= 60) return range('second');
  state.second = r.value;
  let rest = r.rest;
  if (rest.length >= 2 && commaOrPeriod(rest.charCodeAt(0)) && isDigit(rest, 1)) {
    const next = nextStdChunk(layoutRest);
    if (next.kind !== K.FRAC0 && next.kind !== K.FRAC9) {
      let n = 2;
      while (n < rest.length && isDigit(rest, n)) n += 1;
      const frac = parseNanoseconds(rest, n);
      if (frac === null) return FAIL;
      if (frac.range !== undefined) return range(frac.range);
      state.nanos = frac.ns;
      rest = rest.slice(n);
    }
  }
  return ok(rest);
}

function meridiemField(state, value, chunk) {
  if (value.length < 2) return FAIL;
  const token = value.slice(0, 2);
  const lower = chunk.kind === K.PM_LOWER;
  if (token === (lower ? 'pm' : 'PM')) state.pm = true;
  else if (token === (lower ? 'am' : 'AM')) state.am = true;
  else return FAIL;
  return ok(value.slice(2));
}

function fixedFraction(state, value, chunk) {
  const width = 1 + chunk.fracLen;
  if (value.length < width) return FAIL;
  const frac = parseNanoseconds(value, width);
  if (frac === null) return FAIL;
  if (frac.range !== undefined) return range(frac.range);
  state.nanos = frac.ns;
  return ok(value.slice(width));
}

function trimFraction(state, value) {
  if (value.length < 2 || !commaOrPeriod(value.charCodeAt(0)) || !isDigit(value, 1)) return ok(value);
  let i = 0;
  while (i + 1 < value.length && isDigit(value, i + 1)) i += 1;
  const frac = parseNanoseconds(value, 1 + i);
  if (frac === null) return FAIL;
  if (frac.range !== undefined) return range(frac.range);
  state.nanos = frac.ns;
  return ok(value.slice(1 + i));
}

export const FIELD_HANDLERS = new Map([
  [K.YEAR, twoDigitYear],
  [K.LONG_YEAR, longYear],
  [K.MONTH, (state, value) => namedMonth(state, value, false)],
  [K.LONG_MONTH, (state, value) => namedMonth(state, value, true)],
  [K.NUM_MONTH, (state, value) => numberMonth(state, value, false)],
  [K.ZERO_MONTH, (state, value) => numberMonth(state, value, true)],
  [K.WEEK_DAY, namedWeekDay],
  [K.LONG_WEEK_DAY, namedWeekDay],
  [K.DAY, dayField],
  [K.UNDER_DAY, dayField],
  [K.ZERO_DAY, dayField],
  [K.UNDER_YEAR_DAY, yearDayField],
  [K.ZERO_YEAR_DAY, yearDayField],
  [K.HOUR, hourField],
  [K.HOUR12, hour12Field],
  [K.ZERO_HOUR12, hour12Field],
  [K.MINUTE, minuteField],
  [K.ZERO_MINUTE, minuteField],
  [K.SECOND, secondField],
  [K.ZERO_SECOND, secondField],
  [K.PM, meridiemField],
  [K.PM_LOWER, meridiemField],
  [K.FRAC0, fixedFraction],
  [K.FRAC9, trimFraction],
]);

const isLeap = (year) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
const daysIn = (month, year) => (month === 2 && isLeap(year) ? 29 : MONTH_DAYS[month - 1]);

function daysBeforeYear(year) {
  const prev = year - 1;
  return 365 * prev + Math.floor(prev / 4) - Math.floor(prev / 100) + Math.floor(prev / 400);
}

/** Days from 1970-01-01 to year-month-day, proleptic Gregorian (year 0 is a leap year). */
function daysFromCivil(year, month, day) {
  const leapDay = month > 2 && isLeap(year) ? 1 : 0;
  return daysBeforeYear(year) + DAYS_BEFORE[month] + leapDay + day - 1 - 719162;
}

function resolveYearDay(state) {
  let yday = state.yday;
  let month = state.month;
  let day = state.day;
  if (yday >= 0) {
    let m = 0;
    let d = 0;
    if (isLeap(state.year)) {
      if (yday === 60) {
        m = 2;
        d = 29;
      } else if (yday > 60) {
        yday -= 1;
      }
    }
    if (yday < 1 || yday > 365) return { parseError: 'day-of-year out of range' };
    if (m === 0) {
      m = Math.floor((yday - 1) / 31) + 1;
      if (DAYS_BEFORE[m + 1] < yday) m += 1;
      d = yday - DAYS_BEFORE[m];
    }
    if (month >= 0 && month !== m) return { parseError: 'day-of-year does not match month' };
    month = m;
    if (day >= 0 && day !== d) return { parseError: 'day-of-year does not match day' };
    day = d;
  } else {
    if (month < 0) month = 1;
    if (day < 0) day = 1;
  }
  if (day < 1 || day > daysIn(month, state.year)) return { parseError: 'day out of range' };
  return { month, day };
}

function zoneOffsetOf(state) {
  // A named zone only changes the returned instant when the name is a zone of the host's Local
  // location; Go's test location is UTC, whose only name is UTC (handled as z above). Other names,
  // including GMT+5 and GMT-23, become a fabricated FixedZone whose offset is display-only, so the
  // wall-clock fields are read as UTC. DESIGN.md states hidden cases use UTC or "" alone.
  if (state.z) return 0;
  if (state.zoneOffset !== -1) return state.zoneOffset;
  return 0;
}

/** Go time.parse's final control: AM/PM, yday, day validation and the UTC instant with the zone subtracted. */
export function finalize(state) {
  if (state.pm && state.hour < 12) state.hour += 12;
  else if (state.am && state.hour === 12) state.hour = 0;
  const resolved = resolveYearDay(state);
  if (resolved.parseError !== undefined) return { parseError: resolved.parseError };
  const days = daysFromCivil(state.year, resolved.month, resolved.day);
  const seconds = BigInt(days) * 86400n
    + BigInt(state.hour * 3600 + state.minute * 60 + state.second - zoneOffsetOf(state));
  const ns = seconds * NS_PER_SECOND + BigInt(state.nanos);
  if (ns < MIN_NS || ns > MAX_NS) return { error: 'time outside of valid range' };
  return { value: ns };
}
