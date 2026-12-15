// L091-time-layout: time.parse_ns (Go's Parse with OPA's layout aliases and the int64 nanosecond window)
// and time.format (Go's reference-layout formatter in UTC, operands as OPA's tzTime reads them).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const run = (query, extra = {}) => rego({ query, ...extra });
function failure(query, extra = {}) {
  try {
    run(query, { ...extra, strict: true });
  } catch (error) {
    return `${error.code} ${error.message}`;
  }
  return 'no error';
}
const q = (text) => JSON.stringify(text);
const parse = (layout, value) => `time.parse_ns(${q(layout)}, ${q(value)})`;
const holds = (query) => JSON.parse(run(query))[0].expressions[0].value;
const valueOf = (expr) => JSON.parse(run(expr))[0].expressions[0].value;
const parseIs = (layout, value, literal) => holds(`${parse(layout, value)} == ${literal}`);
const same = (left, right) => holds(`${parse(left[0], left[1])} == ${parse(right[0], right[1])}`);

test('parse_ns resolves aliases, offsets and the int64 window in UTC', () => {
  const rfc = '2006-01-02T15:04:05Z07:00';
  assert.equal(parseIs(rfc, '2017-06-02T19:00:00-07:00', '1496455200000000000'), true);
  assert.equal(parseIs(rfc, '2017-06-02T19:00:00+05:30', '1496410200000000000'), true);
  assert.equal(parseIs(rfc, '2020-02-29T12:34:56Z', '1582979696000000000'), true);
  assert.equal(parseIs('RFC822Z', '02 Jun 17 19:00 -0700', '1496455200000000000'), true);
  assert.equal(parseIs('RFC3339Nano', '2024-01-01T00:00:00.1234567890123Z', '1704067200123456789'), true);
  assert.equal(same(['ANSIC', 'Thu Jan  2 15:04:05 2020'], ['2006-01-02 15:04:05', '2020-01-02 15:04:05']), true);
  assert.equal(same(['RubyDate', 'Thu Jan 02 15:04:05 -0700 2020'], ['2006-01-02T15:04:05-07:00', '2020-01-02T15:04:05-07:00']), true);
  assert.equal(parseIs(rfc, '1677-09-21T00:12:43.145224192-00:00', '-9223372036854775808'), true);
  assert.equal(parseIs(rfc, '2262-04-11T23:47:16.854775807-00:00', '9223372036854775807'), true);
  const outside = [
    '1677-09-21T00:12:43.145224191-00:00',
    '2262-04-11T23:47:16.854775808-00:00',
  ];
  for (const text of outside) {
    assert.equal(failure(parse(rfc, text)), 'eval_builtin_error time.parse_ns: time outside of valid range');
  }
  assert.equal(failure(parse('', '')), 'eval_builtin_error time.parse_ns: time outside of valid range');
});

