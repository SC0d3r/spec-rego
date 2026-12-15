// L061-sprintf: the fmt.State of one verb, the flags, width and precision fmt/format.go reads and the bytes it writes,
// and the padding every verb ends with. The verbs themselves are in ./strings.js, ./integers.js, ./floats.js and
// ./runes.js, each a class extending this one; ./printer.js adds the argument dispatch.

import { runeCount } from './quote.js';

export class BasePrinter {
  constructor() {
    this.out = [];
    this.widPresent = false;
    this.precPresent = false;
    this.minus = false;
    this.plus = false;
    this.sharp = false;
    this.space = false;
    this.zero = false;
    this.plusV = false;
    this.sharpV = false;
    this.wid = 0;
    this.prec = 0;
  }

  clearFlags() {
    this.widPresent = false;
    this.precPresent = false;
    this.minus = false;
    this.plus = false;
    this.sharp = false;
    this.space = false;
    this.zero = false;
    this.plusV = false;
    this.sharpV = false;
    this.wid = 0;
    this.prec = 0;
  }

  // fmt/format.go writePadding: `n` bytes of space, or of zero when zero padding is on and the field is not left
  // justified.
  writePadding(n) {
    if (n <= 0) return;
    this.out.push((this.zero && !this.minus ? '0' : ' ').repeat(n));
  }

  // fmt/format.go padString: `text` padded to the width, on the left unless the minus flag is set; the width counts
  // runes, not bytes.
  padString(text) {
    if (!this.widPresent || this.wid === 0) {
      this.out.push(text);
      return;
    }
    const width = this.wid - runeCount(text);
    if (this.minus) {
      this.out.push(text);
      this.writePadding(width);
    } else {
      this.writePadding(width);
      this.out.push(text);
    }
  }

  // A verb that prints nothing at all still leaves the width: fmt/format.go writes the padding with zero padding off.
  padWidthWithoutZero() {
    const oldZero = this.zero;
    this.zero = false;
    this.writePadding(this.wid);
    this.zero = oldZero;
  }
}
