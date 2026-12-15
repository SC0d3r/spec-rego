// L061-sprintf: Go's strconv.FormatFloat (internal/strconv/ftoa.go) for float64, the bigFtoa path: exact decimal,
// shortest rounding (roundShortest), then fmtE/fmtF/fmtB/fmtX. The digits agree with Go's Ryu/fixed paths, which Go
// itself tests against this one.

import { Decimal } from './decimal.js';

const MANTBITS = 52;
const EXPBITS = 11;
const BIAS = -1023;
const MAX_EXP = (1 << EXPBITS) - 1;
const LOWER = '0123456789abcdef';
const UPPER = '0123456789ABCDEF';
const MASK64 = (1n << 64n) - 1n;

const bitsBuf = new ArrayBuffer(8);
const bitsView = new DataView(bitsBuf);

/** The IEEE 754 parts of `v` as Go's genericFtoa sees them. */
function decode(v) {
  bitsView.setFloat64(0, v);
  const hi = bitsView.getUint32(0);
  const lo = bitsView.getUint32(4);
  const bits = (BigInt(hi) << 32n) | BigInt(lo);
  const neg = bits >> 63n !== 0n;
  let exp = Number((bits >> 52n) & 0x7ffn);
  let mant = bits & 0xfffffffffffffn;
  if (exp === MAX_EXP) return { neg, inf: true, nan: mant !== 0n, mant, exp };
  if (exp === 0) {
    exp += 1;
  } else {
    mant |= 1n << 52n;
  }
  return { neg, inf: false, nan: false, mant, exp: exp + BIAS };
}

/** Go's strconv.AppendFloat(v, fmt, prec, 64), without the sign plumbing fmt.State does on top. */
export function ftoa(v, fmt, prec) {
  const d = decode(v);
  if (d.inf) {
    if (d.nan) return 'NaN';
    return d.neg ? '-Inf' : '+Inf';
  }
  if (fmt === 'b') return fmtB(d.neg, d.mant, d.exp);
  if (fmt === 'x' || fmt === 'X') return fmtX(prec, fmt, d.neg, d.mant, d.exp);
  if (d.mant === 0n) return formatDigits(prec < 0, d.neg, { d: '', nd: 0, dp: 0 }, prec, fmt);
  return bigFtoa(prec, fmt, d.neg, d.mant, d.exp);
}

function bigFtoa(prec, fmt, neg, mant, exp) {
  const d = new Decimal();
  d.assign(mant);
  d.shift(exp - MANTBITS);
  const shortest = prec < 0;
  let digs;
  if (shortest) {
    roundShortest(d, mant, exp);
    digs = { d: d.d, nd: d.nd, dp: d.dp };
    switch (fmt) {
      case 'e': case 'E': prec = digs.nd - 1; break;
      case 'f': prec = Math.max(digs.nd - digs.dp, 0); break;
      case 'g': case 'G': prec = digs.nd; break;
      default: break;
    }
  } else {
    switch (fmt) {
      case 'e': case 'E': d.round(prec + 1); break;
      case 'f': d.round(d.dp + prec); break;
      case 'g': case 'G':
        if (prec === 0) prec = 1;
        d.round(prec);
        break;
      default: break;
    }
    digs = { d: d.d, nd: d.nd, dp: d.dp };
  }
  return formatDigits(shortest, neg, digs, prec, fmt);
}

function formatDigits(shortest, neg, digs, prec, fmt) {
  const out = [];
  switch (fmt) {
    case 'e': case 'E':
      fmtE(out, neg, digs, prec, fmt);
      break;
    case 'f':
      fmtF(out, neg, digs, prec);
      break;
    case 'g': case 'G': {
      let eprec = prec;
      if (eprec > digs.nd && digs.nd >= digs.dp) eprec = digs.nd;
      if (shortest) eprec = 6;
      const exp = digs.dp - 1;
      if (exp < -4 || exp >= eprec) {
        if (prec > digs.nd) prec = digs.nd;
        fmtE(out, neg, digs, prec - 1, fmt === 'G' ? 'E' : 'e');
      } else {
        if (prec > digs.dp) prec = digs.nd;
        fmtF(out, neg, digs, Math.max(prec - digs.dp, 0));
      }
      break;
    }
    default:
      out.push('%', fmt);
  }
  return out.join('');
}

/** Walk the digits of d and its neighbors until the shortest round-tripping form shows (roundShortest). */
function roundShortest(d, mant, exp) {
  if (mant === 0n) {
    d.d = '';
    d.nd = 0;
    d.dp = 0;
    return;
  }
  const minexp = BIAS + 1;
  if (exp > minexp && 332 * (d.dp - d.nd) >= 100 * (exp - MANTBITS)) return;
  const upper = new Decimal();
  upper.assign(mant * 2n + 1n);
  upper.shift(exp - MANTBITS - 1);
  let mantlo;
  let explo;
  if (mant > 1n << 52n || exp === minexp) {
    mantlo = mant - 1n;
    explo = exp;
  } else {
    mantlo = mant * 2n - 1n;
    explo = exp - 1;
  }
  const lower = new Decimal();
  lower.assign(mantlo * 2n + 1n);
  lower.shift(explo - MANTBITS - 1);
  const inclusive = mant % 2n === 0n;
  let upperdelta = 0;
  for (let ui = 0; ; ui += 1) {
    const mi = ui - upper.dp + d.dp;
    if (mi >= d.nd) break;
    const li = ui - upper.dp + lower.dp;
    const l = li >= 0 && li < lower.nd ? lower.d[li] : '0';
    const m = mi >= 0 ? d.d[mi] : '0';
    const u = ui < upper.nd ? upper.d[ui] : '0';
    const okdown = mayRoundDown(l, m, inclusive, li, lower);
    upperdelta = nextUpperDelta(upperdelta, m, u);
    const okup = mayRoundUp(upperdelta, inclusive, ui, upper);
    if (okdown && okup) {
      d.round(mi + 1);
      return;
    }
    if (okdown) {
      d.roundDown(mi + 1);
      return;
    }
    if (okup) {
      d.roundUp(mi + 1);
      return;
    }
  }
}

