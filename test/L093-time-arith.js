// L093-time-arith: time.add_date and time.diff as OPA v1.23.0 (topdown/time.go, Go's AddDate
// and time.Date normalisation). add_date moves the wall-clock fields by whole years, months and
// days and rolls over like Go; its counts are Go's IntOperand, so whole-valued numbers pass and
// other numbers are the floating-point operand error. diff reads the span between two instants
// in the first operand's zone, earlier first, and returns the normalised civil difference.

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

const is = (query) => assert.equal(valueOf(query), true);

test('add_date shifts years, months and days, keeps nanoseconds and rolls over like Go', () => {
  is('time.add_date(1585852421593912000, 3, 9, 12) == 1705257221593912000');
  is('time.add_date(1585852421593912000, -1, -1, -1) == 1551465221593912000');
  is('time.add_date(0, 0, 0, 0) == 0');
  is('time.add_date(0, 1.0, 0, 0) == 31536000000000000');
  is('time.add_date(9223372036854775807, 0, 0, 0) == 9223372036854775807');
  assert.deepEqual(valueOf('time.date(time.add_date(1675123200000000000, 0, 1, 0))'), [2023, 3, 3]);
  assert.deepEqual(valueOf('time.date(time.add_date(1706659200000000000, 0, 1, 0))'), [2024, 3, 2]);
  assert.deepEqual(valueOf('time.date(time.add_date(1709164800000000000, 1, 0, 0))'), [2025, 3, 1]);
});

test('add_date refuses out-of-range results and non-integral counts with OPA texts', () => {
  assert.equal(failure('time.add_date(0, 2262, 1, 1)'), 'eval_builtin_error time.add_date: time outside of valid range');
  assert.equal(failure('time.add_date(-9223372036854775808, 0, 0, -1)'), 'eval_builtin_error time.add_date: time outside of valid range');
  assert.equal(failure('time.add_date(9223372036854775807, 0, 0, 1)'), 'eval_builtin_error time.add_date: time outside of valid range');
  assert.equal(
    failure('time.add_date(0, 1.5, 0, 0)'),
    'eval_type_error time.add_date: operand 2 must be integer number but got floating-point number',
  );
  assert.equal(
    failure('time.add_date(0, 0, 2.5, 0)'),
    'eval_type_error time.add_date: operand 3 must be integer number but got floating-point number',
  );
  assert.equal(
    failure('time.add_date(0, 0, 0, 0.5)'),
    'eval_type_error time.add_date: operand 4 must be integer number but got floating-point number',
  );
  assert.equal(
    failure('time.add_date(0, 1e3, 0, 0)'),
    'eval_type_error time.add_date: operand 2 must be integer number but got floating-point number',
  );
  assert.equal(
    failure('time.add_date(0, input, 0, 0)', { input: '"1"' }),
    'eval_type_error time.add_date: operand 2 must be number but got string',
  );
  assert.equal(failure('time.add_date(input, 0, 0, 0)', { input: '0.5' }), 'eval_builtin_error time.add_date: timestamp too big');
  assert.equal(run('time.add_date(0, 1.5, 0, 0)'), '[]');
});

test('diff subtracts civil fields in the first zone, earlier first, normalising by month length', () => {
  assert.deepEqual(valueOf('time.diff(0, 0)'), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(valueOf('time.diff(0, 86400000000000)'), [0, 0, 1, 0, 0, 0]);
  assert.deepEqual(valueOf('time.diff(86400000000000, 0)'), [0, 0, 1, 0, 0, 0]);
  assert.deepEqual(valueOf('time.diff(1000000000, 0)'), [0, 0, 0, 0, 0, 1]);
  assert.deepEqual(valueOf('time.diff(0, 61000000000)'), [0, 0, 0, 0, 1, 1]);
  assert.deepEqual(valueOf('time.diff(1580601600000000000, 1583020800000000000)'), [0, 0, 28, 0, 0, 0]);
  assert.deepEqual(valueOf('time.diff(1612224000000000000, 1614556800000000000)'), [0, 0, 27, 0, 0, 0]);
  assert.deepEqual(valueOf('time.diff(1078012800000000000, 1109635200000000000)'), [1, 0, 1, 0, 0, 0]);
  assert.deepEqual(valueOf('time.diff([0, "America/New_York"], [3600000000000, "Asia/Shanghai"])'), [0, 0, 0, 1, 0, 0]);
  assert.deepEqual(valueOf('time.diff([0, "America/New_York"], [86400000000000, "UTC"])'), [0, 0, 1, 0, 0, 0]);
});

test('diff reports operand type errors and unknown zones like OPA', () => {
  assert.equal(
    failure('time.diff(input, 0)', { input: '"0"' }),
    'eval_type_error time.diff: operand 1 must be either number (ns) or [number (ns), string (tz)] but got string',
  );
  assert.equal(
    failure('time.diff(0, input)', { input: 'true' }),
    'eval_type_error time.diff: operand 1 must be either number (ns) or [number (ns), string (tz)] but got boolean',
  );
  assert.equal(failure('time.diff([0, "Nope"], 0)'), 'eval_builtin_error time.diff: unknown time zone Nope');
  assert.equal(failure('time.diff(0, [0, "Nowhere"])'), 'eval_builtin_error time.diff: unknown time zone Nowhere');
  assert.equal(run('time.diff(input, 0)', { input: '"0"' }), '[]');
});
