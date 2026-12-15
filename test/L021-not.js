// L021-not: `not expr`, undefined as true (DESIGN.md "Leaves"). Expected outcomes are OPA v1.23.0's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const rows = (extra) => JSON.parse(rego(extra)).map((row) => JSON.stringify(row.bindings ?? {}));
const run = (query, extra = {}) => rows({ query, ...extra });

/** The rows of `data.test.p = x` for `module`, or the error it raises. */
function inRule(module, input) {
  return run('data.test.p = x', { modules: [module], input });
}

const KW = 'import future.keywords\n';

test('a plain not is an expression: it holds when the expression has no value', () => {
  assert.deepEqual(run('not true'), []);
  assert.deepEqual(run('not false'), ['{}']);
  assert.deepEqual(run('not input.missing', { input: '{}' }), ['{}']);
  assert.deepEqual(run('not input.x', { input: '{"x":false}' }), ['{}']);
  assert.deepEqual(run('not input.x', { input: '{"x":true}' }), []);
  assert.deepEqual(run('not (1 == 2)'), ['{}']);
  assert.deepEqual(run('not (1 == 1)'), []);
  assert.deepEqual(inRule('package test\n\np if { not input.missing }\n'), ['{"x":true}']);
});

test('a body under not, where the module enables one', () => {
  const multi = 'package test\n'
    + KW
    + '\np if {\n  not {\n    input.a\n    input.b\n  }\n}\n\n'
    + 'q if {\n  not {\n    input.a and input.b\n  }\n}\n\n'
    + 'r if {\n  not (input.a or input.b)\n}\n';
  const whole = (input) => rows({ modules: [multi], input, query: 'data.test = x' });
  assert.deepEqual(whole('{"a":true}'), ['{"x":{"p":true,"q":true}}']);
  assert.deepEqual(whole('{"a":true,"b":true}'), ['{"x":{}}']);
  assert.deepEqual(whole('{}'), ['{"x":{"p":true,"q":true,"r":true}}']);
  assert.deepEqual(inRule('package test\n' + KW + '\np if { not { 1 == 2 } }\n'), ['{"x":true}']);
  assert.deepEqual(inRule('package test\n' + KW + '\np if { not { 1 == 1 } }\n'), []);
  assert.deepEqual(inRule('package test\n' + KW + '\np if { not { input.a and (input.b or input.c) } }\n',
    '{"a":true,"c":true}'), []);
  assert.deepEqual(inRule('package test\n' + KW + '\np if { not { input.a } and true }\n', '{}'), ['{"x":true}']);
});

test('each enabling import carries the body form', () => {
  for (const imp of ['future.keywords', 'future.keywords.not', 'rego.v2']) {
    const module = `package test\nimport ${imp}\n\np if { not { input.a } }\n`;
    assert.deepEqual(inRule(module, '{}'), ['{"x":true}'], imp);
    assert.deepEqual(inRule(module, '{"a":true}'), [], imp);
  }
});

test('without the import a brace is a set term and parens stay an expression', () => {
  assert.deepEqual(inRule('package test\n\np if { not (input.a) }\n', '{"a":true}'), []);
  assert.deepEqual(inRule('package test\n\np if { not (input.a) }\n', '{}'), ['{"x":true}']);
  assert.deepEqual(inRule('package test\n\np if { not { input.a } }\n', '{"a":true}'), []);
  assert.throws(
    () => inRule('package test\n\np if {\n  not {\n    input.a\n    input.b\n  }\n}\n', '{}'),
    (e) => e.code === 'rego_parse_error',
  );
});

test('a body under not is a scope of its own, and outer variables stay readable', () => {
  const shadow = 'package test\n' + KW + '\np if {\n  a = 2\n  not {\n    a := 1\n    a == 3\n  }\n  a == 2\n}\n';
  assert.deepEqual(inRule(shadow), ['{"x":true}']);
  const holds = 'package test\n' + KW + '\np if {\n  a = 2\n  not {\n    a := 1\n    a == 1\n  }\n}\n';
  assert.deepEqual(inRule(holds), []);
  const read = 'package test\n' + KW + '\np if {\n  a = 2\n  not { a = 1 }\n}\n';
  assert.deepEqual(inRule(read), ['{"x":true}']);
  const nested = 'package test\n' + KW + '\np if { not { not (input.a) } }\n';
  assert.deepEqual(inRule(nested, '{}'), []);
  assert.deepEqual(inRule(nested, '{"a":true}'), ['{"x":true}']);
  const some = 'package test\n' + KW + '\np if { not { some x; x == 1 } }\n';
  assert.throws(() => inRule(some), (e) => e.code === 'rego_unsafe_var_error');
});

test('a not literal is an operand of and/or', () => {
  const and = 'package test\n' + KW + '\np if { not input.a and input.b }\n';
  assert.deepEqual(inRule(and, '{"b":true}'), ['{"x":true}']);
  assert.deepEqual(inRule(and, '{"a":true,"b":true}'), []);
  const or = 'package test\n' + KW + '\np if { not input.a or input.b }\n';
  assert.deepEqual(inRule(or, '{"b":true}'), ['{"x":true}']);
  assert.deepEqual(inRule(or, '{"a":true,"b":true}'), ['{"x":true}']);
  assert.deepEqual(inRule(or, '{"a":true}'), []);
});

test('with modifiers on a not literal', () => {
  const plain = 'package test\n' + KW + '\np if { not input.a with input as {"a": true} }\n';
  assert.deepEqual(inRule(plain, '{}'), []);
  const body = 'package test\n' + KW + '\np if { not { input.a } with input as {"a": true} }\n';
  assert.deepEqual(inRule(body, '{}'), []);
  const body2 = 'package test\n' + KW + '\np if { not { input.a } with input as {} }\n';
  assert.deepEqual(inRule(body2, '{"a":true}'), ['{"x":true}']);
});
