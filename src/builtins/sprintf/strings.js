// L061-sprintf: fmt's string verbs, fmt/format.go's fmtString, fmtS (through padString), fmtSbx and fmtQ.
import { LOWER_DIGITS, UPPER_DIGITS, canBackquote, quote, quoteToASCII, runeCount, utf8Bytes } from './quote.js';
import { BasePrinter } from './base.js';

export class StringPrinter extends BasePrinter {
  printString(value, verb) {
    switch (verb) {
      case 'v':
        if (this.sharpV) this.printQuoted(value);
        else this.padString(this.truncateString(value));
        break;
      case 's':
        this.padString(this.truncateString(value));
        break;
      case 'x':
        this.printStringBytes(value, LOWER_DIGITS);
        break;
      case 'X':
        this.printStringBytes(value, UPPER_DIGITS);
        break;
      case 'q':
        this.printQuoted(value);
        break;
      default:
        this.badVerb({ kind: 'string', value }, verb);
    }
  }

  // fmt/format.go truncateString: the first `prec` runes of `s`, all of it when the precision is absent.
  truncateString(text) {
    if (!this.precPresent) return text;
    if (this.prec >= runeCount(text)) return text;
    return Array.from(text).slice(0, this.prec).join('');
  }

  // fmt/format.go fmtSbx over a string's UTF-8 bytes: precision counts bytes, `#` a leading 0x, a space flag 0x and
  // a space between the bytes.
  printStringBytes(text, digits) {
    const bytes = utf8Bytes(text);
    let length = bytes.length;
    if (this.precPresent && this.prec < length) length = this.prec;
    const width = this.bytesWidth(length);
    if (width === 0) {
      if (this.widPresent) this.writePadding(this.wid);
      return;
    }
    if (this.widPresent && this.wid > width && !this.minus) this.writePadding(this.wid - width);
    this.out.push(this.encodeBytes(bytes, length, digits));
    if (this.widPresent && this.wid > width && this.minus) this.writePadding(this.wid - width);
  }

  // fmt/format.go fmtSbx's width: two hex digits a byte, one more a space between bytes, two a 0x before each.
  bytesWidth(length) {
    let width = 2 * length;
    if (width === 0) return 0;
    if (this.space) {
      if (this.sharp) width *= 2;
      width += length - 1;
    } else if (this.sharp) {
      width += 2;
    }
    return width;
  }

  // fmt/format.go fmtSbx's bytes, each as two hex digits with the space and 0x flags between them.
  encodeBytes(bytes, length, digits) {
    let encoded = '';
    if (this.sharp) encoded += `0${digits[16]}`;
    for (let i = 0; i < length; i += 1) {
      if (this.space && i > 0) {
        encoded += ' ';
        if (this.sharp) encoded += `0${digits[16]}`;
      }
      encoded += digits[bytes[i] >> 4];
      encoded += digits[bytes[i] & 0xf];
    }
    return encoded;
  }

  // fmt/format.go fmtQ: a double-quoted Go string, a backquoted one for %#q when it can be, ASCII escapes for %+q.
  printQuoted(text) {
    const shortened = this.truncateString(text);
    if (this.sharp && canBackquote(shortened)) {
      this.padString(`\`${shortened}\``);
      return;
    }
    this.padString(this.plus ? quoteToASCII(shortened) : quote(shortened));
  }
}