test('parse_ns reads names, year days, clocks, meridians, fractions and zones', () => {
  assert.equal(same(['01/02 03:04:05PM \'06 -0700', '06/02 07:00:00PM \'17 -0700'],
    ['2006-01-02T15:04:05Z07:00', '2017-06-02T19:00:00-07:00']), true);
  assert.equal(same(['January 2, 2006', 'FEBRUARY 3, 2020'], ['January 2, 2006', 'February 3, 2020']), true);
  assert.equal(same(['Mon 2006-01-02', 'Tue 2020-01-02'], ['2006-01-02', '2020-01-02']), true);
  assert.equal(same(['2006-_2_2'.replace('_2_2', '01-_2'), '2020-01- 2'], ['2006-01-02', '2020-01-02']), true);
  assert.equal(same(['2006-002', '2020-060'], ['2006-01-02', '2020-02-29']), true);
  assert.equal(same(['2006-002', '2020-061'], ['2006-01-02', '2020-03-01']), true);
  assert.equal(same(['2006-__2', '2020- 32'], ['2006-01-02', '2020-02-01']), true);
  assert.equal(same(['06-01-02', '+5-01-02'], ['2006-01-02', '2005-01-02']), true);
  assert.equal(same(['06-01-02', '-5-01-02'], ['2006-01-02', '1995-01-02']), true);
  assert.equal(same(['2006-01-02 3:04PM', '2020-01-02 12:00AM'],
    ['2006-01-02 15:04', '2020-01-02 00:00']), true);
  assert.equal(same(['2006-01-02 3:04PM', '2020-01-02 12:00PM'],
    ['2006-01-02 15:04', '2020-01-02 12:00']), true);
  assert.equal(same(['2006-01-02 3:04PM', '2020-01-02 1:00PM'],
    ['2006-01-02 15:04', '2020-01-02 13:00']), true);
  assert.equal(same(['2006-01-02 15:04:05', '2020-01-02 12:00:00.123456789987'],
    ['2006-01-02 15:04:05.999999999', '2020-01-02 12:00:00.123456789']), true);
  assert.equal(same(['2006-01-02 15:04:05.000', '2020-01-02 12:00:00.123'],
    ['2006-01-02 15:04:05.999999999', '2020-01-02 12:00:00.123']), true);
  assert.equal(same(['2006-01-02 15:04:05.0000000000', '2020-01-02 12:00:00.1234567890'],
    ['2006-01-02 15:04:05.999999999', '2020-01-02 12:00:00.123456789']), true);
  assert.equal(same(['2006-01-02 15:04:05,000', '2020-01-02 12:00:00,123'],
    ['2006-01-02 15:04:05.999999999', '2020-01-02 12:00:00.123']), true);
  assert.equal(run(parse('2006-01-02T15:04:05.000Z07:00', '2024-01-01T00:00:00.1Z')), '[]');
  assert.equal(same(['2006-01-02 15:04:05 MST', '2020-01-02 15:04:05 GMT+5'],
    ['2006-01-02 15:04:05', '2020-01-02 15:04:05']), true);
  assert.equal(same(['2006-01-02 15:04:05 MST', '2020-01-02 15:04:05 WITA'],
    ['2006-01-02 15:04:05', '2020-01-02 15:04:05']), true);
  assert.equal(same(['2006-01-02 15:04:05 MST', '2020-01-02 15:04:05 EST'],
    ['2006-01-02 15:04:05', '2020-01-02 15:04:05']), true);
  assert.equal(same(['2006-01-02 15:04:05 -0700', '2020-01-02 15:04:05 +0530'],
    ['2006-01-02T15:04:05Z07:00', '2020-01-02T09:34:05Z']), true);
});

test('parse_ns keeps Go ParseError texts for ranges, parse failures and extra text', () => {
  const rfc = '2006-01-02T15:04:05Z07:00';
  const rows = [
    [parse('2006-01-02', '2020-13-02'), 'parsing time "2020-13-02": month out of range'],
    [parse('2006-01-02', '2019-02-29'), 'parsing time "2019-02-29": day out of range'],
    [parse('2006-01-02 15', '2020-01-02 24'), 'parsing time "2020-01-02 24": hour out of range'],
    [parse('2006-01-02 15:04', '2020-01-02 23:60'), 'parsing time "2020-01-02 23:60": minute out of range'],
    [parse('2006-01-02 15:04:05', '2020-01-02 23:59:60'), 'parsing time "2020-01-02 23:59:60": second out of range'],
    [parse('2006-002', '2020-367'), 'parsing time "2020-367": day-of-year out of range'],
    [parse('2006-002 January', '2020-032 January'), 'parsing time "2020-032 January": day-of-year does not match month'],
    [parse('2006-002 February 2', '2020-032 February 2'), 'parsing time "2020-032 February 2": day-of-year does not match day'],
    [parse('2006-01-02 -07:00:00', '2020-01-02 +25:00:00'),
      'parsing time "2020-01-02 +25:00:00": time zone offset hour out of range'],
    [parse('2006-01-02 -07:00:00', '2020-01-02 +24:61:00'),
      'parsing time "2020-01-02 +24:61:00": time zone offset minute out of range'],
    [parse('2006-01-02 -07:00:00', '2020-01-02 +24:60:61'),
      'parsing time "2020-01-02 +24:60:61": time zone offset second out of range'],
    [parse('15:04:05.000', '12:00:00.-12'), 'parsing time "12:00:00.-12": fractional second out of range'],
    [parse('2006-01-02', '2020/01/02'),
      'parsing time "2020/01/02" as "2006-01-02": cannot parse "/01/02" as "-"'],
    [parse('2006-01-02', '2020-ab-02'),
      'parsing time "2020-ab-02" as "2006-01-02": cannot parse "ab-02" as "01"'],
    [parse('2006-01-02T15:04:05.000Z07:00', '2024-01-01T00:00:00.1Z'),
      'parsing time "2024-01-01T00:00:00.1Z" as "2006-01-02T15:04:05.000Z07:00": cannot parse ".1Z" as ".000"'],
    [parse('RFC822', 'bad'),
      'parsing time "bad" as "02 Jan 06 15:04 MST": cannot parse "bad" as "02"'],
    [parse('2006-01-02', '2020-01-02x'), 'parsing time "2020-01-02x": extra text: "x"'],
    [parse('', 'x'), 'parsing time "x": extra text: "x"'],
    [parse('2006', '20é'),
      'parsing time "20\\xc3\\xa9" as "2006": cannot parse "20\\xc3\\xa9" as "2006"'],
    [parse('2006', '20"'),
      'parsing time "20\\"" as "2006": cannot parse "20\\"" as "2006"'],
  ];
  for (const [expr, message] of rows) {
    assert.equal(failure(expr), `eval_builtin_error time.parse_ns: ${message}`);
  }
  assert.equal(run(parse(rfc, '2020-13-01T00:00:00Z')), '[]');
});

