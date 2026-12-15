// L061-sprintf: fmt's float verbs, fmt/print.go fmtFloat's dispatch and fmt/format.go fmtFloat, over strconv's digits
// from ./float.js.
import { ftoa } from './float.js';
import { runeCount } from './quote.js';
import { IntegerPrinter } from './integers.js';

// fmt/format.go fmtFloat's `#`: a decimal point is kept, and the general and hexadecimal forms keep `prec` digits.
function sharpFloat(full, verb, prec) {
  let digits = 0;
  if (verb === 'v' || verb === 'g' || verb === 'G' || verb === 'x') digits = prec === -1 ? 6 : prec;
  const chars = Array.from(full);
  const head = [chars[0]];
  let tail = '';
  let decimalPoint = false;
  let nonZero = false;
  for (let i = 1; i < chars.length; i += 1) {
    const c = chars[i];
    if (c === '.') {
      decimalPoint = true;
    } else if (c === 'p' || c === 'P' || ((c === 'e' || c === 'E') && verb !== 'x' && verb !== 'X')) {
      tail = chars.slice(i).join('');
      break;
    } else {
      if (c !== '0') nonZero = true;
      if (nonZero) digits -= 1;
    }
    head.push(c);
  }
  if (!decimalPoint) {
    if (head.length === 2 && head[1] === '0') digits -= 1;
    head.push('.');
  }
  return head.join('') + '0'.repeat(digits > 0 ? digits : 0) + tail;
}

export class FloatPrinter extends IntegerPrinter {
  // fmt/print.go fmtFloat's verb dispatch: the default precision of each verb, then fmt/format.go fmtFloat.
  printFloat64(value, verb) {
    switch (verb) {
      case 'v':
        this.printFloat(value, 'g', -1);
        break;
      case 'b':
      case 'g':
      case 'G':
      case 'x':
      case 'X':
        this.printFloat(value, verb, -1);
        break;
      case 'f':
      case 'e':
      case 'E':
        this.printFloat(value, verb, 6);
        break;
      case 'F':
        this.printFloat(value, 'f', 6);
        break;
      default:
        this.badVerb({ kind: 'float64', value }, verb);
    }
  }

  // fmt/format.go fmtFloat: strconv's digits with the sign, `#` decimal point and trailing zeros, then padding with
  // the sign before the zeros.
  printFloat(value, verb, prec) {
    if (this.precPresent) prec = this.prec;
    const text = ftoa(value, verb, prec);
    let sign = '+';
    let body = text;
    if (text[0] === '-' || text[0] === '+') {
      sign = text[0];
      body = text.slice(1);
    }
    let full = sign + body;
    // f.space writes a space where the sign would be, unless f.plus asks for the plus.
    if (this.space && !this.plus && full[0] === '+') full = ` ${full.slice(1)}`;
    // Infinities and NaN are no numbers to zero pad, and NaN loses a sign nobody asked for.
    if (body[0] === 'I' || body[0] === 'N') {
      this.printSpecialFloat(full, body);
      return;
    }
    if (this.sharp && verb !== 'b') full = sharpFloat(full, verb, prec);
    this.writeFloat(full);
  }

  // fmt/format.go fmtFloat's specials: padding with zero padding off, and NaN without a sign nobody asked for.
  printSpecialFloat(full, body) {
    const oldZero = this.zero;
    this.zero = false;
    if (body[0] === 'N' && !this.space && !this.plus) full = full.slice(1);
    this.padString(full);
    this.zero = oldZero;
  }

  // fmt/format.go fmtFloat's last step: the sign before the zeros, the plus dropped when nobody asked for it.
  writeFloat(full) {
    const length = runeCount(full);
    if (this.plus || full[0] !== '+') {
      if (this.zero && !this.minus && this.widPresent && this.wid > length) {
        this.out.push(full[0]);
        this.writePadding(this.wid - length);
        this.out.push(full.slice(1));
        return;
      }
      this.padString(full);
      return;
    }
    this.padString(full.slice(1));
  }
}
