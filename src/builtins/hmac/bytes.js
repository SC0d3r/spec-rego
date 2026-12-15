// L087-hmac: UTF-8 bytes and lowercase hex text for strings and digests.

/** The UTF-8 bytes of a JS string; a lone surrogate becomes U+FFFD as Go's range loop does. */
export function utf8Bytes(text) {
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    let cp = text.codePointAt(i);
    if (cp > 0xffff) i += 1;
    else if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return out;
}

const HEX = '0123456789abcdef';

export function hexOfBytes(bytes) {
  let text = '';
  for (const byte of bytes) text += HEX[byte >> 4] + HEX[byte & 15];
  return text;
}
