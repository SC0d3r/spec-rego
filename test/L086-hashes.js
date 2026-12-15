// L086-hashes: crypto.md5, crypto.sha1 and crypto.sha256 as OPA v1.23.0 (topdown/crypto.go):
// each hashes the UTF-8 bytes of its string operand and returns lowercase hex.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { rego } from '../src/index.js';
import { digest } from '../src/builtins/hashes.js';
import { hexOf, utf8Bytes } from '../src/builtins/hashes/bytes.js';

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
const reference = (algorithm, text) => createHash(algorithm).update(text, 'utf8').digest('hex');

test('crypto.md5, crypto.sha1 and crypto.sha256 match OPA test vectors and the standard vectors', () => {
  assert.equal(call('crypto.md5("lorem ipsum")'), '80a751fde577028640c419000e33eba6');
  assert.equal(call('crypto.sha1("lorem ipsum")'), 'bfb7759a67daeb65410490b4d98bb9da7d1ea2ce');
  assert.equal(call('crypto.sha256("lorem ipsum")'), '5e2bf57d3f40c4b6df69daf1936cb766f832374b4fc0259a7cbff06e2f70f269');
  assert.equal(call('crypto.md5("")'), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(call('crypto.sha1("")'), 'da39a3ee5e6b4b0d3255bfef95601890afd80709');
  assert.equal(call('crypto.sha256("")'), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(call('crypto.md5("abc")'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(call('crypto.sha1("abc")'), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(call('crypto.sha256("abc")'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('a string input, a bound output argument and a module rule call', () => {
  assert.equal(viaInput('crypto.sha256(input)', 'abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const rows = JSON.parse(run('crypto.md5(input, x)', { input: JSON.stringify('abc') }));
  assert.equal(rows[0].bindings.x, '900150983cd24fb0d6963f7d28e17f72');
  const modules = ['package test\nf(s) := crypto.sha1(s)\n'];
  assert.equal(call('data.test.f("lorem ipsum")', { modules }), 'bfb7759a67daeb65410490b4d98bb9da7d1ea2ce');
  const bound = JSON.parse(run('x := crypto.sha256(input)', { input: JSON.stringify('') }));
  assert.equal(bound[0].bindings.x, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('hashes run over UTF-8 bytes and every padding boundary', () => {
  const texts = ['é日😀', 'a\u0000b', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(63), 'a'.repeat(64), 'a'.repeat(1000)];
  for (const text of texts) {
    for (const algorithm of ['md5', 'sha1', 'sha256']) {
      assert.equal(viaInput(`crypto.${algorithm}(input)`, text), reference(algorithm, text));
    }
  }
  assert.equal(viaInput('crypto.md5(input)', 'é日😀'), 'ead29fc5896858534e01df248386f928');
  assert.equal(viaInput('crypto.sha1(input)', 'é日😀'), 'b3caa6e7b264a782a297c97e6a275f65f31c3638');
  assert.equal(viaInput('crypto.sha256(input)', 'é日😀'), '48461f9ffd00e070c49b8c64d3a1cefcc2aaf0cc200b70305d7fea432951f5f3');
  assert.equal(viaInput('crypto.md5(input)', 'a\u0000b'), '70350f6027bce3713f6b76473084309b');
});

test('a non-string operand is operand 1 eval_type_error and undefined without strict', () => {
  assert.equal(failInput('crypto.md5(input)', 1), 'eval_type_error crypto.md5: operand 1 must be string but got number');
  assert.equal(failInput('crypto.sha1(input)', true), 'eval_type_error crypto.sha1: operand 1 must be string but got boolean');
  assert.equal(failInput('crypto.sha256(input)', null), 'eval_type_error crypto.sha256: operand 1 must be string but got null');
  assert.equal(failInput('crypto.md5(input)', ['abc']), 'eval_type_error crypto.md5: operand 1 must be string but got array');
  assert.equal(failInput('crypto.sha1(input)', { a: 'b' }), 'eval_type_error crypto.sha1: operand 1 must be string but got object');
  assert.equal(run('crypto.sha256(input)', { input: '1' }), '[]');
});

test('digest export returns the raw bytes under each algorithm', () => {
  const bytes = utf8Bytes('abc');
  assert.ok(digest('md5', bytes) instanceof Uint8Array);
  assert.equal(hexOf(digest('md5', bytes)), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(hexOf(digest('sha1', bytes)), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(hexOf(digest('sha256', bytes)), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(hexOf(digest('sha256', new Uint8Array(0))), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.throws(() => digest('sha512', bytes), /digest: unknown algorithm sha512/);
});
