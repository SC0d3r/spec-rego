// L061-sprintf: Go's fmt verbs, flags, width and precision over Rego values (DESIGN.md "Leaves").
// Expected outcomes are OPA v1.23.0's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const vals = (query, options = {}) => JSON.parse(rego({ query, ...options })).map((row) => row.bindings?.x);
const one = (expr) => vals(`x := ${expr}`)[0];
const fmt = (format, args) => one(`sprintf(${JSON.stringify(format)}, ${args})`);
const throws = (query, code, message, options = {}) => assert.throws(
  () => rego({ query, ...options }),
  (err) => err.name === 'RegoError' && err.code === code && (message === undefined || err.message === message),
);

test('verbs over the Go value OPA builds from each Rego value', () => {
  assert.deepEqual([
    fmt('%v', '[1]'), fmt('%v', '[1.0]'), fmt('%v', '["hi"]'), fmt('%v', '[true]'), fmt('%v', '[null]'),
    fmt('%v', '[[1, 2]]'), fmt('%v', '[{"a": 1}]'), fmt('%v', '[{1, 2}]'), fmt('%v', '[set()]'),
  ], ['1', '1', 'hi', 'true', 'null', '[1, 2]', '{"a": 1}', '{1, 2}', 'set()']);
  assert.equal(fmt('%#v', '["a\\nb"]'), '"a\\nb"');
  assert.equal(fmt('%#v', '[{"a": 1}]'), '"{\\"a\\": 1}"');
  assert.equal(fmt('%s', '[123456789123456789123]'), '123456789123456789123');
  assert.equal(fmt('%T %T %T %T', '[1, 1.5, "a", [1]]'), 'int64 float64 string string');
  assert.equal(fmt('%T', '[9223372036854775808]'), '*big.Int');
  assert.equal(fmt('%04.5T|% 10.1T|%-5.2T|', '[1, "a", true]'), 'int64|         s|st   |');
  assert.equal(fmt('%+v|% v|%+s', '[9223372036854775808, 9223372036854775808, 9223372036854775808]'), '+9223372036854775808| 9223372036854775808|+9223372036854775808');
  assert.equal(fmt('%w', '[9223372036854775808]'), '%!w(*big.Int=&{false [9223372036854775808]})');
  assert.equal(fmt('%w', '[-9223372036854775809]'), '%!w(*big.Int=&{true [9223372036854775809]})');
  assert.equal(fmt('%+w|%#w', '[9223372036854775808, 9223372036854775808]'), '%!w(*big.Int=&{neg:false abs:[9223372036854775808]})|%!w(*big.Int=&big.Int{neg:false, abs:big.nat{0x8000000000000000}})');
  assert.equal(fmt('%v', '[1e30 + 1]'), '1000000000000000000000000000001');
  assert.equal(fmt('%v', '[10.00 + 5]'), '15');
  assert.equal(fmt('%v', '[1.50]'), '1.5');
  assert.equal(fmt('hi', '[]'), 'hi');
});

test('integer verbs, signs, prefixes and padding', () => {
  assert.equal(fmt('%d', '[5]'), '5');
  assert.equal(fmt('%d', '[9223372036854775807]'), '9223372036854775807');
  assert.equal(fmt('%d', '[9223372036854775808]'), '9223372036854775808');
  assert.equal(fmt('%d', '[-123456789012345678901234567890]'), '-123456789012345678901234567890');
  assert.equal(fmt('%x %X %o %O %b', '[255, 255, 8, 8, 5]'), 'ff FF 10 0o10 101');
  assert.equal(fmt('%#x %#X %#o %#O %#b', '[255, 255, 8, 8, 5]'), '0xff 0XFF 010 0o010 0b101');
  assert.equal(fmt('%#o %#x %#b', '[0, 0, 0]'), '0 0x0 0b0');
  assert.equal(fmt('%x', '[18446744073709551616]'), '10000000000000000');
  assert.equal(fmt('%x %X %o %b', '[-1, -1, -8, -5]'), '-1 -1 -10 -101');
  assert.equal(fmt('%5d|%-5d|%05d|%+d|% d', '[42, 42, -42, 42, 42]'), '   42|42   |-0042|+42| 42');
  assert.equal(fmt('%#08x|%#08b', '[255, 5]'), '0x000000ff|0b00000101');
  assert.equal(fmt('%8.3d|%.0d|%d', '[7, 0, 0]'), '     007||0');
});

test('string, quote and rune verbs count runes, or bytes for hex', () => {
  assert.equal(fmt('%s', '["日本語"]'), '日本語');
  assert.equal(fmt('%q', '["a\\"b\\t日"]'), '"a\\"b\\t日"');
  assert.equal(fmt('%+q', '["日本"]'), '"\\u65e5\\u672c"');
  assert.equal(fmt('%#q', '["日"]'), '`日`');
  assert.equal(fmt('%.2q|%8.3q', '["abc", "abcdef"]'), '"ab"|   "abc"');
  assert.equal(fmt('%x %X %#x % x %# x', '["日", "ab", "ab", "ab", "ab"]'), 'e697a5 6162 0x6162 61 62 0x61 0x62');
  assert.equal(fmt('%.1x|%.3s|%5.1s|', '["日", "日本語日", "日本"]'), 'e6|日本語|    日|');
  assert.equal(fmt('%c %c %U %#U', '[65, 26085, 26085, 65]'), "A 日 U+65E5 U+0041 'A'");
  assert.equal(fmt('%q|%+c|%U', '[65, 65, -1]'), "'A'|A|U+FFFFFFFFFFFFFFFF");
  assert.equal(fmt('%c', '[-1]'), '\ufffd');
  assert.equal(fmt('%5v|%-3v|', '["ab", "c"]'), '   ab|c  |');
});

