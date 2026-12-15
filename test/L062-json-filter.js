// L062-json-filter: json.filter (DESIGN.md "Leaves"). Expected outcomes are OPA v1.23.0's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const vals = (query, options = {}) => JSON.parse(rego({ query, ...options })).map((row) => row.bindings?.x);
const one = (expr) => vals(`x := ${expr}`)[0];
const filter = (value, paths) => one(`json.filter(${value}, ${paths})`);
const throws = (query, message, options = {}) => assert.throws(
  () => rego({ query, ...options }),
  (err) => err.name === 'RegoError' && err.code === 'eval_type_error' && err.message === message,
);

test('path strings and arrays select subtrees, sharing prefixes', () => {
  const value = '{"a": {"b": {"c": 7, "d": 8}, "e": 9}, "f": [10, {"g": 11}]}';
  assert.deepEqual(filter(value, '{"a/b/c"}'), { a: { b: { c: 7 } } });
  assert.deepEqual(filter(value, '{"a/b/c", "a/e"}'), { a: { b: { c: 7 }, e: 9 } });
  assert.deepEqual(filter(value, '["a/b/c", "f/1/g"]'), { a: { b: { c: 7 } }, f: [{ g: 11 }] });
  assert.deepEqual(filter(value, '{["a", "b", "d"], ["f", "0"]}'), { a: { b: { d: 8 } }, f: [10] });
  assert.deepEqual(filter(value, '{"f/1"}'), { f: [{ g: 11 }] });
});

test('arrays keep only named string indices; a scalar keeps itself under any filter', () => {
  const value = '{"a": [{"b": 7, "c": 8}, {"d": 9}, 3]}';
  assert.deepEqual(filter(value, '{"a/0/b", "a/1"}'), { a: [{ b: 7 }, { d: 9 }] });
  assert.deepEqual(filter(value, '{"a/2/x"}'), { a: [3] });
  assert.deepEqual(filter(value, '{"a/0"}'), { a: [{ b: 7, c: 8 }] });
  assert.deepEqual(filter(value, '{["a", 0]}'), { a: [] });
  assert.deepEqual(filter(value, '{"a/9"}'), { a: [] });
  assert.deepEqual(filter('{"a": [1, [2, 3]]}', '{"a/1/0"}'), { a: [[2]] });
});

test('sets keep the members the tree names, by value equality', () => {
  assert.deepEqual(filter('{"a": {"x", "y"}}', '{"a/x"}'), { a: ['x'] });
  assert.deepEqual(filter('{"a": {"x", "y"}}', '{"a/x/z"}'), { a: ['x'] });
  assert.deepEqual(filter('{"a": {1, 2, 3}}', '{"a/1"}'), { a: [] });
  assert.deepEqual(filter('{"a": {1, 2, 3}}', '{["a", 2]}'), { a: [2] });
  assert.deepEqual(filter('{"a": {"x", [1, 2]}}', '{["a", [1, 2]]}'), { a: [[1, 2]] });
});

test('pointers: leading and empty slashes, ~1 and ~0 escapes, empty ref', () => {
  const value = '{"": 1, "a": {"": {"b": 3}}, "a/b": 4, "~": 5, "~0": 6, "~1": 7}';
  assert.deepEqual(filter(value, '{"", "/", "a//b", "a~1b", "~0", "~01", "~10"}'),
    { '': 1, a: { '': { b: 3 } }, 'a/b': 4, '~': 5, '~1': 7 });
  assert.deepEqual(filter(value, '{"a~1b", "~0", "~01", "~10"}'), { 'a/b': 4, '~': 5, '~1': 7 });
  assert.deepEqual(filter(value, '{"//a//b"}'), { a: { '': { b: 3 } } });
  assert.deepEqual(filter(value, '{"//a///b"}'), { a: { '': {} } });
  assert.deepEqual(filter('{"a": 1}', '{""}'), {});
});

test('a prefix leaf wins over a deeper path and over empty filters', () => {
  const value = '{"a": {"b": {"c": 1}}}';
  assert.deepEqual(filter(value, '{"a", "a/b"}'), value ? JSON.parse(value) : null);
  assert.deepEqual(filter(value, '[["a", "b"], "a"]'), { a: { b: { c: 1 } } });
  assert.deepEqual(filter(value, '[["a", "b"], ["a", "b", "c"]]'), { a: { b: { c: 1 } } });
  assert.deepEqual(filter(value, '[]'), {});
  assert.deepEqual(filter(value, 'set()'), {});
  assert.deepEqual(filter('{}', '{"a/b"}'), {});
});

test('object keys match path segments by value, including numbers', () => {
  assert.deepEqual(filter('{1: "one", "1": "str"}', '{"1"}'), { 1: 'str' });
  assert.deepEqual(filter('{1: "one", 2: "two"}', '{[1]}'), { 1: 'one' });
  assert.deepEqual(filter('{"a": {"b": 1}}', '{["a", ["b"]]}'), { a: {} });
});

test('operand checks, strict errors and non-strict undefined', () => {
  assert.equal(rego({ query: 'x := json.filter(input.v, {"a"})', input: '{"v":5}' }), '[]');
  assert.equal(rego({ query: 'x := json.filter({}, input.v)', input: '{"v":"a"}' }), '[]');
  throws('x := json.filter(input.v, {"a"})', 'json.filter: operand 1 must be object but got number',
    { input: '{"v":5}', strict: true });
  throws('x := json.filter(input.v, {"a"})', 'json.filter: operand 1 must be object but got array',
    { input: '{"v":[1]}', strict: true });
  throws('x := json.filter(input.v, {"a"})', 'json.filter: operand 1 must be object but got null',
    { input: '{"v":null}', strict: true });
  throws('x := json.filter({}, input.v)', 'json.filter: operand 2 must be one of {set, array} but got string',
    { input: '{"v":"a"}', strict: true });
  throws('x := json.filter({}, input.v)', 'json.filter: operand 2 must be one of {set, array} but got null',
    { input: '{"v":null}', strict: true });
  throws('x := json.filter({}, input.v)',
    'json.filter: operand 2 must be one of {set, array} containing string paths or array of path segments but got number',
    { input: '{"v":[1]}', strict: true });
  throws('x := json.filter({}, input.v)',
    'json.filter: operand 2 must be one of {set, array} containing string paths or array of path segments but got boolean',
    { input: '{"v":[true]}', strict: true });
  throws('x := json.filter({}, input.v)',
    'json.filter: operand 2 must be one of {set, array} containing string paths or array of path segments but got object',
    { input: '{"v":[{"x":1}]}', strict: true });
  throws('x := json.filter({}, {input.v})',
    'json.filter: operand 2 must be one of {set, array} containing string paths or array of path segments but got number',
    { input: '{"v":1}', strict: true });
  assert.throws(() => rego({ query: 'x := json.filter(5, {"a"})' }),
    (err) => err.name === 'RegoError' && err.code === 'rego_type_error'
      && err.message === 'json.filter: invalid argument(s)');
});

test('json.filter works inside rules and leaves its arguments untouched', () => {
  const module = 'package t\n\np := x if {\n\tv := {"a": {"b": 2, "c": 3}}\n\tx := [json.filter(v, {"a/b"}), v]\n}\n';
  assert.deepEqual(vals('data.t.p = x', { modules: [module] }),
    [[{ a: { b: 2 } }, { a: { b: 2, c: 3 } }]]);
});
