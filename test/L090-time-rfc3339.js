// L090-time-rfc3339: time.parse_rfc3339_ns and civilOf as OPA v1.23.0 (Go's time.Parse with layout
// RFC3339): nanoseconds since the Unix epoch in the int64 window, Go's ParseError texts, and the
// UTC civil calendar civilOf shares with later leaves.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';
import { civilOf } from '../src/builtins/time-rfc3339.js';

const run = (query, extra = {}) => rego({ query, ...extra });

function failure(query, extra = {}) {
  try {
    run(query, { ...extra, strict: true });
  } catch (error) {
    return `${error.code} ${error.message}`;
  }
  return 'no error';
}

const quote = (text) => JSON.stringify(text);
const parse = (text) => `time.parse_rfc3339_ns(${quote(text)})`;
const is = (text, literal) => JSON.parse(run(`${parse(text)} == ${literal}`))[0].expressions[0].value;
const big = (text) => BigInt(text);

test('RFC3339 instants and offsets are Unix nanoseconds, both int64 endpoints included', () => {
  assert.equal(is('1970-01-01T00:00:00Z', '0'), true);
  assert.equal(is('1970-01-01T00:00:00+00:00', '0'), true);
  assert.equal(is('1970-01-01T00:00:00-00:00', '0'), true);
  assert.equal(is('2017-06-02T19:00:00-07:00', '1496455200000000000'), true);
  assert.equal(is('2017-06-02T19:00:00+05:30', '1496410200000000000'), true);
  assert.equal(is('2020-02-29T12:34:56Z', '1582979696000000000'), true);
  assert.equal(is('1677-09-21T00:12:43.145224192-00:00', '-9223372036854775808'), true);
  assert.equal(is('2262-04-11T23:47:16.854775807-00:00', '9223372036854775807'), true);
  const rows = JSON.parse(run('time.parse_rfc3339_ns("2020-01-01T00:00:00.5Z", x)'));
  assert.equal(rows[0].expressions[0].value, true);
  assert.equal(String(rows[0].bindings.x), '1577836800500000000');
});

test('fractional seconds take . or , and truncate past nine digits', () => {
  assert.equal(is('2020-01-01T00:00:00.5Z', '1577836800500000000'), true);
  assert.equal(is('2020-01-01T00:00:00,5Z', '1577836800500000000'), true);
  assert.equal(is('2020-01-01T00:00:00.000000001Z', '1577836800000000001'), true);
  assert.equal(is('2020-01-01T00:00:00.123456789987Z', '1577836800123456789'), true);
  assert.equal(is('2020-01-01T00:00:00.0Z', '1577836800000000000'), true);
});

test('range and window failures are Go ParseError texts under eval_builtin_error', () => {
  const tail = '2262-04-11T23:47:16.854775808-00:00';
  const texts = [
    ['1677-09-21T00:12:43.145224191-00:00', 'time outside of valid range'],
    [tail, 'time outside of valid range'],
    ['2020-13-01T00:00:00Z', 'parsing time "2020-13-01T00:00:00Z": month out of range'],
    ['2019-02-29T00:00:00Z', 'parsing time "2019-02-29T00:00:00Z": day out of range'],
    ['2020-01-01T25:00:00Z', 'parsing time "2020-01-01T25:00:00Z": hour out of range'],
    ['2020-01-01T00:60:00Z', 'parsing time "2020-01-01T00:60:00Z": minute out of range'],
    ['2020-01-01T00:00:60Z', 'parsing time "2020-01-01T00:00:60Z": second out of range'],
    ['2020-01-01T00:00:00+25:00', 'parsing time "2020-01-01T00:00:00+25:00": time zone offset hour out of range'],
    ['2020-01-01T00:00:00+00:61', 'parsing time "2020-01-01T00:00:00+00:61": time zone offset minute out of range'],
  ];
  for (const [text, message] of texts) {
    assert.equal(failure(parse(text)), `eval_builtin_error time.parse_rfc3339_ns: ${message}`);
  }
  assert.equal(run(parse('2020-01-01T25:00:00Z')), '[]');
});

test('cannot-parse and extra-text failures name the layout and the rest', () => {
  const layout = '"2006-01-02T15:04:05Z07:00"';
  assert.equal(failure(parse('2020-01-01T00:00:00')), `eval_builtin_error time.parse_rfc3339_ns: parsing time "2020-01-01T00:00:00" as ${layout}: cannot parse "" as "Z07:00"`);
  assert.equal(failure(parse('2020-01-01T00:00:00Zx')), 'eval_builtin_error time.parse_rfc3339_ns: parsing time "2020-01-01T00:00:00Zx": extra text: "x"');
  assert.equal(failure(parse('2020-01-01 00:00:00Z')), `eval_builtin_error time.parse_rfc3339_ns: parsing time "2020-01-01 00:00:00Z" as ${layout}: cannot parse " 00:00:00Z" as "T"`);
  assert.equal(failure(parse('2020-1-01T00:00:00Z')), `eval_builtin_error time.parse_rfc3339_ns: parsing time "2020-1-01T00:00:00Z" as ${layout}: cannot parse "1-01T00:00:00Z" as "01"`);
});

test('a non-string operand is operand 1 eval_type_error and undefined without strict', () => {
  assert.equal(failure('time.parse_rfc3339_ns(input)', { input: '1' }), 'eval_type_error time.parse_rfc3339_ns: operand 1 must be string but got number');
  assert.equal(run('time.parse_rfc3339_ns(input)', { input: '1' }), '[]');
});

test('civilOf returns the UTC civil time of nanoseconds, negative values included', () => {
  assert.deepEqual(civilOf(big('0')), { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, nanos: 0, weekday: 4, yday: 1 });
  assert.deepEqual(civilOf(big('-1')), { year: 1969, month: 12, day: 31, hour: 23, minute: 59, second: 59, nanos: 999999999, weekday: 3, yday: 365 });
  assert.deepEqual(civilOf(big('1582979696000000000')), { year: 2020, month: 2, day: 29, hour: 12, minute: 34, second: 56, nanos: 0, weekday: 6, yday: 60 });
  const low = civilOf(big('-9223372036854775808'));
  assert.deepEqual([low.year, low.month, low.day, low.hour, low.minute, low.second, low.nanos], [1677, 9, 21, 0, 12, 43, 145224192]);
  const high = civilOf(big('9223372036854775807'));
  assert.deepEqual([high.year, high.month, high.day, high.hour, high.minute, high.second, high.nanos], [2262, 4, 11, 23, 47, 16, 854775807]);
});
