// L091-time-layout: Go's reference-layout scanner (time.nextStdChunk) and the day and month name tables
// (time.shortDayNames, shortMonthNames, longDayNames, longMonthNames). nextStdChunk returns the literal text
// before the first layout element, the element's kind (NONE when the rest is literal), the element's own text
// (Go's stdstr, for error messages), the text after it, and the fractional second's digit count and separator.

import { isDigit } from './scan.js';

export const NONE = 'none';
export const RFC3339_NANO = '2006-01-02T15:04:05.999999999Z07:00';

/** OPA's acceptedTimeFormats: the layout constants time.Parse and time.Format expand before they run. */
export const ALIASES = new Map([
  ['ANSIC', 'Mon Jan _2 15:04:05 2006'],
  ['UnixDate', 'Mon Jan _2 15:04:05 MST 2006'],
  ['RubyDate', 'Mon Jan 02 15:04:05 -0700 2006'],
  ['RFC822', '02 Jan 06 15:04 MST'],
  ['RFC822Z', '02 Jan 06 15:04 -0700'],
  ['RFC850', 'Monday, 02-Jan-06 15:04:05 MST'],
  ['RFC1123', 'Mon, 02 Jan 2006 15:04:05 MST'],
  ['RFC1123Z', 'Mon, 02 Jan 2006 15:04:05 -0700'],
  ['RFC3339', '2006-01-02T15:04:05Z07:00'],
  ['RFC3339Nano', RFC3339_NANO],
]);

export const K = Object.freeze({
  LONG_MONTH: 'longMonth', MONTH: 'month', NUM_MONTH: 'numMonth', ZERO_MONTH: 'zeroMonth',
  LONG_WEEK_DAY: 'longWeekDay', WEEK_DAY: 'weekDay', DAY: 'day', UNDER_DAY: 'underDay', ZERO_DAY: 'zeroDay',
  UNDER_YEAR_DAY: 'underYearDay', ZERO_YEAR_DAY: 'zeroYearDay',
  HOUR: 'hour', HOUR12: 'hour12', ZERO_HOUR12: 'zeroHour12', MINUTE: 'minute', ZERO_MINUTE: 'zeroMinute',
  SECOND: 'second', ZERO_SECOND: 'zeroSecond', LONG_YEAR: 'longYear', YEAR: 'year',
  PM: 'pm', PM_LOWER: 'pmLower', TZ: 'tz',
  ISO_TZ: 'isoTz', ISO_SECONDS_TZ: 'isoSecondsTz', ISO_SHORT_TZ: 'isoShortTz',
  ISO_COLON_TZ: 'isoColonTz', ISO_COLON_SECONDS_TZ: 'isoColonSecondsTz',
  NUM_TZ: 'numTz', NUM_SECONDS_TZ: 'numSecondsTz', NUM_SHORT_TZ: 'numShortTz',
  NUM_COLON_TZ: 'numColonTz', NUM_COLON_SECONDS_TZ: 'numColonSecondsTz',
  FRAC0: 'frac0', FRAC9: 'frac9',
});

