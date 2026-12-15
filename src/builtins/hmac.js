// L087-hmac: crypto.hmac.md5, .sha1, .sha256, .sha512 and crypto.hmac.equal as OPA v1.23.0
// (topdown/crypto.go). Each hmac.<algorithm>(message, key) hashes the UTF-8 bytes of both string
// operands with the RFC 2104 construction and returns lowercase hex; wrong operand types are
// operand 1/2 eval_type_error in OPA's words. crypto.hmac.equal compares the two string operands'
// bytes for equality. The leaf exports `hmac(algorithm, key, message)`, the RFC 2104 digest as a
// Uint8Array over the raw key and message bytes, for the leaves above it.

import { InternalError } from '../core/errors.js';
import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { digest } from './hashes.js';
import { hexOfBytes, utf8Bytes } from './hmac/bytes.js';
import { sha512 } from './hmac/sha512.js';

const BLOCK_SIZE = Object.freeze({ md5: 64, sha1: 64, sha256: 64, sha512: 128 });
const HASHES = Object.freeze({
  md5: (bytes) => digest('md5', bytes),
  sha1: (bytes) => digest('sha1', bytes),
  sha256: (bytes) => digest('sha256', bytes),
  sha512,
});

function padKey(key, blockSize, hash) {
  const pressed = key.length > blockSize ? hash(key) : key;
  const out = new Uint8Array(blockSize);
  out.set(pressed);
  return out;
}

/** hmac(algorithm, key, message): the HMAC (a Uint8Array) of the bytes `message` under `key`. */
export function hmac(algorithm, key, message) {
  const hash = HASHES[algorithm];
  const blockSize = BLOCK_SIZE[algorithm];
  if (hash === undefined) throw new InternalError(`hmac: unknown algorithm ${algorithm}`);
  const base = padKey(key, blockSize, hash);
  const innerInput = new Uint8Array(blockSize + message.length);
  for (let i = 0; i < blockSize; i += 1) innerInput[i] = base[i] ^ 0x36;
  innerInput.set(message, blockSize);
  const innerDigest = hash(innerInput);
  const outerInput = new Uint8Array(blockSize + innerDigest.length);
  for (let i = 0; i < blockSize; i += 1) outerInput[i] = base[i] ^ 0x5c;
  outerInput.set(innerDigest, blockSize);
  return hash(outerInput);
}

function hmacResult(name, algorithm, [message, key]) {
  const text = operandOf(name, 1, message, 'string');
  const secret = operandOf(name, 2, key, 'string');
  return hexOfBytes(hmac(algorithm, utf8Bytes(secret), utf8Bytes(text)));
}

function equalResult([first, second]) {
  const left = operandOf('crypto.hmac.equal', 1, first, 'string');
  const right = operandOf('crypto.hmac.equal', 2, second, 'string');
  const a = utf8Bytes(left);
  const b = utf8Bytes(right);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

const hmacBuiltin = (algorithm) => ({
  fn: (args) => hmacResult(`crypto.hmac.${algorithm}`, algorithm, args),
});

defineBuiltin('crypto.hmac.md5', hmacBuiltin('md5'));
defineBuiltin('crypto.hmac.sha1', hmacBuiltin('sha1'));
defineBuiltin('crypto.hmac.sha256', hmacBuiltin('sha256'));
defineBuiltin('crypto.hmac.sha512', hmacBuiltin('sha512'));
defineBuiltin('crypto.hmac.equal', { fn: equalResult });
