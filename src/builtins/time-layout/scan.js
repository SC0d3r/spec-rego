// L091-time-layout: how Go's time parser reads text: digits (isDigit, commaOrPeriod), literal skipping with
// space-run folding (cutspace, skip), integer parsing (leadingInt, atoi, getnum, getnum3), fractional seconds
// (parseNanoseconds), case-insensitive ASCII table lookup (matchFold, lookup) and time's error quoting (quoteTime).

export const isDigit = (s, i) => i < s.length && s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57;
export const commaOrPeriod = (code) => code === 46 || code === 44;

export function cutspace(s) {
  let i = 0;
  while (i < s.length && s.charCodeAt(i) === 32) i += 1;
  return s.slice(i);
}

/** Go's skip: match prefix against value, folding runs of spaces; on failure returns how far value got. */
export function skip(value, prefix) {
  let v = value;
  let p = prefix;
  while (p.length > 0) {
    if (p.charCodeAt(0) === 32) {
      if (v.length > 0 && v.charCodeAt(0) !== 32) return { ok: false, value: v };
      p = cutspace(p);
      v = cutspace(v);
      continue;
    }
    if (v.length === 0 || v.charCodeAt(0) !== p.charCodeAt(0)) return { ok: false, value: v };
    p = p.slice(1);
    v = v.slice(1);
  }
  return { ok: true, value: v };
}

const INT_MAX = 9223372036854775808n;
const INT_STEP = 922337203685477580n;

/** Go's leadingInt: the leading [0-9]* as an unsigned 64-bit number, or null on overflow. */
export function leadingInt(text) {
  let i = 0;
  let x = 0n;
  for (; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) break;
    if (x > INT_STEP) return null;
    x = x * 10n + BigInt(digit);
    if (x > INT_MAX) return null;
  }
  return { value: Number(x), rest: text.slice(i) };
}

/** Go's atoi: an optional sign and a nonempty-or-empty run of digits filling all of `text`; null on failure. */
export function atoi(text) {
  let s = text;
  let negative = false;
  if (s.length > 0 && (s.charCodeAt(0) === 45 || s.charCodeAt(0) === 43)) {
    negative = s.charCodeAt(0) === 45;
    s = s.slice(1);
  }
  const parsed = leadingInt(s);
  if (parsed === null || parsed.rest.length > 0) return null;
  return negative && parsed.value !== 0 ? -parsed.value : parsed.value;
}

/** Go's getnum: one or two digits (two when fixed); null when the digits are not there. */
export function getnum(s, fixed) {
  if (!isDigit(s, 0)) return null;
  if (!isDigit(s, 1)) {
    if (fixed) return null;
    return { value: s.charCodeAt(0) - 48, rest: s.slice(1) };
  }
  return { value: (s.charCodeAt(0) - 48) * 10 + (s.charCodeAt(1) - 48), rest: s.slice(2) };
}

/** Go's getnum3: one to three digits (exactly three when fixed). */
export function getnum3(s, fixed) {
  let n = 0;
  let i = 0;
  while (i < 3 && isDigit(s, i)) {
    n = n * 10 + (s.charCodeAt(i) - 48);
    i += 1;
  }
  if (i === 0 || (fixed && i !== 3)) return null;
  return { value: n, rest: s.slice(i) };
}

/** Go's parseNanoseconds: value[0] is '.' or ',', the next nbytes-1 bytes are the fraction; null on bad text. */
export function parseNanoseconds(value, nbytes) {
  if (!commaOrPeriod(value.charCodeAt(0))) return null;
  const count = nbytes > 10 ? 10 : nbytes;
  const parsed = atoi(value.slice(1, count));
  if (parsed === null) return null;
  if (parsed < 0) return { range: 'fractional second' };
  let ns = parsed;
  for (let i = 0; i < 10 - count; i += 1) ns *= 10;
  return { ns };
}

/** Go's match: same-length ASCII case-insensitive equality. */
export function matchFold(value, name) {
  for (let i = 0; i < name.length; i += 1) {
    let c1 = value.charCodeAt(i);
    let c2 = name.charCodeAt(i);
    if (c1 === c2) continue;
    c1 |= 32;
    c2 |= 32;
    if (c1 !== c2 || c1 < 97 || c1 > 122) return false;
  }
  return true;
}

/** Go's lookup: the first table name matching a prefix of value, as {index, rest}; null if none. */
export function lookup(table, value) {
  for (let i = 0; i < table.length; i += 1) {
    const name = table[i];
    if (value.length >= name.length && matchFold(value, name)) return { index: i, rest: value.slice(name.length) };
  }
  return null;
}

const HEX_DIGITS = '0123456789abcdef';

function byteEscape(byte) {
  return `\\x${HEX_DIGITS[byte >> 4]}${HEX_DIGITS[byte & 15]}`;
}

function pushCodePoint(parts, codePoint) {
  if (codePoint < 0x80) {
    parts.push(byteEscape(codePoint));
  } else if (codePoint < 0x800) {
    parts.push(byteEscape(0xc0 | (codePoint >> 6)), byteEscape(0x80 | (codePoint & 0x3f)));
  } else if (codePoint < 0x10000) {
    parts.push(byteEscape(0xe0 | (codePoint >> 12)), byteEscape(0x80 | ((codePoint >> 6) & 0x3f)),
      byteEscape(0x80 | (codePoint & 0x3f)));
  } else {
    parts.push(byteEscape(0xf0 | (codePoint >> 18)), byteEscape(0x80 | ((codePoint >> 12) & 0x3f)),
      byteEscape(0x80 | ((codePoint >> 6) & 0x3f)), byteEscape(0x80 | (codePoint & 0x3f)));
  }
}

/** Go time's quote: printable ASCII verbatim (" and \ escaped), every other byte as \xNN. */
export function quoteTime(text) {
  const parts = ['"'];
  for (const ch of text) {
    const codePoint = ch.codePointAt(0);
    if (codePoint < 0x20 || codePoint >= 0x80) {
      const valid = codePoint >= 0xd800 && codePoint <= 0xdfff ? 0xfffd : codePoint;
      pushCodePoint(parts, valid);
    } else if (ch === '"' || ch === '\\') {
      parts.push('\\', ch);
    } else {
      parts.push(ch);
    }
  }
  parts.push('"');
  return parts.join('');
}
