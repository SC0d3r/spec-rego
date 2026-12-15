// L061-sprintf: the exact decimal of a binary float, Go's internal/strconv/decimal. A decimal is `d` (the
// significant digits, big-endian, no trailing zero) with `dp` (where the decimal point sits: the value is
// 0.d x 10^dp) and `trunc` (a discarded digit was nonzero). Go keeps at most 800 digits; every float64 expansion
// is shorter than that (the smallest, 2^-1074, is 751 digits), so shifting here is exact instead of buffer-bound.

/** Go's strconv decimal: digits, decimal point, and whether a nonzero digit was dropped. */
export class Decimal {
  constructor() {
    this.d = '';
    this.nd = 0;
    this.dp = 0;
    this.trunc = false;
  }

  /** Assign a non-negative integer, then drop trailing zeros (Go's Assign + trim). */
  assign(v) {
    const text = v.toString();
    this.d = text.replace(/0+$/, '');
    this.nd = this.d.length;
    this.dp = this.nd === 0 ? 0 : text.length;
    this.trunc = false;
  }

  /** Multiply by 2^k, exactly: value = digits x 10^(dp-nd), so 2^-k scales by 5^k / 10^k. */
  shift(k) {
    if (this.nd === 0 || k === 0) return;
    let num = BigInt(this.d);
    let scale = this.nd - this.dp;
    if (k > 0) num <<= BigInt(k);
    else {
      num *= 5n ** BigInt(-k);
      scale -= k;
    }
    while (scale > 0 && num % 10n === 0n) {
      num /= 10n;
      scale -= 1;
    }
    const text = num.toString();
    this.dp = text.length - scale;
    this.d = text.replace(/0+$/, '');
    this.nd = this.d.length;
    if (this.nd === 0) this.dp = 0;
  }

  /** Whether chopping to `nd` digits rounds up (Go's shouldRoundUp: half to even, truncation always up). */
  shouldRoundUp(nd) {
    if (nd < 0 || nd >= this.nd) return false;
    if (this.d[nd] === '5' && nd + 1 === this.nd) {
      if (this.trunc) return true;
      return nd > 0 && (this.d.charCodeAt(nd - 1) - 48) % 2 !== 0;
    }
    return this.d[nd] >= '5';
  }

  /** Round to `nd` digits (Go's Round); fewer than `nd` digits is already exact. */
  round(nd) {
    if (nd < 0 || nd >= this.nd) return;
    if (this.shouldRoundUp(nd)) this.roundUp(nd);
    else this.roundDown(nd);
  }

  /** Go's RoundDown: keep `nd` digits, then trim trailing zeros; `dp` stands. */
  roundDown(nd) {
    if (nd < 0 || nd >= this.nd) return;
    this.d = this.d.slice(0, nd);
    this.nd = nd;
    while (this.nd > 0 && this.d[this.nd - 1] === '0') this.nd -= 1;
    this.d = this.d.slice(0, this.nd);
    if (this.nd === 0) this.dp = 0;
  }

  /** Go's RoundUp: add one at the last kept digit, carrying; all nines become a single 1 one place left. */
  roundUp(nd) {
    if (nd < 0 || nd >= this.nd) return;
    const chars = this.d.split('');
    for (let i = nd - 1; i >= 0; i -= 1) {
      if (chars[i] !== '9') {
        chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
        this.d = chars.slice(0, i + 1).join('');
        this.nd = i + 1;
        return;
      }
    }
    this.d = '1';
    this.nd = 1;
    this.dp += 1;
  }
}
