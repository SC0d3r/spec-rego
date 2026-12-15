// L087-hmac: UTF-8 bytes and lowercase hex text for strings and digests.

/** The UTF-8 bytes of a JS string; a lone surrogate becomes U+FFFD as Go's range loop does. */
export function utf8Bytes(text) {
  const out = [];
  for (const ch of text) {
    let cp = ch.codePointAt(0);
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    const width = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    const lead = width === 1 ? 0 : (0xff << (8 - width)) & 0xff;
    out.push(lead | (cp >> (6 * (width - 1))));
    for (let rest = width - 1; rest > 0; rest -= 1) out.push(0x80 | ((cp >> (6 * (rest - 1))) & 0x3f));
  }
  return out;
}

const HEX = '0123456789abcdef';

export function hexOfBytes(bytes) {
  let text = '';
  for (const byte of bytes) text += HEX[byte >> 4] + HEX[byte & 15];
  return text;
}
