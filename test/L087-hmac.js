// L087-hmac: crypto.hmac.md5, .sha1, .sha256, .sha512 and crypto.hmac.equal as OPA v1.23.0.

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { rego } from '../src/index.js';
import { hmac } from '../src/builtins/hmac.js';
import { hexOfBytes, utf8Bytes } from '../src/builtins/hmac/bytes.js';

const run = (query, extra = {}) => rego({ query, ...extra });

function call(query, extra = {}) {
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

const viaInput = (query, value) => call(query, { input: JSON.stringify(value) });
const failInput = (query, value) => failure(query, { input: JSON.stringify(value) });
const reference = (algorithm, message, key) => createHmac(algorithm, key).update(message, 'utf8').digest('hex');

test('crypto.hmac.md5, sha1, sha256 and sha512 match the OPA vectors', () => {
  assert.equal(call('crypto.hmac.md5("foo", "bar")'), '31b6db9e5eb4addb42f1a6ca07367adc');
  assert.equal(call('crypto.hmac.sha1("foo", "bar")'), '85d155c55ed286a300bd1cf124de08d87e914f3a');
  assert.equal(call('crypto.hmac.sha256("foo", "bar")'), '147933218aaabc0b8b10a2b3a5c34684c8d94341bcf10a4736dc7270f7741851');
  assert.equal(call('crypto.hmac.md5("åäöçß🥲♙Ω", "秘密の")'), '20a8743c2157ac60b7e8b79c83651b8d');
  assert.equal(call('crypto.hmac.sha1("åäöçß🥲♙Ω", "秘密の")'), '81759c39013935fcf0de833d44c8018d7c1455dd');
  assert.equal(call('crypto.hmac.sha256("åäöçß🥲♙Ω", "秘密の")'), 'eb90daeb76d4b2571fbdaf94bbb240809faa8fed93ec0c260dd38c3fdf8d963a');
  const expected512 = '192f5afded233d6e21427aa26ed267ac118cfa2971013d91cbed530c0b208d78'
    + '138b83dfe1d6cc3553d7bd518f22a481402c723028e1279d1ffbe8f11ea6b125';
  assert.equal(call('crypto.hmac.sha512("åäöçß🥲♙Ω", "秘密の")'), expected512);
});

test('empty operands and long keys use the RFC 2104 construction', () => {
  for (const algorithm of ['md5', 'sha1', 'sha256', 'sha512']) {
    assert.equal(call(`crypto.hmac.${algorithm}("", "")`), reference(algorithm, '', ''));
    const key = 'k'.repeat(algorithm === 'sha512' ? 200 : 100);
    const message = 'm'.repeat(257);
    const got = viaInput(`crypto.hmac.${algorithm}(input.message, input.key)`, { message, key });
    assert.equal(got, reference(algorithm, message, key));
  }
});

test('crypto.hmac.equal compares the two strings byte for byte', () => {
  assert.equal(call('crypto.hmac.equal("31b6db9e5eb4addb42f1a6ca07367adc", "31b6db9e5eb4addb42f1a6ca07367adc")'), true);
  assert.equal(call('crypto.hmac.equal("31b6db9e5eb4addb42f1a6ca07367adc", "31b6db9e5eb4addb")'), false);
  assert.equal(call('crypto.hmac.equal("AB", "ab")'), false);
  assert.equal(call('crypto.hmac.equal("zz", "zz")'), true);
  assert.equal(call('crypto.hmac.equal("", "")'), true);
  assert.equal(call('crypto.hmac.equal("é", "é")'), true);
  assert.equal(call('crypto.hmac.equal("é", "e")'), false);
});

test('a wrong operand type is OPA eval_type_error and non-strict leaves it undefined', () => {
  const md5 = 'eval_type_error crypto.hmac.md5: operand ';
  assert.equal(failInput('crypto.hmac.md5(input.a, input.b)', { a: 1, b: 'k' }), `${md5}1 must be string but got number`);
  assert.equal(failInput('crypto.hmac.md5(input.a, input.b)', { a: 'm', b: 2 }), `${md5}2 must be string but got number`);
  const equal = 'eval_type_error crypto.hmac.equal: operand ';
  assert.equal(failInput('crypto.hmac.equal(input.a, input.b)', { a: 1, b: 'a' }), `${equal}1 must be string but got number`);
  assert.equal(failInput('crypto.hmac.equal(input.a, input.b)', { a: 'a', b: 2 }), `${equal}2 must be string but got number`);
  const rows = JSON.parse(run('crypto.hmac.md5(input.a, input.b)', { input: JSON.stringify({ a: 1, b: 'k' }) }));
  assert.deepEqual(rows, []);
});

test('module rule calls, bound output and the exported hmac() helper', () => {
  const modules = ['package test\nf(m, k) := crypto.hmac.sha256(m, k)\n'];
  assert.equal(
    call('data.test.f("foo", "bar")', { modules }),
    '147933218aaabc0b8b10a2b3a5c34684c8d94341bcf10a4736dc7270f7741851',
  );
  const rows = JSON.parse(run('crypto.hmac.md5(input, "secret", x)', { input: JSON.stringify('lorem ipsum') }));
  assert.equal(rows[0].bindings.x, reference('md5', 'lorem ipsum', 'secret'));
  const raw = hmac('sha256', utf8Bytes('bar'), utf8Bytes('foo'));
  assert.equal(hexOfBytes(raw), '147933218aaabc0b8b10a2b3a5c34684c8d94341bcf10a4736dc7270f7741851');
});
