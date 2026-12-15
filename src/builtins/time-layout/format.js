// L091-time-layout: OPA's time.format in UTC. tzTime reads the operand (a number of nanoseconds or [ns, tz, layout]),
// checks the location name the way Go's time.LoadLocation does, converts the number as Go's big.Float does, then Go's
// reference-layout formatter prints the civil time: the layout's alias is expanded, "" is RFC3339Nano, and the
// nextStdChunk loop writes each element in turn.

import { builtinError, operandTypeError } from '../../core/operands.js';
import { isArray, isNumber, isString } from '../../core/value.js';
import { civilOf } from '../time-rfc3339.js';
import {
  ALIASES, DAYS_LONG, DAYS_SHORT, K, MONTHS_LONG, MONTHS_SHORT, NONE, RFC3339_NANO, nextStdChunk,
} from './chunks.js';
import { numberToInt64 } from './int64.js';

const NAME = 'time.format';
const CUSTOM = 'either number (ns) or [number (ns), string (tz)]';

const pad2 = (n) => String(n).padStart(2, '0');
const pad3 = (n) => String(n).padStart(3, '0');
const pad4 = (n) => String(n).padStart(4, '0');
const nine = (n) => String(n).padStart(9, '0');
const hour12 = (hour) => {
  const hr = hour % 12;
  return hr === 0 ? 12 : hr;
};
const underDay = (day) => (day < 10 ? ` ${day}` : String(day));
const underYearDay = (yday) => {
  if (yday >= 100) return String(yday);
  return yday < 10 ? `  ${yday}` : ` ${yday}`;
};
const pm = (hour) => (hour >= 12 ? 'PM' : 'AM');

const STATIC = new Map([
  [K.LONG_MONTH, (c) => MONTHS_LONG[c.month - 1]],
  [K.MONTH, (c) => MONTHS_SHORT[c.month - 1]],
  [K.NUM_MONTH, (c) => String(c.month)],
  [K.ZERO_MONTH, (c) => pad2(c.month)],
  [K.LONG_WEEK_DAY, (c) => DAYS_LONG[c.weekday]],
  [K.WEEK_DAY, (c) => DAYS_SHORT[c.weekday]],
  [K.DAY, (c) => String(c.day)],
  [K.UNDER_DAY, (c) => underDay(c.day)],
  [K.ZERO_DAY, (c) => pad2(c.day)],
  [K.UNDER_YEAR_DAY, (c) => underYearDay(c.yday)],
  [K.ZERO_YEAR_DAY, (c) => pad3(c.yday)],
  [K.HOUR, (c) => pad2(c.hour)],
  [K.HOUR12, (c) => String(hour12(c.hour))],
  [K.ZERO_HOUR12, (c) => pad2(hour12(c.hour))],
  [K.MINUTE, (c) => String(c.minute)],
  [K.ZERO_MINUTE, (c) => pad2(c.minute)],
  [K.SECOND, (c) => String(c.second)],
  [K.ZERO_SECOND, (c) => pad2(c.second)],
  [K.LONG_YEAR, (c) => pad4(c.year)],
  [K.YEAR, (c) => pad2(Math.abs(c.year) % 100)],
  [K.PM, (c) => pm(c.hour)],
  [K.PM_LOWER, (c) => pm(c.hour).toLowerCase()],
  [K.ISO_TZ, () => 'Z'],
  [K.ISO_SECONDS_TZ, () => 'Z'],
  [K.ISO_SHORT_TZ, () => 'Z'],
  [K.ISO_COLON_TZ, () => 'Z'],
  [K.ISO_COLON_SECONDS_TZ, () => 'Z'],
  [K.NUM_TZ, () => '+0000'],
  [K.NUM_SECONDS_TZ, () => '+000000'],
  [K.NUM_SHORT_TZ, () => '+00'],
  [K.NUM_COLON_TZ, () => '+00:00'],
  [K.NUM_COLON_SECONDS_TZ, () => '+00:00:00'],
  [K.TZ, (c, z) => z],
]);

function fracFixed(nanos, chunk) {
  const digits = nine(nanos);
  return chunk.fracSep + digits.slice(0, chunk.fracLen < 9 ? chunk.fracLen : 9);
}

function fracTrim(nanos, chunk) {
  if (chunk.fracLen === 0 || nanos === 0) return '';
  let digits = nine(nanos);
  if (chunk.fracLen < 9) digits = digits.slice(0, chunk.fracLen);
  digits = digits.replace(/0+$/, '');
  return digits === '' ? '' : chunk.fracSep + digits;
}

function writeChunk(chunk, civil, zoneName) {
  const writer = STATIC.get(chunk.kind);
  if (writer !== undefined) return writer(civil, zoneName);
  if (chunk.kind === K.FRAC0) return fracFixed(civil.nanos, chunk);
  return fracTrim(civil.nanos, chunk);
}

function formatLayout(ns, layout, zoneName) {
  const civil = civilOf(ns);
  let out = '';
  let rest = layout;
  while (rest !== '') {
    const chunk = nextStdChunk(rest);
    out += chunk.prefix;
    if (chunk.kind === NONE) break;
    out += writeChunk(chunk, civil, zoneName);
    rest = chunk.suffix;
  }
  return out;
}

function tzLocation(value) {
  if (!isString(value)) throw operandTypeError(NAME, 1, value, 'string');
  if (value === '' || value === 'UTC' || value === 'Local') return 'UTC';
  if (value === 'GMT') return 'GMT';
  if (value === '.') throw builtinError(NAME, 'is a directory');
  if (value.startsWith('/') || value.includes('..')) throw builtinError(NAME, 'time: invalid location name');
  throw builtinError(NAME, `unknown time zone ${value}`);
}

function arrayParts(a) {
  if (a.length === 0) throw operandTypeError(NAME, 1, a, CUSTOM);
  const n = a[0];
  if (!isNumber(n)) throw operandTypeError(NAME, 1, n, 'number');
  let zoneName = 'UTC';
  if (a.length > 1) zoneName = tzLocation(a[1]);
  let layout = '';
  if (a.length > 2) {
    if (!isString(a[2])) throw operandTypeError(NAME, 1, a[2], 'string');
    layout = a[2];
  }
  return { n, zoneName, layout };
}

function resolveOperand(a) {
  let parts;
  if (isArray(a)) parts = arrayParts(a);
  else if (isNumber(a)) parts = { n: a, zoneName: 'UTC', layout: '' };
  else throw operandTypeError(NAME, 1, a, CUSTOM);
  return { ns: numberToInt64(parts.n), zoneName: parts.zoneName, layout: parts.layout };
}

function selectLayout(layout) {
  if (layout === '') return RFC3339_NANO;
  const mapped = ALIASES.get(layout);
  return mapped === undefined ? layout : mapped;
}

/** time.format(ns) or time.format([ns, tz, layout]): Go's Time.Format in UTC. */
export function formatTime(operands) {
  const parts = resolveOperand(operands[0]);
  return formatLayout(parts.ns, selectLayout(parts.layout), parts.zoneName);
}
