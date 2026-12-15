// L092-time-parts: time.date, time.clock and time.weekday as OPA v1.23.0 (topdown/time.go):
// the civil fields of an instant, given as nanoseconds or [nanoseconds, zone], read in that zone.
// Anything outside the int64 nanosecond window is OPA's "timestamp too big"; an unknown zone
// name is its "unknown time zone <name>" builtin error, and wrong operand types keep the
// operand messages tzTime raises.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const run = (query, extra = {}) => rego({ query, ...extra });

function valueOf(query, extra = {}) {
  const rows = JSON.parse(run(query, extra));
  return rows[0].expressions[0].value;
}

function failure(query, extra = {}) {
  try {
    run(query, { ...extra, strict: true });
  } catch (error) {
    return `${error.code} ${error.message}`;
  }
  return 'no error';
}

const plain = (name, ns) => valueOf(`${name}(${ns})`);
const at = (name, ns, tz) => valueOf(`${name}([${ns}, ${JSON.stringify(tz)}])`);

test('date, clock and weekday read the UTC civil fields of an instant', () => {
  assert.deepEqual(plain('time.date', '0'), [1970, 1, 1]);
  assert.deepEqual(plain('time.date', '1517814000000000000'), [2018, 2, 5]);
  assert.deepEqual(plain('time.date', '1582977600000000000'), [2020, 2, 29]);
  assert.deepEqual(plain('time.date', '-1000000000'), [1969, 12, 31]);
  assert.deepEqual(plain('time.clock', '0'), [0, 0, 0]);
  assert.deepEqual(plain('time.clock', '1000000000'), [0, 0, 1]);
  assert.deepEqual(plain('time.clock', '1517832000000000000'), [12, 0, 0]);
  assert.deepEqual(plain('time.clock', '-1000000000'), [23, 59, 59]);
  assert.equal(plain('time.weekday', '0'), 'Thursday');
  assert.equal(plain('time.weekday', '-1000000000'), 'Wednesday');
  assert.equal(plain('time.weekday', '1517832000000000000'), 'Monday');
  assert.equal(plain('time.weekday', '1517918400000000000'), 'Tuesday');
  assert.equal(plain('time.weekday', '1518004800000000000'), 'Wednesday');
  assert.equal(plain('time.weekday', '1518091200000000000'), 'Thursday');
  assert.equal(plain('time.weekday', '1518177600000000000'), 'Friday');
  assert.equal(plain('time.weekday', '1518264000000000000'), 'Saturday');
  assert.equal(plain('time.weekday', '1518350400000000000'), 'Sunday');
});

test('the [ns, zone] operand reads UTC, empty, fixed zones and summer-time zones', () => {
  assert.deepEqual(at('time.date', '0', 'UTC'), [1970, 1, 1]);
  assert.deepEqual(at('time.clock', '0', ''), [0, 0, 0]);
  assert.deepEqual(at('time.date', '1517814000000000000', 'Asia/Shanghai'), [2018, 2, 5]);
  assert.deepEqual(at('time.clock', '1517814000000000000', 'Asia/Shanghai'), [15, 0, 0]);
  assert.deepEqual(at('time.clock', '0', 'Asia/Kolkata'), [5, 30, 0]);
  assert.deepEqual(at('time.clock', '0', 'Asia/Tokyo'), [9, 0, 0]);
  assert.equal(at('time.weekday', '0', 'Asia/Kolkata'), 'Thursday');
  assert.deepEqual(at('time.date', '1517814000000000000', 'America/Los_Angeles'), [2018, 2, 4]);
  assert.deepEqual(at('time.clock', '1517832000000000000', 'America/New_York'), [7, 0, 0]);
  assert.deepEqual(at('time.date', '1593561600000000000', 'America/New_York'), [2020, 6, 30]);
  assert.deepEqual(at('time.clock', '1593561600000000000', 'America/New_York'), [20, 0, 0]);
  assert.deepEqual(at('time.clock', '1593561600000000000', 'America/Chicago'), [19, 0, 0]);
  assert.deepEqual(at('time.clock', '1593561600000000000', 'America/Denver'), [18, 0, 0]);
  assert.deepEqual(at('time.clock', '1616893200000000000', 'Europe/London'), [2, 0, 0]);
});

test('the whole int64 window works and other numbers are timestamp too big', () => {
  assert.deepEqual(plain('time.date', '9223372036854775807'), [2262, 4, 11]);
  assert.deepEqual(plain('time.clock', '9223372036854775807'), [23, 47, 16]);
  assert.deepEqual(plain('time.date', '-9223372036854775808'), [1677, 9, 21]);
  assert.deepEqual(plain('time.clock', '-9223372036854775808'), [0, 12, 43]);
  assert.equal(plain('time.weekday', '9223372036854775807'), 'Friday');
  assert.equal(plain('time.weekday', '-9223372036854775808'), 'Tuesday');
  assert.deepEqual(plain('time.date', '1517814000000000001'), [2018, 2, 5]);
  assert.deepEqual(plain('time.date', '0.0'), [1970, 1, 1]);
  for (const text of ['0.5', '1.5', '1e-400', '9223372036854775808', '-9223372036854775809']) {
    for (const name of ['time.date', 'time.clock', 'time.weekday']) {
      assert.equal(failure(`${name}(${text})`), `eval_builtin_error ${name}: timestamp too big`);
    }
  }
  assert.equal(run('time.date(9223372036854775808)'), '[]');
});

test('unknown zones and wrong operand types keep OPA error texts', () => {
  assert.equal(failure('time.date([0, "Nope"])'), 'eval_builtin_error time.date: unknown time zone Nope');
  assert.equal(failure('time.clock([0, "Nowhere"])'), 'eval_builtin_error time.clock: unknown time zone Nowhere');
  assert.equal(failure('time.weekday([0, "Mars/Olympus"])'), 'eval_builtin_error time.weekday: unknown time zone Mars/Olympus');
  assert.equal(
    failure('time.date(input)', { input: '[]' }),
    'eval_type_error time.date: operand 1 must be either number (ns) or [number (ns), string (tz)] but got array',
  );
  assert.equal(failure('time.date(input)', { input: '[0, 5]' }), 'eval_type_error time.date: operand 1 must be string but got number');
  assert.equal(failure('time.clock(input)', { input: '["0", "UTC"]' }), 'eval_type_error time.clock: operand 1 must be number but got string');
  assert.equal(
    failure('time.weekday(input)', { input: '[0, "UTC", 5]' }),
    'eval_type_error time.weekday: operand 1 must be string but got number',
  );
  assert.equal(
    failure('time.date(input)', { input: '"0"' }),
    'eval_type_error time.date: operand 1 must be either number (ns) or [number (ns), string (tz)] but got string',
  );
  assert.equal(
    failure('time.clock(input)', { input: 'true' }),
    'eval_type_error time.clock: operand 1 must be either number (ns) or [number (ns), string (tz)] but got boolean',
  );
  assert.equal(run('time.date(input)', { input: '"0"' }), '[]');
});
