// L093-time-arith: time.add_date and time.diff as OPA v1.23.0 (topdown/time.go, Go's time).
// time.add_date(t, years, months, days) is Go's Time.AddDate: the wall-clock civil fields of t
// in its zone, the years and months carried through the month, then the days added and every
// overflow rolled over as Go's time.Date normalises it; the result outside the int64 nanosecond
// window is the error "time outside of valid range". Its three counts are Go's IntOperand:
// integer number (fractional zeroes after the point accepted, exponent text refused), else the
// eval_type_error "operand N must be integer number but got floating-point number".
//
// time.diff(t1, t2) is the absolute [years, months, days, hours, minutes, seconds] between the two
// instants as OPA computes it: t2 is read in t1's zone, the earlier is first, and the fields are
// subtracted and normalised in Go's order (seconds, minutes, hours, days by the first month's
// length, months).

import { num } from '../core/number.js';
import { builtinError, operandError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isNumber } from '../core/value.js';
import { MAX_NS, MIN_NS, civilAt, floorDiv, instantOfLocal, monthLength, tzTime } from './time-parts/time.js';

const MAX_INT64 = 9223372036854775807n;
const MIN_DIGITS = 9223372036854775808n;

/** Go's util.Atoi64 over a number's text as Rego writes it: trailing decimal zeroes accepted, exponent refused. */
function int64OfText(text) {
  let s = text;
  const negative = s[0] === '-';
  if (negative || s[0] === '+') s = s.slice(1);
  if (s.length === 0 || s.length > 19) return null;
  let pastDecimal = false;
  let n = 0n;
  for (const ch of s) {
    if (ch === '.') {
      if (pastDecimal) return null;
      pastDecimal = true;
      continue;
    }
    const digit = ch.charCodeAt(0) - 48;
    if (digit < 0 || digit > 9) return null;
    if (pastDecimal) {
      if (digit !== 0) return null;
      continue;
    }
    n = n * 10n + BigInt(digit);
  }
  if (negative) return n > MIN_DIGITS ? null : -n;
  return n > MAX_INT64 ? null : n;
}

/** Go's builtins.IntOperand: an integer number, else the operand type errors of OPA. */
function intOperand(name, value, pos) {
  if (!isNumber(value)) throw operandTypeError(name, pos, value, 'number');
  const n = int64OfText(value.text);
  if (n === null) throw operandError(name, pos, 'must be integer number but got floating-point number');
  return n;
}

function addDateOf([instant, yearsArg, monthsArg, daysArg]) {
  const name = 'time.add_date';
  const { ns, loc } = tzTime(name, instant);
  const years = intOperand(name, yearsArg, 2);
  const months = intOperand(name, monthsArg, 3);
  const days = intOperand(name, daysArg, 4);
  const civil = civilAt(ns, loc);
  const monthsIndex = (BigInt(civil.year) + years) * 12n + BigInt(civil.month - 1) + months;
  const year = floorDiv(monthsIndex, 12n);
  const month = Number(monthsIndex - year * 12n) + 1;
  const day = BigInt(civil.day) + days;
  const result = instantOfLocal(loc, year, month, day, civil.hour, civil.minute, civil.second, civil.nanos);
  if (result < MIN_NS || result > MAX_NS) throw builtinError(name, 'time outside of valid range');
  return num(result);
}

function diffOf([firstArg, secondArg]) {
  const name = 'time.diff';
  const first = tzTime(name, firstArg);
  const other = tzTime(name, secondArg);
  const low = first.ns > other.ns ? other.ns : first.ns;
  const high = first.ns > other.ns ? first.ns : other.ns;
  const c1 = civilAt(low, first.loc);
  const c2 = civilAt(high, first.loc);
  let year = c2.year - c1.year;
  let month = c2.month - c1.month;
  let day = c2.day - c1.day;
  let hour = c2.hour - c1.hour;
  let minute = c2.minute - c1.minute;
  let second = c2.second - c1.second;
  if (second < 0) {
    second += 60;
    minute -= 1;
  }
  if (minute < 0) {
    minute += 60;
    hour -= 1;
  }
  if (hour < 0) {
    hour += 24;
    day -= 1;
  }
  if (day < 0) {
    day += monthLength(c1.year, c1.month);
    month -= 1;
  }
  if (month < 0) {
    month += 12;
    year -= 1;
  }
  return arrayOf([num(year), num(month), num(day), num(hour), num(minute), num(second)]);
}

defineBuiltin('time.add_date', { fn: addDateOf });
defineBuiltin('time.diff', { fn: diffOf });
