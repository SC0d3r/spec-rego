// L090-time-rfc3339: time.parse_rfc3339_ns in UTC. Its row is in DESIGN.md "Leaves".
//
// OPA's topdown/time.go parses the operand with Go's time.Parse(time.RFC3339, s) and answers the instant as Unix
// nanoseconds; an instant outside the int64 nanosecond window (1677-09-21T00:12:43.145224192Z through
// 2262-04-11T23:47:16.854775807Z) is the error "time outside of valid range". This file is Go's parse of that one
// layout, ported: the fixed fields (a one- or two-digit hour, two-digit month, day, minute and second), the
// fractional second the layout does not name but Go accepts after the seconds ('.' or ',', any number of digits,
// truncated to nine), a zone of 'Z' or a signed +-hh:mm offset (Go allows 24 offset hours and 60 offset minutes),
// the proleptic Gregorian calendar in UTC, and Go's ParseError texts letter for letter.
//
// civilOf(ns) is the civil calendar other leaves share: the UTC civil time of the nanoseconds `ns` (a bigint) as
// {year, month, day, hour, minute, second, nanos, weekday, yday}, with weekday 0 = Sunday and yday 1 = January 1st.

import { num } from '../core/number.js';
import { builtinError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isString } from '../core/value.js';

const NAME = 'time.parse_rfc3339_ns';
const LAYOUT = '2006-01-02T15:04:05Z07:00';
const NS_PER_SECOND = 1000000000n;
const MIN_NS = -9223372036854775808n;
const MAX_NS = 9223372036854775807n;
const HEX = '0123456789abcdef';
const MONTH_DAYS = Object.freeze([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);

const isDigit = (s, i) => i < s.length && s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57;

/** The UTF-8 bytes of one code point, as Go's quote walks a string's bytes. */
function utf8(codePoint) {
  if (codePoint < 0x80) return [codePoint];
  if (codePoint < 0x800) return [0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f)];
  if (codePoint < 0x10000) return [0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f)];
  return [0xf0 | (codePoint >> 18), 0x80 | ((codePoint >> 12) & 0x3f), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f)];
}

/** Go's time quote(): printable ASCII as itself, '"' and '\\' escaped, anything else as \xNN per UTF-8 byte. */
function quote(text) {
  let out = '"';
  for (const ch of text) {
    const codePoint = ch.codePointAt(0);
    if (codePoint < 0x20 || codePoint >= 0x80) {
      for (const byte of utf8(codePoint)) out += `\\x${HEX[byte >> 4]}${HEX[byte & 15]}`;
    } else if (ch === '"' || ch === '\\') out += `\\${ch}`;
    else out += ch;
  }
  return `${out}"`;
}

/** Go's getnum: one digit, or two digits when `fixed`, or one or two; null when there is no digit. */
function getnum(s, fixed) {
  if (!isDigit(s, 0)) return null;
  if (!isDigit(s, 1)) return fixed ? null : { value: s.charCodeAt(0) - 48, rest: s.slice(1) };
  return { value: (s.charCodeAt(0) - 48) * 10 + (s.charCodeAt(1) - 48), rest: s.slice(2) };
}

const parseFail = (layoutElem, valueElem) => ({ fail: { layoutElem, valueElem } });
const rangeFail = (what) => ({ fail: { range: what } });
const literal = (ch) => (s) => (s[0] === ch ? { value: null, rest: s.slice(1) } : parseFail(ch, s));

/** Go's stdLongYear: four digits, then atoi. */
function yearStep(s) {
  if (s.length < 4 || !isDigit(s, 0) || !isDigit(s, 1) || !isDigit(s, 2) || !isDigit(s, 3)) return parseFail('2006', s);
  return { value: Number(s.slice(0, 4)), rest: s.slice(4) };
}

function monthStep(s) {
  const r = getnum(s, true);
  if (r === null) return parseFail('01', s);
  return r.value <= 0 || 12 < r.value ? rangeFail('month') : r;
}

function dayStep(s) {
  const r = getnum(s, true);
  return r === null ? parseFail('02', s) : r;
}

function hourStep(s) {
  const r = getnum(s, false);
  if (r === null) return parseFail('15', s);
  return r.value < 0 || 24 <= r.value ? rangeFail('hour') : r;
}

function minuteStep(s) {
  const r = getnum(s, true);
  if (r === null) return parseFail('04', s);
  return r.value < 0 || 60 <= r.value ? rangeFail('minute') : r;
}

/** Go's parseNanoseconds over `count` bytes (the separator and the digits). */
function nanoseconds(value, count) {
  const take = count > 10 ? 10 : count;
  let ns = Number(value.slice(1, take));
  for (let scale = 10 - take; scale > 0; scale -= 1) ns *= 10;
  return ns;
}