test('float verbs follow Go strconv, including exponents and general format', () => {
  assert.equal(fmt('%f', '[3.1415]'), '3.141500');
  assert.equal(fmt('%.2f', '[3.1415]'), '3.14');
  assert.equal(fmt('%8.2f|%-8.2f|', '[3.1415, 3.1415]'), '    3.14|3.14    |');
  assert.equal(fmt('%.0f %.0f|%f', '[2.5, 3.5, -0.0]'), '2 4|-0.000000');
  assert.equal(fmt('%e|%.2e|%E', '[1234.5678, 0.001234, 1234.5678]'), '1.234568e+03|1.23e-03|1.234568E+03');
  assert.equal(fmt('%g %G %.3g %#g', '[1234.5, 0.00001234, 1234.5, 1.0]'), '1234.5 1.234E-05 1.23e+03 1.00000');
  assert.equal(fmt('%g|%g|%v|%v', '[100000.0, 1000000.0, 1e21, 1234567.0]'), '100000|1e+06|1e+21|1.234567e+06');
  assert.equal(fmt('%+08.2f|% .3f', '[3.5, 3.14159]'), '+0003.50| 3.142');
  assert.equal(fmt('%f|%v', '[1e2, 1e30 + 1]'), '100.000000|1000000000000000000000000000001');
  assert.equal(fmt('%#b|%#.4b|%0#8.4b', '[1.5, 1.5, 1.5]'), '6755399441055744p-52|6755399441055744p-52|6755399441055744p-52');
  assert.equal(fmt('%v|%v', '[0.000001, 1e-7]'), '1e-06|1e-07');
});

test('argument indexes, star width and precision, and malformed formats', () => {
  assert.equal(fmt('%[2]d %[1]d', '[7, 9]'), '9 7');
  assert.equal(fmt('%*d|%.*f|%*.*f', '[5, 42, 2, 3.14159, 8, 2, 3.14159]'), '   42|3.14|    3.14');
  assert.equal(fmt('%[2]*d', '[3, 42]'), '%!d(MISSING)');
  assert.equal(fmt('%[0]d|%[-1]d', '[1, 1]'), '%!d(BADINDEX)|%!d(BADINDEX)');
  assert.equal(fmt('%v %v|%v', '[1, 1]'), '1 1|%!v(MISSING)');
  assert.equal(fmt('%v %v|hi|', '[1, 2, 3]'), '1 2|hi|%!(EXTRA int64=3)');
  assert.equal(fmt('%', '[1]'), '%!(NOVERB)%!(EXTRA int64=1)');
  assert.equal(fmt('%!', '[1]'), '%!!(int64=1)');
  assert.equal(fmt('%[', '[1]'), '%!(NOVERB)');
  assert.equal(fmt('%1.2', '[1]'), '%!(NOVERB)%!(EXTRA int64=1)');
  assert.equal(fmt('%t|%p|%U|%d', '[true, 1, "a", "a"]'), '%!t(string=true)|%!p(int64=1)|%!U(string=a)|%!d(string=a)');
  assert.equal(fmt('%v %%|%-05d|%0-5d', '[1, 42, 42]'), '1 %|42   |42   ');
});

test('operand checks, arity, strict mode and evaluation inside rules', () => {
  assert.equal(rego({ query: 'x := sprintf("%v", [input.missing])' }), '[]');
  assert.equal(rego({ query: 'x := sprintf("%v", input.a)', input: '{"a":"a"}' }), '[]');
  throws('x := sprintf("%v", input.a)', 'eval_type_error', 'sprintf: operand 2 must be array but got string',
    { input: '{"a":"a"}', strict: true });
  throws('x := sprintf(input.a, [1])', 'eval_type_error', 'sprintf: operand 1 must be string but got array',
    { input: '{"a":[]}', strict: true });
  throws('x := sprintf(1, ["a"])', 'rego_type_error', 'sprintf: invalid argument(s)');
  throws('x := sprintf("%v", "a")', 'rego_type_error', 'sprintf: invalid argument(s)');
  throws('x := sprintf("%v", {1})', 'rego_type_error', 'sprintf: invalid argument(s)');
  throws('x := sprintf("%v")', 'rego_type_error', 'sprintf: arity mismatch');
  throws('x := sprintf("%v", [1], [2])', 'rego_type_error', 'sprintf: arity mismatch');
  throws('x := sprintf(y, ["a"])', 'rego_unsafe_var_error', 'var y is unsafe');
  const module = 'package t\n\np := x if {\n\tx := sprintf("%s=%d", ["a", 3])\n}\n';
  assert.deepEqual(vals('data.t.p = x', { modules: [module] }), ['a=3']);
});
