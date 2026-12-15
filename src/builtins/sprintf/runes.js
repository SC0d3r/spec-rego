// L061-sprintf: fmt's single-character verbs, fmt/format.go fmtC, fmtQc and fmtUnicode.
import { isPrint, quoteRune, quoteRuneToASCII, validRune } from './quote.js';
import { integerDigits } from './digits.js';
import { runeOf } from './integers.js';
import { FloatPrinter } from './floats.js';

const MAX_RUNE = 0x10ffff;

export class RunePrinter extends FloatPrinter {
  // fmt/format.go fmtC: one Unicode character, U+FFFD for anything past the last code point or not a scalar.
  printRune(c) {
    const r = runeOf(c);
    this.padString(validRune(r) ? String.fromCodePoint(r) : '\ufffd');
  }

  // fmt/format.go fmtQc: a single-quoted character constant.
  printQuotedRune(c) {
    const r = runeOf(c);
    this.padString(this.plus ? quoteRuneToASCII(r) : quoteRune(r));
  }

  // fmt/format.go fmtUnicode: U+xxxx, at least four digits or the precision's, and with `#` the character too.
  printUnicode(c) {
    const prec = this.precPresent && this.prec > 4 ? this.prec : 4;
    let text = integerDigits(c, 16, true);
    if (text.length < prec) text = '0'.repeat(prec - text.length) + text;
    let suffix = '';
    if (this.sharp && c <= BigInt(MAX_RUNE) && isPrint(Number(c))) suffix = ` '${String.fromCodePoint(Number(c))}'`;
    const oldZero = this.zero;
    this.zero = false;
    this.padString(`U+${text}${suffix}`);
    this.zero = oldZero;
  }
}
