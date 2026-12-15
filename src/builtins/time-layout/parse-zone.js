// L091-time-layout: Go time.parse's zone fields: the ISO 'Z' or numeric offsets (-07, -0700, -07:00,
// -070000, -07:00:00 and their Z0700 forms, whose Z spelling takes a bare 'Z' first), the named-zone field
// MST (parseTimeZone's upper-case run and GMT offsets), and parseSignedOffset.

import { K } from './chunks.js';
import { getnum, leadingInt } from './scan.js';

const ISO_KINDS = new Set([K.ISO_TZ, K.ISO_SECONDS_TZ, K.ISO_SHORT_TZ, K.ISO_COLON_TZ, K.ISO_COLON_SECONDS_TZ]);
const COLON_KINDS = new Set([K.ISO_COLON_TZ, K.NUM_COLON_TZ]);
const SHORT_KINDS = new Set([K.ISO_SHORT_TZ, K.NUM_SHORT_TZ]);
const SECONDS_KINDS = new Set([K.ISO_SECONDS_TZ, K.NUM_SECONDS_TZ, K.ISO_COLON_SECONDS_TZ, K.NUM_COLON_SECONDS_TZ]);
const COLON_SECONDS_KINDS = new Set([K.ISO_COLON_SECONDS_TZ, K.NUM_COLON_SECONDS_TZ]);

function parseSignedOffset(value) {
  const sign = value[0];
  if (sign !== '-' && sign !== '+') return 0;
  const rest = value.slice(1);
  const parsed = leadingInt(rest);
  if (parsed === null || parsed.rest === rest) return 0;
  if (parsed.value > 23) return 0;
  return value.length - parsed.rest.length;
}

/** Go's parseTimeZone: the length of the time zone prefix of value, or 0 when it does not start with one. */
function parseTimeZone(value) {
  if (value.length < 3) return 0;
  const head = value.slice(0, 4);
  if (head === 'ChST' || head === 'MeST') return 4;
  if (value.startsWith('GMT')) return 3 + parseSignedOffset(value.slice(3));
  if (value[0] === '+' || value[0] === '-') return parseSignedOffset(value);
  let count = 0;
  while (count < 6 && count < value.length) {
    const code = value.charCodeAt(count);
    if (code < 65 || code > 90) break;
    count += 1;
  }
  if (count === 3) return 3;
  if (count === 4 && (value[3] === 'T' || head === 'WITA')) return 4;
  if (count === 5 && value[4] === 'T') return 5;
  return 0;
}

function splitOffset(value, kind) {
  if (COLON_KINDS.has(kind)) {
    if (value.length < 6 || value[3] !== ':') return null;
    return { sign: value[0], hour: value.slice(1, 3), minute: value.slice(4, 6), second: '00', rest: value.slice(6) };
  }
  if (SHORT_KINDS.has(kind)) {
    if (value.length < 3) return null;
    return { sign: value[0], hour: value.slice(1, 3), minute: '00', second: '00', rest: value.slice(3) };
  }
  if (COLON_SECONDS_KINDS.has(kind)) {
    if (value.length < 9 || value[3] !== ':' || value[6] !== ':') return null;
    return {
      sign: value[0], hour: value.slice(1, 3), minute: value.slice(4, 6), second: value.slice(7, 9),
      rest: value.slice(9),
    };
  }
  if (SECONDS_KINDS.has(kind)) {
    if (value.length < 7) return null;
    return { sign: value[0], hour: value.slice(1, 3), minute: value.slice(3, 5), second: value.slice(5, 7), rest: value.slice(7) };
  }
  if (value.length < 5) return null;
  return { sign: value[0], hour: value.slice(1, 3), minute: value.slice(3, 5), second: '00', rest: value.slice(5) };
}

function offsetParts(parts) {
  const h = getnum(parts.hour, true);
  if (h === null) return { bad: true, hr: 0, mm: 0, ss: 0 };
  const m = getnum(parts.minute, true);
  if (m === null) return { bad: true, hr: h.value, mm: 0, ss: 0 };
  const s = getnum(parts.second, true);
  if (s === null) return { bad: true, hr: h.value, mm: m.value, ss: 0 };
  return { bad: false, hr: h.value, mm: m.value, ss: s.value };
}

function offsetField(state, value, chunk) {
  const parts = splitOffset(value, chunk.kind);
  if (parts === null) return { bad: true };
  const nums = offsetParts(parts);
  let what;
  if (nums.hr > 24) what = 'time zone offset hour';
  if (nums.mm > 60) what = 'time zone offset minute';
  if (nums.ss > 60) what = 'time zone offset second';
  let offset = (nums.hr * 60 + nums.mm) * 60 + nums.ss;
  const sign = parts.sign;
  let bad = nums.bad;
  if (sign === '-') offset = -offset;
  else if (sign !== '+') bad = true;
  if (what !== undefined) return { range: what };
  if (bad) return { bad: true };
  state.zoneOffset = offset;
  return { rest: parts.rest };
}

function namedZone(state, value) {
  if (value.startsWith('UTC')) {
    state.z = true;
    return { rest: value.slice(3) };
  }
  const length = parseTimeZone(value);
  if (length === 0) return { bad: true };
  state.zoneName = value.slice(0, length);
  return { rest: value.slice(length) };
}

function zoneField(state, value, chunk) {
  if (chunk.kind === K.TZ) return namedZone(state, value);
  if (ISO_KINDS.has(chunk.kind) && value.startsWith('Z')) {
    state.z = true;
    return { rest: value.slice(1) };
  }
  return offsetField(state, value, chunk);
}

const ZONE_KINDS = [
  K.TZ, K.ISO_TZ, K.ISO_SECONDS_TZ, K.ISO_SHORT_TZ, K.ISO_COLON_TZ, K.ISO_COLON_SECONDS_TZ,
  K.NUM_TZ, K.NUM_SECONDS_TZ, K.NUM_SHORT_TZ, K.NUM_COLON_TZ, K.NUM_COLON_SECONDS_TZ,
];

export const ZONE_HANDLERS = new Map(ZONE_KINDS.map((kind) => [kind, zoneField]));
