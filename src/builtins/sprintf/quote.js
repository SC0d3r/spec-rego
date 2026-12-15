// L061-sprintf: Go's strconv quoting (quote.go) and the rune helpers fmt needs. A string here is a JS string of
// Unicode code points (Rego strings arrive valid); byte-level work (the %x verbs) encodes UTF-8 by hand because src/
// may use no web global such as TextEncoder.

const PRINTABLE = /^[\p{L}\p{M}\p{N}\p{P}\p{S}]$/u;

/** Go's strconv.IsPrint: letters, marks, numbers, punctuation, symbols and the ASCII space. */
export function isPrint(r) {
  if (r === 0x20) return true;
  if (r < 0x21 || r > 0x10ffff || (r >= 0xd800 && r <= 0xdfff)) return false;
  return PRINTABLE.test(String.fromCodePoint(r));
}

/** Go's utf8.ValidRune: a Unicode scalar value. */
export function validRune(r) {
  return r >= 0 && r <= 0x10ffff && !(r >= 0xd800 && r <= 0xdfff);
}

/** The count of runes in `s` (Go's utf8.RuneCountInString over our valid strings). */
export function runeCount(s) {
  return Array.from(s).length;
}

/** The UTF-8 bytes of `s`, as numbers. */
export function utf8Bytes(s) {
  const bytes = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return bytes;
}

const hex = (r, width) => r.toString(16).padStart(width, '0');

function escaped(ch, quote, asciiOnly) {
  const r = ch.codePointAt(0);
  if (ch === quote || ch === '\\') return `\\${ch}`;
  if (asciiOnly) {
    if (r < 0x80 && isPrint(r)) return ch;
  } else if (isPrint(r)) {
    return ch;
  }
  switch (r) {
    case 7: return '\\a';
    case 8: return '\\b';
    case 12: return '\\f';
    case 10: return '\\n';
    case 13: return '\\r';
    case 9: return '\\t';
    case 11: return '\\v';
    default:
      if (r < 0x20 || r === 0x7f) return `\\x${hex(r, 2)}`;
      if (!validRune(r)) return '\\u' + hex(0xfffd, 4);
      if (r < 0x10000) return `\\u${hex(r, 4)}`;
      return `\\U${hex(r, 8)}`;
  }
}

function quoted(s, quote, asciiOnly) {
  let out = quote;
  for (const ch of s) out += escaped(ch, quote, asciiOnly);
  return `${out}${quote}`;
}

/** Go's strconv.Quote. */
export function quote(s) {
  return quoted(s, '"', false);
}

/** Go's strconv.QuoteToASCII. */
export function quoteToASCII(s) {
  return quoted(s, '"', true);
}

/** Go's strconv.QuoteRune. */
export function quoteRune(r) {
  return quoted(validRune(r) ? String.fromCodePoint(r) : '\ufffd', "'", false);
}

/** Go's strconv.QuoteRuneToASCII. */
export function quoteRuneToASCII(r) {
  return quoted(validRune(r) ? String.fromCodePoint(r) : '\ufffd', "'", true);
}

/** Go's strconv.CanBackquote: one-line, no backquote, no control but tab, no BOM. */
export function canBackquote(s) {
  for (const ch of s) {
    const r = ch.codePointAt(0);
    if (r >= 0xd800 && r <= 0xdfff) return false;
    if (r > 0x7f) {
      if (r === 0xfeff) return false;
      continue;
    }
    if ((r < 0x20 && r !== 0x09) || r === 0x60 || r === 0x7f) return false;
  }
  return true;
}

/** Go's ldigits/udigits: the digit table, with x/X as the hex marker of %#x. */
export const LOWER_DIGITS = '0123456789abcdefx';
export const UPPER_DIGITS = '0123456789ABCDEFX';
