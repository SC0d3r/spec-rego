# L087-hmac: HMAC with MD5, SHA-1, SHA-256 and SHA-512

`crypto.hmac.md5`, `crypto.hmac.sha1`, `crypto.hmac.sha256`, `crypto.hmac.sha512` and
`crypto.hmac.equal` as OPA v1.23.0's builtins (topdown/crypto.go). Each `hmac.<algorithm>(message, key)`
takes two strings; a wrong type is the `eval_type_error` `crypto.hmac.md5: operand 1 must be string
but got number` (or operand 2, in OPA's words), which without strict mode leaves the call undefined.
The message and key are hashed as their UTF-8 bytes with the RFC 2104 construction and the result
is lowercase hex: MD5 16 bytes, SHA-1 20, SHA-256 32, SHA-512 64. `crypto.hmac.equal(mac1, mac2)`
takes two strings and answers whether their UTF-8 bytes are equal.

The RFC 2104 construction lives in `src/builtins/hmac.js`: keys longer than the hash's block size
(64 bytes for MD5, SHA-1 and SHA-256, 128 for SHA-512) are reduced by the hash first, the key block
is XORed with 0x36 and 0x5c, and the outer hash covers the inner digest. The MD5, SHA-1 and SHA-256
functions come from L086's `hashes.js` `digest(algorithm, bytes)`; SHA-512 is written in plain
JavaScript over 64-bit BigInt words in `src/builtins/hmac/sha512.js`, with UTF-8 encoding and
lowercase hex text in `src/builtins/hmac/bytes.js`. `src/builtins/hmac.js` exports
`hmac(algorithm, key, message)`, the raw digest as a `Uint8Array`, for the leaves above it.