export const MONTHS_SHORT = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
export const MONTHS_LONG = Object.freeze(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December']);
export const DAYS_SHORT = Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
export const DAYS_LONG = Object.freeze(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);

const ZERO_KINDS = [undefined, K.ZERO_MONTH, K.ZERO_DAY, K.ZERO_HOUR12, K.ZERO_MINUTE, K.ZERO_SECOND, K.YEAR];

const hit = (start, end, kind, extra = {}) => ({ start, end, kind, ...extra });
const lowerAt = (s, i) => i < s.length && s.charCodeAt(i) >= 97 && s.charCodeAt(i) <= 122;

function scanJan(layout, i) {
  if (!layout.startsWith('Jan', i)) return null;
  if (layout.startsWith('January', i)) return hit(i, i + 7, K.LONG_MONTH);
  if (lowerAt(layout, i + 3)) return null;
  return hit(i, i + 3, K.MONTH);
}

function scanM(layout, i) {
  if (layout.startsWith('Mon', i)) {
    if (layout.startsWith('Monday', i)) return hit(i, i + 6, K.LONG_WEEK_DAY);
    if (!lowerAt(layout, i + 3)) return hit(i, i + 3, K.WEEK_DAY);
    return null;
  }
  if (layout.startsWith('MST', i)) return hit(i, i + 3, K.TZ);
  return null;
}

function scanZero(layout, i) {
  const d = layout.charCodeAt(i + 1) - 48;
  if (d >= 1 && d <= 6) return hit(i, i + 2, ZERO_KINDS[d]);
  if (layout.startsWith('002', i)) return hit(i, i + 3, K.ZERO_YEAR_DAY);
  return null;
}

function scanOne(layout, i) {
  if (layout.charCodeAt(i + 1) === 53) return hit(i, i + 2, K.HOUR);
  return hit(i, i + 1, K.NUM_MONTH);
}

function scanTwo(layout, i) {
  if (layout.startsWith('2006', i)) return hit(i, i + 4, K.LONG_YEAR);
  return hit(i, i + 1, K.DAY);
}

function scanUnder(layout, i) {
  if (layout[i + 1] === '2') {
    if (layout.slice(i + 1, i + 5) === '2006') return hit(i + 1, i + 5, K.LONG_YEAR);
    return hit(i, i + 2, K.UNDER_DAY);
  }
  if (layout[i + 1] === '_' && layout[i + 2] === '2') return hit(i, i + 3, K.UNDER_YEAR_DAY);
  return null;
}

function scanDash(layout, i) {
  const rest = layout.slice(i);
  if (rest.startsWith('-070000')) return hit(i, i + 7, K.NUM_SECONDS_TZ);
  if (rest.startsWith('-07:00:00')) return hit(i, i + 9, K.NUM_COLON_SECONDS_TZ);
  if (rest.startsWith('-0700')) return hit(i, i + 5, K.NUM_TZ);
  if (rest.startsWith('-07:00')) return hit(i, i + 6, K.NUM_COLON_TZ);
  if (rest.startsWith('-07')) return hit(i, i + 3, K.NUM_SHORT_TZ);
  return null;
}

function scanZulu(layout, i) {
  const rest = layout.slice(i);
  if (rest.startsWith('Z070000')) return hit(i, i + 7, K.ISO_SECONDS_TZ);
  if (rest.startsWith('Z07:00:00')) return hit(i, i + 9, K.ISO_COLON_SECONDS_TZ);
  if (rest.startsWith('Z0700')) return hit(i, i + 5, K.ISO_TZ);
  if (rest.startsWith('Z07:00')) return hit(i, i + 6, K.ISO_COLON_TZ);
  if (rest.startsWith('Z07')) return hit(i, i + 3, K.ISO_SHORT_TZ);
  return null;
}

function scanFrac(layout, i) {
  const next = layout[i + 1];
  if (next !== '0' && next !== '9') return null;
  let j = i + 1;
  while (j < layout.length && layout[j] === next) j += 1;
  if (isDigit(layout, j)) return null;
  const kind = next === '9' ? K.FRAC9 : K.FRAC0;
  return hit(i, j, kind, { fracLen: j - (i + 1), fracSep: layout[i] });
}

function scanP(layout, i) {
  return layout[i + 1] === 'M' ? hit(i, i + 2, K.PM) : null;
}

function scanLowerP(layout, i) {
  return layout[i + 1] === 'm' ? hit(i, i + 2, K.PM_LOWER) : null;
}

const SCANNERS = {
  J: scanJan, M: scanM, 0: scanZero, 1: scanOne, 2: scanTwo, _: scanUnder,
  3: (l, i) => hit(i, i + 1, K.HOUR12), 4: (l, i) => hit(i, i + 1, K.MINUTE),
  5: (l, i) => hit(i, i + 1, K.SECOND), P: scanP, p: scanLowerP,
  '-': scanDash, Z: scanZulu, '.': scanFrac, ',': scanFrac,
};

/** Go's nextStdChunk: {prefix, kind, token, suffix, fracLen, fracSep}. */
export function nextStdChunk(layout) {
  for (let i = 0; i < layout.length; i += 1) {
    const scan = SCANNERS[layout[i]];
    if (scan === undefined) continue;
    const found = scan(layout, i);
    if (found === null) continue;
    return {
      prefix: layout.slice(0, found.start),
      kind: found.kind,
      token: layout.slice(found.start, found.end),
      suffix: layout.slice(found.end),
      fracLen: found.fracLen ?? 0,
      fracSep: found.fracSep ?? '.',
    };
  }
  return { prefix: layout, kind: NONE, token: '', suffix: '', fracLen: 0, fracSep: '.' };
}