test('parse_ns checks operand types at compile time and at run time', () => {
  assert.equal(failure('time.parse_ns(1, "x")'), 'rego_type_error time.parse_ns: invalid argument(s)');
  assert.equal(failure('time.parse_ns("x", 1)'), 'rego_type_error time.parse_ns: invalid argument(s)');
  assert.equal(failure('time.parse_ns(input, "x")', { input: '1' }),
    'eval_type_error time.parse_ns: operand 1 must be string but got number');
  assert.equal(failure('time.parse_ns("x", input)', { input: '1' }),
    'eval_type_error time.parse_ns: operand 2 must be string but got number');
  assert.equal(run('time.parse_ns(input, "x")', { input: '1' }), '[]');
});

test('format prints the default, aliases, literal text and every layout element in UTC', () => {
  assert.equal(valueOf('time.format(0)'), '1970-01-01T00:00:00Z');
  assert.equal(valueOf('time.format(1670006453141828752)'), '2022-12-02T18:40:53.141828752Z');
  assert.equal(valueOf('time.format([0, "", "RFC1123Z"])'), 'Thu, 01 Jan 1970 00:00:00 +0000');
  assert.equal(valueOf('time.format([1670006453141828752, "UTC", "RFC1123Z"])'),
    'Fri, 02 Dec 2022 18:40:53 +0000');
  assert.equal(valueOf('time.format([1670006453141828752, "UTC", "Mon Jan _2 15:04:05 MST 2006"])'),
    'Fri Dec  2 18:40:53 UTC 2022');
  assert.equal(valueOf('time.format([1670006453141828752, "UTC", "Monday January 2 2006 002 3:04:05PM"])'),
    'Friday December 2 2022 336 6:40:53PM');
  assert.equal(valueOf('time.format([0, "UTC", "2006-002 __2 _2 2 02 15 3 03 4 04 5 05 PM pm"])'),
    '1970-001   1  1 1 01 00 12 12 0 00 0 00 AM am');
  assert.equal(valueOf('time.format([43200000000000, "UTC", "15 3 03 PM pm"])'), '12 12 12 PM pm');
  assert.equal(valueOf('time.format([-1, "UTC", "15:04:05.000"])'), '23:59:59.999');
  assert.equal(valueOf('time.format([123456789, "UTC", "15:04:05.999"])'), '00:00:00.123');
  assert.equal(valueOf('time.format([120300000, "UTC", "15:04:05,999"])'), '00:00:00,12');
  assert.equal(valueOf('time.format([0, "UTC", "15:04:05.999"])'), '00:00:00');
  assert.equal(valueOf('time.format([0, "UTC", "15:04:05.000"])'), '00:00:00.000');
  assert.equal(valueOf('time.format([0, "UTC", ".0000000000"])'), '.000000000');
  assert.equal(valueOf('time.format([0, "UTC", "Janx Januaryx Monx Mondayx hello"])'),
    'Janx Januaryx Monx Thursdayx hello');
  assert.equal(valueOf('time.format([1580515200000000000, "UTC", "Janx Januaryx Monx Mondayx"])'),
    'Janx Februaryx Monx Saturdayx');
  assert.equal(valueOf('time.format([0, "UTC", "_2006 0002"])'), '_1970 0001');
  assert.equal(valueOf('time.format([0, "GMT", "2006 MST Z07:00 Z0700 Z07 Z070000 Z07:00:00"])'),
    '1970 GMT Z Z Z Z Z');
  assert.equal(valueOf('time.format([0, "GMT", "-07 -0700 -07:00 -070000 -07:00:00"])'),
    '+00 +0000 +00:00 +000000 +00:00:00');
  assert.equal(JSON.parse(run('time.format(input)', { input: '[0, "UTC", "2006", "ignored"]' }))[0].expressions[0].value,
    '1970');
});

