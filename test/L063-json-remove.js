// L063-json-remove: json.remove (DESIGN.md "Leaves"). Expected outcomes are OPA v1.23.0's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const vals = (query, options = {}) => JSON.parse(rego({ query, ...options })).map((row) => row.bindings?.x);
const one = (expr) => vals(`x := ${expr}`)[0];
const remove = (value, paths) => one(`json.remove(${value}, ${paths})`);
const throws = (query, message, options = {}) => assert.throws(
  () => rego({ query, ...options }),
  (err) => err.name === 'RegoError' && err.code === 'eval_type_error' && err.message === message,
);

test('path strings and arrays remove subtrees; missing paths change nothing', () => {
  const value = '{"a": {"b": {"c": 7, "d": 8}, "e": 9}, "f": [10, {"g": 11}]}';
  assert.deepEqual(remove(value, '{"a/b/c"}'), { a: { b: { d: 8 }, e: 9 }, f: [10, { g: 11 }] });
  assert.deepEqual(remove(value, '{"a/b/c", "a/e"}'), { a: { b: { d: 8 } }, f: [10, { g: 11 }] });
  assert.deepEqual(remove(value, '["a/b/c", "f/1/g"]'), { a: { b: { d: 8 }, e: 9 }, f: [10, {}] });
  assert.deepEqual(remove(value, '{["a", "b", "d"], ["f", "0"]}'), { a: { b: { c: 7 }, e: 9 }, f: [{ g: 11 }] });
  assert.deepEqual(remove(value, '{"a/b/c/d"}'), JSON.parse(value));
  assert.deepEqual(remove(value, '{"a/9/z"}'), JSON.parse(value));
});

test('arrays remove named string indices and shift later elements left', () => {
  assert.deepEqual(remove('{"a": [{"b": 7, "c": 8}, {"d": 9}]}', '{"a/0/b", "a/1"}'), { a: [{ c: 8 }] });
  assert.deepEqual(remove('{"a": [1, 2, 3]}', '{"a/0", "a/2"}'), { a: [2] });
  assert.deepEqual(remove('{"a": [1, 2, 3]}', '{"a/3", "a/x"}'), { a: [1, 2, 3] });
  assert.deepEqual(remove('{"a": [1, 2, 3]}', '{["a", 0]}'), { a: [1, 2, 3] });
  assert.deepEqual(remove('{"a": [[1, 2], {"b": [3, 4]}]}', '{"a/0/1", "a/1/b/0"}'), { a: [[1], { b: [4] }] });
});

test('scalars under an object filter leaf stay; a null leaf removes any value', () => {
  assert.deepEqual(remove('{"a": 1, "b": 2}', '{"a/b"}'), { a: 1, b: 2 });
  assert.deepEqual(remove('{"a": {"b": 7}, "c": 1}', '{"a", "a/b"}'), { c: 1 });
  assert.deepEqual(remove('{"a": [1, 2]}', '{"a"}'), {});
  assert.deepEqual(remove('{"a": {"b": 7}}', '{"a/b", "a"}'), {});
  assert.deepEqual(remove('{"a": {"b": 7}}', '{"a", "a/b"}'), {});
  assert.deepEqual(remove('{"a": {"b": 1}}', '{"a/b/c"}'), { a: { b: 1 } });
});

test('sets remove named members by value equality; numbers and strings differ', () => {
  assert.deepEqual(remove('{"a": {"x", "y"}}', '{"a/x"}'), { a: ['y'] });
  assert.deepEqual(remove('{"a": {"x", "y"}}', '{"a/x/z"}'), { a: ['x', 'y'] });
  assert.deepEqual(remove('{"a": {1, 2, 3}}', '{"a/1"}'), { a: [1, 2, 3] });
  assert.deepEqual(remove('{"a": {1, 2, 3}}', '{["a", 2]}'), { a: [1, 3] });
  assert.deepEqual(remove('{"a": {"x", [1, 2], 3}}', '{["a", [1, 2]]}'), { a: [3, 'x'] });
});