/** The seconds field, which also takes the fractional second the RFC3339 layout does not name. */
function secondStep(s) {
  const r = getnum(s, true);
  if (r === null) return parseFail('05', s);
  if (r.value < 0 || 60 <= r.value) return rangeFail('second');
  let rest = r.rest;
  let nanos = 0;
  if (rest.length >= 2 && (rest[0] === '.' || rest[0] === ',') && isDigit(rest, 1)) {
    let count = 2;
    while (count < rest.length && isDigit(rest, count)) count += 1;
    nanos = nanoseconds(rest, count);
    rest = rest.slice(count);
  }
  return { value: { second: r.value, nanos }, rest };
}

/** The zone: 'Z', or a numeric +-hh:mm offset, as Go reads the layout's "Z07:00" chunk. */
function zoneStep(s) {
  if (s[0] === 'Z') return { value: 0, rest: s.slice(1) };
  if (s.length < 6 || s[3] !== ':') return parseFail('Z07:00', s);
  let err = false;
  let hour = 0;
  let minute = 0;
  const h = getnum(s.slice(1, 3), true);
  if (h === null) err = true;
  else hour = h.value;
  if (!err) {
    const m = getnum(s.slice(4, 6), true);
    if (m === null) err = true;
    else minute = m.value;
  }
  if (hour > 24) return rangeFail('time zone offset hour');
  if (minute > 60) return rangeFail('time zone offset minute');
  if (err) return parseFail('Z07:00', s);
  if (s[0] !== '+' && s[0] !== '-') return parseFail('Z07:00', s);
  const offset = (hour * 60 + minute) * 60;
  return { value: s[0] === '-' ? -offset : offset, rest: s.slice(6) };
}

function extraStep(s) {
  return s.length === 0 ? { value: null, rest: s } : { fail: { extra: s } };
}

const STEPS = Object.freeze([
  yearStep, literal('-'), monthStep, literal('-'), dayStep, literal('T'),
  hourStep, literal(':'), minuteStep, literal(':'), secondStep, zoneStep, extraStep,
]);

/** Go's daysIn: the number of days of a month, proleptic Gregorian. */
function daysIn(month, year) {
  if (month === 2) return (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28;
  return MONTH_DAYS[month - 1];
}

/** The number of days from 1970-01-01 to `year-month-day` (Howard Hinnant's days_from_civil). */
function daysFromCivil(year, month, day) {
  const y = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** The Go text of a parse failure of `text`. */
function errorText(fail, text) {
  if (fail.extra !== undefined) return `parsing time ${quote(text)}: extra text: ${quote(fail.extra)}`;
  if (fail.range !== undefined) return `parsing time ${quote(text)}: ${fail.range} out of range`;
  return `parsing time ${quote(text)} as ${quote(LAYOUT)}: cannot parse ${quote(fail.valueElem)} as ${quote(fail.layoutElem)}`;
}

/** The Unix nanoseconds of the RFC3339 text, or Go's error text. */
function parseRFC3339(text) {
  let rest = text;
  const values = [];
  for (const step of STEPS) {
    const r = step(rest);
    if (r.fail !== undefined) return { error: errorText(r.fail, text) };
    rest = r.rest;
    values.push(r.value);
  }
  const [year, , month, , day, , hour, , minute, , seconds, offset] = values;
  if (day < 1 || day > daysIn(month, year)) return { error: `parsing time ${quote(text)}: day out of range` };
  const civilSeconds = BigInt(hour * 3600 + minute * 60 + seconds.second + daysFromCivil(year, month, day) * 86400);
  const ns = civilSeconds * NS_PER_SECOND + BigInt(seconds.nanos) - BigInt(offset) * NS_PER_SECOND;
  if (ns < MIN_NS || ns > MAX_NS) return { error: 'time outside of valid range' };
  return { value: ns };
}

/** The inverse of daysFromCivil (Howard Hinnant's civil_from_days). */
function civilFromDays(days) {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return { year: y + (month <= 2 ? 1 : 0), month, day };
}

/** The UTC civil time of the nanoseconds `ns`: {year, month, day, hour, minute, second, nanos, weekday, yday}. */
export function civilOf(ns) {
  let secs = ns / NS_PER_SECOND;
  let nanos = ns % NS_PER_SECOND;
  if (nanos < 0n) {
    nanos += NS_PER_SECOND;
    secs -= 1n;
  }
  let days = secs / 86400n;
  let secondOfDay = secs % 86400n;
  if (secondOfDay < 0n) {
    secondOfDay += 86400n;
    days -= 1n;
  }
  const dayNumber = Number(days);
  const civil = civilFromDays(dayNumber);
  return {
    ...civil,
    hour: Number(secondOfDay / 3600n),
    minute: Number((secondOfDay / 60n) % 60n),
    second: Number(secondOfDay % 60n),
    nanos: Number(nanos),
    weekday: ((dayNumber + 4) % 7 + 7) % 7,
    yday: dayNumber - daysFromCivil(civil.year, 1, 1) + 1,
  };
}

function parseRFC3339Ns([value]) {
  if (!isString(value)) throw operandTypeError(NAME, 1, value, 'string');
  const parsed = parseRFC3339(value);
  if (parsed.error !== undefined) throw builtinError(NAME, parsed.error);
  return num(parsed.value);
}

defineBuiltin(NAME, { fn: parseRFC3339Ns });
