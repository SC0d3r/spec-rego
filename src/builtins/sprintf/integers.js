// L061-sprintf: fmt's integer verbs, fmt/print.go fmtInteger and its dispatch, and math/big's Int.Format for the
// *big.Int arguments.
import { LOWER_DIGITS, UPPER_DIGITS } from './quote.js';
import { integerDigits } from './digits.js';
import { uint64 } from './args.js';
import { StringPrinter } from './strings.js';

const MAX_RUNE = 0x10ffff;

// math/big's Int.Format bases: 0 for the verbs the type does not format itself.
function bigBase(verb) {
  switch (verb) {
    case 'b': return 2;
    case 'o':
    case 'O': return 8;
    case 'd':
    case 's':
    case 'v': return 10;
    case 'x':
    case 'X': return 16;
    default: return 0;
  }
}

// math/big's Int.Format prefix for the verbs that write one under `#`, and its 0o for %O.
function bigPrefix(sharp, verb) {
  let prefix = '';
  if (sharp) {
    if (verb === 'b') prefix = '0b';
    else if (verb === 'o') prefix = '0';
    else if (verb === 'x') prefix = '0x';
    else if (verb === 'X') prefix = '0X';
  }
  return verb === 'O' ? '0o' : prefix;
}

export class IntegerPrinter extends StringPrinter {
  // print.go fmtInteger: a signed integer in base 2, 8, 10 or 16, with fmt's flags, precision, prefixes and padding.
  printInteger(value, base, verb, digits) {
    const negative = value < 0n;
    const magnitude = negative ? -value : value;
    // A precision of zero and the value zero print nothing but the padding.
    if (this.precPresent && this.prec === 0 && magnitude === 0n) {
      this.padWidthWithoutZero();
      return;
    }
    const prec = this.integerPrecision(negative);
    const body = integerDigits(magnitude, base, digits === UPPER_DIGITS);
    const zeros = prec > body.length ? prec - body.length : 0;
    this.writeInteger(this.integerSign(negative) + this.integerPrefix(verb, base, body, digits) + '0'.repeat(zeros) + body);
  }

  // fmt/format.go fmtInteger's precision: the verb's own, else zero padding is precision padding to the width with
  // room for the sign left aside.
  integerPrecision(negative) {
    if (this.precPresent) return this.prec;
    if (this.zero && !this.minus && this.widPresent) return this.wid - (negative || this.plus || this.space ? 1 : 0);
    return 0;
  }

  // fmt/format.go fmtInteger's prefix under `#`, and `0o` for %O.
  integerPrefix(verb, base, body, digits) {
    let prefix = '';
    if (this.sharp) {
      if (base === 2) prefix = '0b';
      else if (base === 8) {
        if (body[0] !== '0') prefix = '0';
      } else if (base === 16) prefix = `0${digits[16]}`;
    }
    return verb === 'O' ? `0o${prefix}` : prefix;
  }

  integerSign(negative) {
    if (negative) return '-';
    if (this.plus) return '+';
    if (this.space) return ' ';
    return '';
  }

  // The finished field is padded with zero padding off: the zeros it holds are already its precision's.
  writeInteger(text) {
    const oldZero = this.zero;
    this.zero = false;
    this.padString(text);
    this.zero = oldZero;
  }

  // fmt/print.go fmtInteger's dispatch by verb.
  printInt64(value, verb) {
    switch (verb) {
      case 'v':
      case 'd':
        this.printInteger(value, 10, verb, LOWER_DIGITS);
        break;
      case 'b':
        this.printInteger(value, 2, verb, LOWER_DIGITS);
        break;
      case 'o':
      case 'O':
        this.printInteger(value, 8, verb, LOWER_DIGITS);
        break;
      case 'x':
        this.printInteger(value, 16, verb, LOWER_DIGITS);
        break;
      case 'X':
        this.printInteger(value, 16, verb, UPPER_DIGITS);
        break;
      case 'c':
        this.printRune(uint64(value));
        break;
      case 'q':
        this.printQuotedRune(uint64(value));
        break;
      case 'U':
        this.printUnicode(uint64(value));
        break;
      default:
        this.badVerb({ kind: 'int64', value }, verb);
    }
  }

