// L092-time-parts: time.date, time.clock and time.weekday as OPA v1.23.0 (topdown/time.go).
// Each takes tzTime's operand (nanoseconds, or [nanoseconds, zone]) and answers a civil field
// of that instant in that zone: time.date the [year, month, day], time.clock the [hour, minute,
// second] of the wall clock, and time.weekday Go's time.Weekday.String() ("Sunday" through
// "Saturday", Sunday 0). A value outside int64 is OPA's "timestamp too big", a wrong zone name
// its "unknown time zone <name>", and a wrong operand type the operand error tzTime raises.

import { num } from '../core/number.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf } from '../core/value.js';
import { civilAt, tzTime } from './time-parts/time.js';

const WEEKDAYS = Object.freeze(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);

function dateOf([value]) {
  const { ns, loc } = tzTime('time.date', value);
  const civil = civilAt(ns, loc);
  return arrayOf([num(civil.year), num(civil.month), num(civil.day)]);
}

function clockOf([value]) {
  const { ns, loc } = tzTime('time.clock', value);
  const civil = civilAt(ns, loc);
  return arrayOf([num(civil.hour), num(civil.minute), num(civil.second)]);
}

function weekdayOf([value]) {
  const { ns, loc } = tzTime('time.weekday', value);
  return WEEKDAYS[civilAt(ns, loc).weekday];
}

defineBuiltin('time.date', { fn: dateOf });
defineBuiltin('time.clock', { fn: clockOf });
defineBuiltin('time.weekday', { fn: weekdayOf });
