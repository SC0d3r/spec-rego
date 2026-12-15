// L086-hashes SHA-1 (FIPS 180-4): a 160-bit digest of bytes, big-endian words and output.

import { addState, finish, rotl, runBlocks, wordsOf } from './bytes.js';

const H0 = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];

function sha1Block(state, data, offset) {
  const words = wordsOf(data, offset, true);
  const w = new Array(80);
  for (let i = 0; i < 16; i += 1) w[i] = words[i];
  for (let i = 16; i < 80; i += 1) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
  let a = state[0];
  let b = state[1];
  let c = state[2];
  let d = state[3];
  let e = state[4];
  for (let i = 0; i < 80; i += 1) {
    let f;
    let k;
    if (i < 20) {
      f = (b & c) | (~b & d);
      k = 0x5a827999;
    } else if (i < 40) {
      f = b ^ c ^ d;
      k = 0x6ed9eba1;
    } else if (i < 60) {
      f = (b & c) | (b & d) | (c & d);
      k = 0x8f1bbcdc;
    } else {
      f = b ^ c ^ d;
      k = 0xca62c1d6;
    }
    const temp = (rotl(a, 5) + f + e + k + w[i]) >>> 0;
    e = d;
    d = c;
    c = rotl(b, 30);
    b = a;
    a = temp;
  }
  addState(state, [a, b, c, d, e]);
}

/** The SHA-1 digest (20 bytes, Uint8Array) of a byte sequence. */
export function sha1(bytes) {
  const state = runBlocks(bytes, sha1Block, H0, true);
  return finish(state, 20, true);
}
