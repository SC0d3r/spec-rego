// L061-sprintf: fmt/print.go doPrintf, the parser that walks a format string and hands each verb to ./printer.js.
import { Printer } from './printer.js';
import { typeNameOf } from './args.js';
import { intFromArg, parseArgNumber, parseNum } from './scan.js';

// fmt/print.go's strings, letter for letter.
const MISSING = '(MISSING)';
const BAD_INDEX = '(BADINDEX)';
const BAD_WIDTH = '%!(BADWIDTH)';
const BAD_PRECISION = '%!(BADPREC)';
const NO_VERB = '%!(NOVERB)';
const EXTRA = '%!(EXTRA ';

class FormatParser {
  constructor(format, args) {
    this.format = format;
    this.args = args;
    this.end = format.length;
    this.i = 0;
    this.argNum = 0;
    this.afterIndex = false;
    this.reordered = false;
    this.goodArgNum = true;
    this.printer = new Printer();
    this.out = this.printer.out;
  }

  // doPrintf's loop: the literal text, the verb's header, then the verb.
  run() {
    while (this.i < this.end) {
      this.goodArgNum = true;
      this.literal();
      if (this.i >= this.end) break;
      this.i += 1;
      this.printer.clearFlags();
      this.flags();
      this.width();
      this.precision();
      if (!this.afterIndex) this.argNumber();
      if (this.i >= this.end) {
        this.out.push(NO_VERB);
        break;
      }
      this.verb();
    }
    this.extra();
    return this.out.join('');
  }

  // The text up to the next `%`, if any.
  literal() {
    const start = this.i;
    while (this.i < this.end && this.format[this.i] !== '%') this.i += 1;
    if (this.i > start) this.out.push(this.format.slice(start, this.i));
  }

  // doPrintf's flags loop.
  flags() {
    for (; this.i < this.end; this.i += 1) {
      const c = this.format[this.i];
      if (c === '#') this.printer.sharp = true;
      else if (c === '0') this.printer.zero = true;
      else if (c === '+') this.printer.plus = true;
      else if (c === '-') this.printer.minus = true;
      else if (c === ' ') this.printer.space = true;
      else break;
    }
  }

  // doPrintf's width: a `[n]` index first, then `*` or digits.
  width() {
    this.afterIndex = this.argNumber();
    if (this.i < this.end && this.format[this.i] === '*') {
      this.starWidth();
      return;
    }
    const width = parseNum(this.format, this.i, this.end);
    this.printer.wid = width.num;
    this.printer.widPresent = width.isNum;
    this.i = width.next;
    if (this.afterIndex && this.printer.widPresent) this.goodArgNum = false;
  }

  starWidth() {
    this.i += 1;
    const width = intFromArg(this.args, this.argNum);
    this.printer.wid = width.num;
    this.printer.widPresent = width.isInt;
    this.argNum = width.next;
    if (!this.printer.widPresent) this.out.push(BAD_WIDTH);
    if (this.printer.wid < 0) {
      this.printer.wid = -this.printer.wid;
      this.printer.minus = true;
      this.printer.zero = false;
    }
    this.afterIndex = false;
  }

  // doPrintf's precision, only after a `.` that has something after it.
  precision() {
    if (this.i + 1 >= this.end || this.format[this.i] !== '.') return;
    this.i += 1;
    if (this.afterIndex) this.goodArgNum = false;
    this.afterIndex = this.argNumber();
    if (this.i < this.end && this.format[this.i] === '*') {
      this.starPrecision();
      return;
    }
    const precision = parseNum(this.format, this.i, this.end);
    this.printer.prec = precision.num;
    this.printer.precPresent = precision.isNum;
    this.i = precision.next;
    if (!this.printer.precPresent) {
      this.printer.prec = 0;
      this.printer.precPresent = true;
    }
  }

  starPrecision() {
    this.i += 1;
    const precision = intFromArg(this.args, this.argNum);
    this.printer.prec = precision.num;
    this.printer.precPresent = precision.isInt;
    this.argNum = precision.next;
    if (this.printer.prec < 0) {
      this.printer.prec = 0;
      this.printer.precPresent = false;
    }
    if (!this.printer.precPresent) this.out.push(BAD_PRECISION);
    this.afterIndex = false;
  }

  // doPrintf's argNumber: the index a `[n]` names, and the index after it; a bad one is remembered until the verb.
  argNumber() {
    if (this.format[this.i] !== '[') return false;
    this.reordered = true;
    const parsed = parseArgNumber(this.format.slice(this.i));
    if (parsed.ok && parsed.index >= 0 && parsed.index < this.args.length) {
      this.argNum = parsed.index;
      this.i += parsed.width;
      return true;
    }
    this.goodArgNum = false;
    this.i += parsed.width;
    return parsed.ok;
  }

  // doPrintf's verb: `%`, a bad or missing argument, or one argument printed.
  verb() {
    const code = this.format.codePointAt(this.i);
    const verb = String.fromCodePoint(code);
    this.i += verb.length;
    if (verb === '%') {
      this.out.push('%');
      return;
    }
    if (!this.goodArgNum) {
      this.out.push(`%!${verb}${BAD_INDEX}`);
      return;
    }
    if (this.argNum >= this.args.length) {
      this.out.push(`%!${verb}${MISSING}`);
      return;
    }
    if (verb === 'v' || verb === 'w') {
      this.printer.sharpV = this.printer.sharp;
      this.printer.sharp = false;
      this.printer.plusV = this.printer.plus;
      this.printer.plus = false;
    }
    this.printer.printArg(this.args[this.argNum], verb);
    this.argNum += 1;
  }

  // doPrintf's extra arguments, only when no argument index reordered the list.
  extra() {
    if (this.reordered || this.argNum >= this.args.length) return;
    this.printer.clearFlags();
    this.out.push(EXTRA);
    for (let k = this.argNum; k < this.args.length; k += 1) {
      if (k > this.argNum) this.out.push(', ');
      this.out.push(`${typeNameOf(this.args[k])}=`);
      this.printer.printArg(this.args[k], 'v');
    }
    this.out.push(')');
  }
}

// fmt/print.go doPrintf over a format string and the arguments of one sprintf call.
export function sprintfText(format, args) {
  return new FormatParser(format, args).run();
}