test('format converts Rego numbers like Go big.Float prec 64 Int64', () => {
  assert.equal(valueOf('time.format(-9223372036854775808)'), '1677-09-21T00:12:43.145224192Z');
  assert.equal(valueOf('time.format(9223372036854775807)'), '2262-04-11T23:47:16.854775807Z');
  assert.equal(valueOf('time.format(1.0)'), '1970-01-01T00:00:00.000000001Z');
  assert.equal(valueOf('time.format(1e3)'), '1970-01-01T00:00:00.000001Z');
  assert.equal(valueOf('time.format(9.223372036854775807e18)'), '2262-04-11T23:47:16.854775807Z');
  assert.equal(valueOf('time.format(-9.223372036854775808e18)'), '1677-09-21T00:12:43.145224192Z');
  const tooBig = [
    'time.format(9223372036854775808)',
    'time.format(-9223372036854775809)',
    'time.format(1e19)',
    'time.format(0.5)',
    'time.format(9223372036854775807.5)',
    'time.format(9.223372036854775808e18)',
  ];
  for (const expr of tooBig) {
    assert.equal(failure(expr), 'eval_builtin_error time.format: timestamp too big');
  }
  assert.equal(run('time.format(0.5)'), '[]');
});

test('format checks operands, locations and layout types in OPA order', () => {
  const custom = 'must be either number (ns) or [number (ns), string (tz)]';
  const literals = [
    'time.format("abc")', 'time.format(true)', 'time.format([])', 'time.format(["a"])',
    'time.format([1, 2])', 'time.format([1, "UTC", 3])',
  ];
  for (const expr of literals) {
    assert.equal(failure(expr), 'rego_type_error time.format: invalid argument(s)');
  }
  const rows = [
    ['"abc"', `eval_type_error time.format: operand 1 ${custom} but got string`],
    ['true', `eval_type_error time.format: operand 1 ${custom} but got boolean`],
    ['[]', `eval_type_error time.format: operand 1 ${custom} but got array`],
    ['["a"]', 'eval_type_error time.format: operand 1 must be number but got string'],
    ['[1,2]', 'eval_type_error time.format: operand 1 must be string but got number'],
    ['[1,"UTC",3]', 'eval_type_error time.format: operand 1 must be string but got number'],
    ['[1,"."]', 'eval_builtin_error time.format: is a directory'],
    ['[1,"/x"]', 'eval_builtin_error time.format: time: invalid location name'],
    ['[1,"a..b"]', 'eval_builtin_error time.format: time: invalid location name'],
    ['[1,"x/y"]', 'eval_builtin_error time.format: unknown time zone x/y'],
    ['[1,"unknown",3]', 'eval_builtin_error time.format: unknown time zone unknown'],
    ['[1e19,"unknown"]', 'eval_builtin_error time.format: unknown time zone unknown'],
    ['[1e19,"UTC",3]', 'eval_type_error time.format: operand 1 must be string but got number'],
    ['[1e19,"UTC","2006"]', 'eval_builtin_error time.format: timestamp too big'],
  ];
  for (const [input, message] of rows) {
    assert.equal(failure('time.format(input)', { input }), message);
  }
  assert.equal(run('time.format(input)', { input: '[1,"x/y"]' }), '[]');
});
