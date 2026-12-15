// L091-time-layout: OPA's tzTime number conversion. Go's builtins.NumberToFloat parses the decimal number into a
// big.Float of the default precision (64-bit mantissa, nearest even), then Int64() must be exact, or time.format fails
// with "timestamp too big". This rounds the exact decimal value to 64 bits, then checks it is an integer in int64.

import { decimalOf } from '../../core/number.js';
import { builtinError } from '../../core/operands.js';

const NAME = 'time.format';
const MAX_I64 = 9223372036854775807n;
const MAX_MAG_NEG = 9223372036854775808n;
const TWO_63 = 1n << 63n;
const TWO_64 = 1n << 64n;

const bitLength = (x) => x.toString(2).length;
const tooBig = () => builtinError(NAME, 'timestamp too big');

function comparePow2(num, den, e) {
  if (e >= 0) return num < (den << BigInt(e)) ? -1 : 1;
  return (num << BigInt(-e)) < den ? -1 : 1;
}

function floorLog2(num, den) {
  let e = bitLength(num) - bitLength(den);
  while (comparePow2(num, den, e) < 0) e -= 1;
  while (comparePow2(num, den, e + 1) >= 0) e += 1;
  return e;
}

function roundMantissa(num, den) {
  const e = floorLog2(num, den);
  const shift = 63 - e;
  const n = shift >= 0 ? num << BigInt(shift) : num;
  const d = shift >= 0 ? den : den << BigInt(-shift);
  let m = n / d;
  const twice = (n % d) * 2n;
  if (twice > d || (twice === d && (m & 1n) === 1n)) m += 1n;
  if (m === TWO_64) return { m: TWO_63, e: e + 1 };
  return { m, e };
}

function exactInteger(m, e) {
  if (e >= 63) return m << BigInt(e - 63);
  const drop = 63 - e;
  if ((m & ((1n << BigInt(drop)) - 1n)) !== 0n) return null;
  return m >> BigInt(drop);
}

/** The int64 nanoseconds of the Rego number `n` as Go's big.Float prec 64 and Int64() read it. */
export function numberToInt64(n) {
  const d = decimalOf(n);
  if (d.sign === 0) return 0n;
  if (d.exp < 0n || d.exp > 19n) throw tooBig();
  const points = Number(d.exp) - d.digits.length;
  const digits = BigInt(d.digits);
  const num = points >= 0 ? digits * 10n ** BigInt(points) : digits;
  const den = points >= 0 ? 1n : 10n ** BigInt(-points);
  const rounded = roundMantissa(num, den);
  const mag = exactInteger(rounded.m, rounded.e);
  if (mag === null) throw tooBig();
  if (d.sign > 0) {
    if (mag > MAX_I64) throw tooBig();
    return mag;
  }
  if (mag > MAX_MAG_NEG) throw tooBig();
  return -mag;
}