/** roundShortest's lower bound: the digit may stop on it when it is below it, or inclusive at its last digit. */
function mayRoundDown(l, m, inclusive, li, lower) {
  return l !== m || (inclusive && li + 1 === lower.nd);
}

/** roundShortest's upper bound: how near the digit came to it, 2 when strictly below, 1 when equal, else 0. */
function nextUpperDelta(upperdelta, m, u) {
  if (upperdelta === 0) {
    if (m.charCodeAt(0) + 1 < u.charCodeAt(0)) return 2;
    if (m !== u) return 1;
    return 0;
  }
  if (upperdelta === 1 && (m !== '9' || u !== '0')) return 2;
  return upperdelta;
}

/** Whether the upper bound admits stopping after this digit. */
function mayRoundUp(upperdelta, inclusive, ui, upper) {
  return upperdelta > 0 && (inclusive || upperdelta > 1 || ui + 1 < upper.nd);
}

function fmtE(out, neg, d, prec, fmt) {
  if (neg) out.push('-');
  out.push(d.nd === 0 ? '0' : d.d[0]);
  if (prec > 0) {
    out.push('.');
    let i = 1;
    const m = Math.min(d.nd, prec + 1);
    if (i < m) {
      out.push(d.d.slice(i, m));
      i = m;
    }
    for (; i <= prec; i += 1) out.push('0');
  }
  out.push(fmt);
  let exp = d.nd === 0 ? 0 : d.dp - 1;
  if (exp < 0) {
    out.push('-');
    exp = -exp;
  } else {
    out.push('+');
  }
  if (exp < 10) out.push('0', String(exp));
  else if (exp < 100) out.push(String(exp));
  else if (exp < 1000) out.push(String(exp).padStart(3, '0'));
  else out.push(String(exp));
}

function fmtF(out, neg, d, prec) {
  if (neg) out.push('-');
  if (d.dp > 0) {
    const m = Math.min(d.nd, d.dp);
    out.push(d.d.slice(0, m));
    for (let i = m; i < d.dp; i += 1) out.push('0');
  } else {
    out.push('0');
  }
  if (prec > 0) {
    out.push('.');
    for (let i = 0; i < prec; i += 1) {
      const j = d.dp + i;
      out.push(j >= 0 && j < d.nd ? d.d[j] : '0');
    }
  }
}

function fmtB(neg, mant, exp) {
  let s = `${neg ? '-' : ''}${mant.toString(10)}p`;
  exp -= MANTBITS;
  s += exp >= 0 ? `+${exp}` : String(exp);
  return s;
}

function fmtX(prec, fmt, neg, mant, exp) {
  if (mant === 0n) exp = 0;
  mant <<= 60n - 52n;
  while (mant !== 0n && (mant & (1n << 60n)) === 0n) {
    mant <<= 1n;
    exp -= 1;
  }
  if (prec >= 0 && prec < 15) {
    const shift = BigInt(prec * 4);
    const extra = (mant << shift) & ((1n << 60n) - 1n);
    mant >>= 60n - shift;
    if ((extra | (mant & 1n)) > 1n << 59n) mant += 1n;
    mant <<= 60n - shift;
    if ((mant & (1n << 61n)) !== 0n) {
      mant >>= 1n;
      exp += 1;
    }
  }
  const hex = fmt === 'X' ? UPPER : LOWER;
  let s = neg ? '-' : '';
  s += `0${fmt}${(mant >> 60n) & 1n}`;
  // Go's mant is a uint64: its shifts drop the high bits, which ends the loop below. A BigInt keeps them, so mask.
  mant = (mant << 4n) & MASK64;
  if (prec < 0 && mant !== 0n) {
    s += '.';
    while (mant !== 0n) {
      s += hex[Number((mant >> 60n) & 15n)];
      mant = (mant << 4n) & MASK64;
    }
  } else if (prec > 0) {
    s += '.';
    for (let i = 0; i < prec; i += 1) {
      s += hex[Number((mant >> 60n) & 15n)];
      mant = (mant << 4n) & MASK64;
    }
  }
  s += fmt === 'X' ? 'P' : 'p';
  let e = exp;
  s += e < 0 ? '-' : '+';
  if (e < 0) e = -e;
  const width = e < 100 ? 2 : e < 1000 ? 3 : 4;
  s += String(e).padStart(width, '0');
  return s;
}
