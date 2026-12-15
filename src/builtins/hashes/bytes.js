// L086-hashes helpers: UTF-8 bytes, message padding, 32-bit words, rotations and hex text shared by
// the MD5, SHA-1 and SHA-256 digests. A Rego string is a well-formed JS string; its UTF-8 bytes are
// what Go hashes.

function pushUtf8(out, cp) {
  if (cp < 0x80) out.push(cp);
  else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
  else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
}

/** The UTF-8 bytes of a well-formed JS string, a lone surrogate read as U+FFFD. */
export function utf8Bytes(text) {
  const out = [];
  for (const ch of text) {
    let cp = ch.codePointAt(0);
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    pushUtf8(out, cp);
  }
  return out;
}

/** Bytes padded with 0x80 and the 64-bit bit length, big-endian or little-endian length. */
export function padded(bytes, bigEndian) {
  const len = bytes.length;
  const total = Math.ceil((len + 9) / 64) * 64;
  const out = new Uint8Array(total);
  out.set(bytes);
  out[len] = 0x80;
  const bits = len * 8;
  const high = Math.floor(bits / 0x100000000);
  const low = bits >>> 0;
  if (bigEndian) {
    write32be(out, total - 8, high);
    write32be(out, total - 4, low);
  } else {
    write32le(out, total - 8, low);
    write32le(out, total - 4, high);
  }
  return out;
}

export function read32be(b, i) {
  return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
}

export function read32le(b, i) {
  return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
}

export function write32be(b, i, v) {
  b[i] = (v >>> 24) & 0xff;
  b[i + 1] = (v >>> 16) & 0xff;
  b[i + 2] = (v >>> 8) & 0xff;
  b[i + 3] = v & 0xff;
}

export function write32le(b, i, v) {
  b[i] = v & 0xff;
  b[i + 1] = (v >>> 8) & 0xff;
  b[i + 2] = (v >>> 16) & 0xff;
  b[i + 3] = (v >>> 24) & 0xff;
}

export function rotl(x, n) {
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

export function rotr(x, n) {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

/** The 16 words of a 64-byte block, big-endian or little-endian. */
export function wordsOf(data, offset, bigEndian) {
  const words = new Array(16);
  for (let i = 0; i < 16; i += 1) {
    words[i] = bigEndian ? read32be(data, offset + i * 4) : read32le(data, offset + i * 4);
  }
  return words;
}

/** Add the working variables into the state, each modulo 2^32. */
export function addState(state, values) {
  for (let i = 0; i < values.length; i += 1) state[i] = (state[i] + values[i]) >>> 0;
}

/** Run the compression function over the padded bytes of `bytes`, starting from `initial`. */
export function runBlocks(bytes, block, initial, bigEndian) {
  const data = padded(bytes, bigEndian);
  const state = initial.slice();
  for (let offset = 0; offset < data.length; offset += 64) block(state, data, offset);
  return state;
}

/** The state's words as `length` bytes, big-endian or little-endian. */
export function finish(state, length, bigEndian) {
  const out = new Uint8Array(length);
  for (let i = 0; i < state.length; i += 1) {
    if (bigEndian) write32be(out, i * 4, state[i]);
    else write32le(out, i * 4, state[i]);
  }
  return out;
}

const HEX = '0123456789abcdef';

/** Lowercase hex of a byte sequence, as Go's hex.EncodeToString writes it. */
export function hexOf(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += HEX[bytes[i] >> 4] + HEX[bytes[i] & 15];
  return out;
}