  // math/big Int.Format: the integer verbs the type formats itself, with its own padding, else its bad verb text.
  // Its Formatter reads flags through fmt.State.Flag, where '+' is plus or plusV and '#' is sharp or sharpV.
  printBigInt(value, verb) {
    if (verb === 'w') {
      this.printBigIntWrap(value);
      return;
    }
    const base = bigBase(verb);
    if (base === 0) {
      this.out.push(`%!${verb}(big.Int=${value.toString(10)})`);
      return;
    }
    const negative = value < 0n;
    const magnitude = negative ? -value : value;
    const sign = this.bigSign(negative);
    const prefix = bigPrefix(this.sharp || this.sharpV, verb);
    const digits = integerDigits(magnitude, base, verb === 'X');
    const zeros = this.bigZeros(digits);
    // A zero value at precision zero prints nothing at all, its width included.
    if (zeros === null) return;
    const field = this.bigPadding(sign, prefix, digits, zeros);
    this.out.push(' '.repeat(field.left) + sign + prefix + '0'.repeat(field.zeros) + digits + ' '.repeat(field.right));
  }

  bigSign(negative) {
    if (negative) return '-';
    if (this.plus || this.plusV) return '+';
    if (this.space) return ' ';
    return '';
  }

  // fmt/print.go handleMethods sends `%w` on a *big.Int to badVerb (it is no error), which reflects over the
  // pointer's two fields, neg bool and abs nat (64-bit words, least significant first), once erroring stops Format.
  printBigIntWrap(value) {
    const negative = value < 0n;
    const goSyntax = this.sharpV;
    this.out.push(`%!w(*big.Int=&${goSyntax ? 'big.Int' : ''}{`);
    if (this.plusV || goSyntax) this.out.push('neg:');
    this.padString(negative ? 'true' : 'false');
    this.out.push(goSyntax ? ', ' : ' ');
    if (this.plusV || goSyntax) this.out.push('abs:');
    this.printBigLimbs(negative ? -value : value, goSyntax);
    this.out.push('})');
  }

  // printValue over the abs nat slice: brackets and spaces, or Go syntax with the type, braces and commas.
  printBigLimbs(magnitude, goSyntax) {
    let rest = magnitude;
    const limbs = [];
    do {
      limbs.push(rest % (1n << 64n));
      rest /= 1n << 64n;
    } while (rest > 0n);
    if (goSyntax) this.out.push('big.nat{');
    else this.out.push('[');
    for (let i = 0; i < limbs.length; i += 1) {
      if (i > 0) this.out.push(goSyntax ? ', ' : ' ');
      this.printBigWord(limbs[i], goSyntax);
    }
    this.out.push(goSyntax ? '}' : ']');
  }

  // One big.Word as printValue prints a uint under verb v: hex with 0x under Go syntax, else decimal.
  printBigWord(word, goSyntax) {
    if (!goSyntax) {
      this.printInteger(word, 10, 'v', LOWER_DIGITS);
      return;
    }
    const oldSharp = this.sharp;
    this.sharp = true;
    this.printInteger(word, 16, 'v', LOWER_DIGITS);
    this.sharp = oldSharp;
  }

  // The precision's zeros, or null for the zero value at precision zero that prints nothing at all.
  bigZeros(digits) {
    if (!this.precPresent) return 0;
    if (digits === '0' && this.prec === 0) return null;
    return digits.length < this.prec ? this.prec - digits.length : 0;
  }

  // math/big's own padding: to the right under `-`, zeros when zero padding is on, else spaces on the left.
  bigPadding(sign, prefix, digits, zeros) {
    const length = sign.length + prefix.length + zeros + digits.length;
    let left = 0;
    let right = 0;
    let padZeros = zeros;
    if (this.widPresent && length < this.wid) {
      const pad = this.wid - length;
      if (this.minus) right = pad;
      else if (this.zero && !this.precPresent) padZeros = pad;
      else left = pad;
    }
    return { left, zeros: padZeros, right };
  }
}

// fmt/format.go fmtC's rune: past the last code point is U+FFFD, and so is anything not a scalar value.
export function runeOf(c) {
  return c > BigInt(MAX_RUNE) ? 0xfffd : Number(c);
}
