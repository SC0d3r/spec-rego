// G04-calendar shared helpers. tzTime reads OPA's time operand: a number of nanoseconds or
// [nanoseconds, zone] (and, for format, a layout third element), giving an int64 instant and the
// zone name. A number's int64 reading is Go's big.Float at 64 bits: any decimal that rounds to a
// whole number inside int64 is taken, anything else is OPA's "timestamp too big". Zones are the
// names the design's cases use; an unknown name is OPA's "unknown time zone <name>". Civil fields
// come from L090's UTC civilOf shifted by the zone offset; US and London summer-time transitions
// follow their statutory Sunday rules.

import { builtinError, operandTypeError } from '../../core/operands.js';
import { isNumber, isString } from '../../core/value.js';
import { civilOf } from '../time-rfc3339.js';

export const NS = 1000000000n;
export const MIN_NS = -9223372036854775808n;
export const MAX_NS = 9223372036854775807n;

const EITHER = 'either number (ns) or [number (ns), string (tz)]';
const MAX_INT64 = 9223372036854775807n;
const MIN_INT64 = -9223372036854775808n;
const FIXED = Object.freeze({
  'Asia/Shanghai': 28800,
  'Asia/Kolkata': 19800,
  'Asia/Tokyo': 32400,
  'Asia/Singapore': 28800,
});
const US_STD = Object.freeze({
  'America/New_York': -5,
  'America/Los_Angeles': -8,
  'America/Chicago': -6,
  'America/Denver': -7,
});
const MONTH_LENGTHS = Object.freeze([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);

/** Floor division of two BigInts. */
export function floorDiv(a, b) {
  const q = a / b;
  return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q;
}

/** Whether `y` is a Gregorian leap year. */
export function isLeapYear(y) {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
}

/** Days in a numbered month of a year. */
export function monthLength(y, m) {
  return m === 2 && isLeapYear(y) ? 29 : MONTH_LENGTHS[m - 1];
}

/** Days from 1970-01-01 to year-month-day (proleptic Gregorian), as a BigInt for any year size. */
function dayNumber(year, m, day) {
  const y = year - (m <= 2 ? 1n : 0n);
  const era = floorDiv(y, 400n);
  const yoe = y - era * 400n;
  const mp = BigInt(m <= 2 ? m + 9 : m - 3);
  const doy = (153n * mp + 2n) / 5n + day - 1n;
  const doe = yoe * 365n + yoe / 4n - yoe / 100n + doy;
  return era * 146097n + doe - 719468n;
}

/** Days from 1970-01-01 to a small year-month-day as a Number. */
function dayNum(year, m, day) {
  return Number(dayNumber(BigInt(year), m, BigInt(day)));
}

/** Weekday of a date, 0 = Sunday. */
function weekdayOf(year, m, day) {
  return (((dayNum(year, m, day) + 4) % 7) + 7) % 7;
}

/** The day of the `nth` weekday in a month; nth -1 is the last such weekday. */
function nthWeekday(year, m, weekday, nth) {
  if (nth > 0) {
    const first = weekdayOf(year, m, 1);
    return 1 + ((weekday - first + 7) % 7) + 7 * (nth - 1);
  }
  const lastDay = monthLength(year, m);
  const last = weekdayOf(year, m, lastDay);
  return lastDay - ((last - weekday + 7) % 7);
}

function usOffsetSeconds(zone, year, ns) {
  const std = US_STD[zone];
  let startMonth = 3;
  let startNth = 2;
  let endMonth = 11;
  let endNth = 1;
  if (year < 2007) {
    startMonth = 4;
    startNth = year >= 1987 ? 1 : -1;
    endMonth = 10;
    endNth = -1;
  }
  const startDay = nthWeekday(year, startMonth, 0, startNth);
  const endDay = nthWeekday(year, endMonth, 0, endNth);
  const startSec = dayNum(year, startMonth, startDay) * 86400 + (2 - std) * 3600;
  const endSec = dayNum(year, endMonth, endDay) * 86400 + (1 - std) * 3600;
  const active = ns >= BigInt(startSec) * NS && ns < BigInt(endSec) * NS;
  return (active ? std + 1 : std) * 3600;
}

function londonOffsetSeconds(year, ns) {
  const startDay = nthWeekday(year, 3, 0, -1);
  const endDay = nthWeekday(year, 10, 0, -1);
  const startSec = dayNum(year, 3, startDay) * 86400 + 3600;
  const endSec = dayNum(year, 10, endDay) * 86400 + 3600;
  const active = ns >= BigInt(startSec) * NS && ns < BigInt(endSec) * NS;
  return active ? 3600 : 0;
}

/** The zone offset in seconds at the instant `ns`. */
function offsetSeconds(loc, ns) {
  if (loc === 'UTC' || loc === 'Local') return 0;
  const fixed = FIXED[loc];
  if (fixed !== undefined) return fixed;
  const year = civilOf(ns).year;
  if (loc === 'Europe/London') return londonOffsetSeconds(year, ns);
  return usOffsetSeconds(loc, year, ns);
}

/** The civil time {year, month, day, hour, minute, second, nanos, weekday, yday} of `ns` in `loc`. */
export function civilAt(ns, loc) {
  const off = offsetSeconds(loc, ns);
  return civilOf(off === 0 ? ns : ns + BigInt(off) * NS);
}

function bitLength(x) {
  return x.toString(2).length;
}

function parseDecimal(text) {
  const m = /^(-?)([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(text);
  const frac = m[3] ?? '';
  const digits = (m[2] + frac).replace(/^0+/, '');
  const exp = Number(m[4] ?? '0') - frac.length;
  return { negative: m[1] === '-', digits, exp };
}

function scaleDecimal(digits, exp) {
  const d = BigInt(digits);
  if (exp >= 0) return { n: d * 10n ** BigInt(exp), q: 1n };
  return { n: d, q: 10n ** BigInt(-exp) };
}

function roundToMantissa(n, q) {
  const atLeast = (k) => (k >= 0 ? n >= q << BigInt(k) : n << BigInt(-k) >= q);
  let e = bitLength(n) - bitLength(q);
  while (!atLeast(e)) e -= 1;
  while (atLeast(e + 1)) e += 1;
  if (e > 63) return null;
  const shift = BigInt(63 - e);
  const scaled = n << shift;
  let mant = scaled / q;
  const rem = scaled % q;
  const twice = rem * 2n;
  if (twice > q || (twice === q && mant % 2n === 1n)) mant += 1n;
  return { shift, mant };
}

/** The int64 reading of a decimal number text under Go's 64-bit big.Float, or null when not exact. */
function decimalToInt64(text) {
  const { negative, digits, exp } = parseDecimal(text);
  if (digits === '') return 0n;
  const order = digits.length - 1 + exp;
  if (order < 0 || order > 18) return null;
  if (!Number.isFinite(exp) || Math.abs(exp) > 600 || digits.length > 600) return null;
  const { n, q } = scaleDecimal(digits, exp);
  const rounded = roundToMantissa(n, q);
  if (rounded === null) return null;
  const { shift, mant } = rounded;
  if (shift > 0n && mant % (1n << shift) !== 0n) return null;
  let value = mant >> shift;
  if (negative) value = -value;
  if (value > MAX_INT64 || value < MIN_INT64) return null;
  return value;
}

/** The canonical zone name for a Rego zone string, or OPA's unknown-zone error. */
function zoneName(name, tz) {
  if (tz === '' || tz === 'UTC') return 'UTC';
  if (tz === 'Local') return 'Local';
  if (FIXED[tz] !== undefined || US_STD[tz] !== undefined) return tz;
  if (tz === 'Europe/London') return tz;
  throw builtinError(name, `unknown time zone ${tz}`);
}

/** OPA's tzTime: {ns: BigInt int64, loc: zone name} for the operand `value`. */
export function tzTime(name, value) {
  let number;
  let loc = 'UTC';
  if (Array.isArray(value)) {
    if (value.length === 0) throw operandTypeError(name, 1, value, EITHER);
    if (!isNumber(value[0])) throw operandTypeError(name, 1, value[0], 'number');
    number = value[0];
    if (value.length > 1) {
      if (!isString(value[1])) throw operandTypeError(name, 1, value[1], 'string');
      loc = zoneName(name, value[1]);
    }
    if (value.length > 2 && !isString(value[2])) throw operandTypeError(name, 1, value[2], 'string');
  } else if (isNumber(value)) {
    number = value;
  } else {
    throw operandTypeError(name, 1, value, EITHER);
  }
  const ns = decimalToInt64(number.text);
  if (ns === null) throw builtinError(name, 'timestamp too big');
  return { ns, loc };
}

/** The instant in nanoseconds of local civil fields in `loc`, for normalized month 1..12. */
export function instantOfLocal(loc, year, month, day, hour, minute, second, nanos) {
  const localSec = dayNumber(year, month, day) * 86400n + BigInt(hour * 3600 + minute * 60 + second);
  const fixed = FIXED[loc];
  if (loc === 'UTC' || loc === 'Local') return localSec * NS + BigInt(nanos);
  if (fixed !== undefined) return (localSec - BigInt(fixed)) * NS + BigInt(nanos);
  if (year < 1670n || year > 2270n) return (localSec - BigInt((US_STD[loc] ?? 0) * 3600)) * NS + BigInt(nanos);
  const stdHours = US_STD[loc] ?? 0;
  const guess = (localSec - BigInt(stdHours * 3600)) * NS + BigInt(nanos);
  const off = offsetSeconds(loc, guess);
  return (localSec - BigInt(off)) * NS + BigInt(nanos);
}
