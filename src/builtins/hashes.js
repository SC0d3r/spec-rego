// L086-hashes: crypto.md5, crypto.sha1, crypto.sha256 in plain JavaScript. Its row is in DESIGN.md "Leaves".
//
// OPA v1.23.0's topdown/crypto.go computes each digest over the UTF-8 bytes of the string operand
// (builtins.StringOperandByteSlice) and returns lowercase hex; a non-string operand is operand 1's
// eval_type_error (`crypto.md5: operand 1 must be string but got number`). The MD5, SHA-1 and
// SHA-256 functions live in src/builtins/hashes/ as plain JavaScript; `digest(algorithm, bytes)`
// exports the raw digest bytes (a Uint8Array) for the leaves below, such as L087-hmac.

import { InternalError } from '../core/errors.js';
import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { hexOf, utf8Bytes } from './hashes/bytes.js';
import { md5 } from './hashes/md5.js';
import { sha1 } from './hashes/sha1.js';
import { sha256 } from './hashes/sha256.js';

const ALGORITHMS = new Map([
  ['md5', md5],
  ['sha1', sha1],
  ['sha256', sha256],
]);

/** digest(algorithm, bytes): the digest (a Uint8Array) of `bytes` under md5, sha1 or sha256. */
export function digest(algorithm, bytes) {
  const hash = ALGORITHMS.get(algorithm);
  if (hash === undefined) throw new InternalError(`digest: unknown algorithm ${algorithm}`);
  return hash(bytes);
}

function hashResult(name, algorithm, [operand]) {
  return hexOf(digest(algorithm, utf8Bytes(operandOf(name, 1, operand, 'string'))));
}

defineBuiltin('crypto.md5', { fn: (args) => hashResult('crypto.md5', 'md5', args) });
defineBuiltin('crypto.sha1', { fn: (args) => hashResult('crypto.sha1', 'sha1', args) });
defineBuiltin('crypto.sha256', { fn: (args) => hashResult('crypto.sha256', 'sha256', args) });
