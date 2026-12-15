# L086-hashes: MD5, SHA-1 and SHA-256

`crypto.md5`, `crypto.sha1` and `crypto.sha256` as OPA v1.23.0's builtins (topdown/crypto.go).
Operand 1 must be a string; a wrong type is the `eval_type_error` `crypto.md5: operand 1 must
be string but got number` (and so on), which without strict mode leaves the call undefined.
The operand's text is hashed as its UTF-8 bytes and the result is the lowercase hex digest:
16 bytes (32 hex characters) for MD5, 20 bytes (40) for SHA-1 and 32 bytes (64) for SHA-256.

The three digests are written in plain JavaScript with no host hash or text encoding global:
`src/builtins/hashes/bytes.js` holds UTF-8 encoding, the 0x80 and 64-bit length padding,
32-bit word reads and writes, rotations and hex text; `md5.js`, `sha1.js` and `sha256.js` hold
the RFC 1321 and FIPS 180-4 functions. `hashes.js` registers the builtins and exports
`digest(algorithm, bytes)`, the raw digest as a `Uint8Array` under `md5`, `sha1` or `sha256`,
for the leaves below such as L087-hmac.