test('pointers: leading and empty slashes, ~1 and ~0 escapes, empty ref', () => {
  const value = '{"": 1, "a": {"": {"b": 3, "c": 4}}, "a/b": 5, "~": 6, "~0": 7, "~1": 8}';
  assert.deepEqual(remove(value, '{"/", "//a"}'), { 'a/b': 5, '~': 6, '~0': 7, '~1': 8 });
  assert.deepEqual(remove(value, '{"a//b"}'), { '': 1, a: { '': { c: 4 } }, 'a/b': 5, '~': 6, '~0': 7, '~1': 8 });
  assert.deepEqual(remove(value, '{"a~1b", "~0", "~01", "~10"}'),
    { '': 1, a: { '': { b: 3, c: 4 } }, '~0': 7 });
  assert.deepEqual(remove('{"a": 1, "b": 2}', '{""}'), { a: 1, b: 2 });
  assert.deepEqual(remove('{"a": 1, "b": 2}', '[]'), { a: 1, b: 2 });
  assert.deepEqual(remove('{"a": 1, "b": 2}', 'set()'), { a: 1, b: 2 });
  assert.deepEqual(remove('{"a": 1, "b": 2}', '{[""], ["a"]}'), { b: 2 });
});

test('object keys match path segments by value, including numbers', () => {
  assert.deepEqual(remove('{1: "one", "1": "str", 2: "two"}', '{"1"}'), { 1: 'one', 2: 'two' });
  assert.deepEqual(remove('{1: "one", "1": "str", 2: "two"}', '{[1]}'), { 1: 'str', 2: 'two' });
  assert.deepEqual(remove('{1: "one", 2: "two"}', '{[1], [2]}'), {});
});

test('operand checks, strict errors and non-strict undefined', () => {
  assert.equal(rego({ query: 'x := json.remove(input.v, {"a"})', input: '{"v":"s"}' }), '[]');
  assert.equal(rego({ query: 'x := json.remove({}, input.v)', input: '{"v":1}' }), '[]');
  throws('x := json.remove(input.v, {"a"})', 'json.remove: operand 1 must be object but got null',
    { input: '{"v":null}', strict: true });
  throws('x := json.remove(input.v, {"a"})', 'json.remove: operand 1 must be object but got boolean',
    { input: '{"v":true}', strict: true });
  throws('x := json.remove(input.v, {"a"})', 'json.remove: operand 1 must be object but got array',
    { input: '{"v":[]}', strict: true });
  throws('x := json.remove({}, input.v)', 'json.remove: operand 2 must be one of {set, array} but got string',
    { input: '{"v":"a"}', strict: true });
  throws('x := json.remove({}, input.v)', 'json.remove: operand 2 must be one of {set, array} but got object',
    { input: '{"v":{"x":1}}', strict: true });
  throws('x := json.remove({}, input.v)',
    'json.remove: operand 2 must be one of {set, array} containing string paths or array of path segments but got number',
    { input: '{"v":[1]}', strict: true });
  throws('x := json.remove({}, input.v)',
    'json.remove: operand 2 must be one of {set, array} containing string paths or array of path segments but got null',
    { input: '{"v":[null]}', strict: true });
  throws('x := json.remove({}, {input.v})',
    'json.remove: operand 2 must be one of {set, array} containing string paths or array of path segments but got object',
    { input: '{"v":{"x":1}}', strict: true });
  throws('x := json.remove({}, {input.a, input.b})',
    'json.remove: operand 2 must be one of {set, array} containing string paths or array of path segments but got boolean',
    { input: '{"a":1,"b":false}', strict: true });
  assert.throws(() => rego({ query: 'x := json.remove(5, {"a"})' }),
    (err) => err.name === 'RegoError' && err.code === 'rego_type_error'
      && err.message === 'json.remove: invalid argument(s)');
});

test('json.remove works inside rules and leaves its argument untouched', () => {
  const module = 'package t\n\np := x if {\n\tv := {"a": {"b": 2, "c": 3}}\n\tw := json.remove(v, {"a/b"})\n\tx := [w, v]\n}\n';
  assert.deepEqual(vals('data.t.p = x', { modules: [module] }),
    [[{ a: { c: 3 } }, { a: { b: 2, c: 3 } }]]);
});
