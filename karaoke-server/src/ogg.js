'use strict';
// Minimal Ogg page helpers: enough to cut an Ogg/Opus stream at an arbitrary page and re-base it so a browser sees a
// fresh stream starting there (granule positions, sequence numbers and CRCs rewritten).

const CRC = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let r = i << 24;
  for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
  CRC[i] = r >>> 0;
}

function crc32(buf) {
  let c = 0;
  for (let i = 0; i < buf.length; i++) c = ((c << 8) ^ CRC[((c >>> 24) ^ buf[i]) & 0xff]) >>> 0;
  return c;
}

// Page at `off`: null if incomplete, { bad: true } if no capture pattern, else { len, bodyAt, granule }.
function pageAt(buf, off) {
  if (buf.length - off < 27) return null;
  if (buf.toString('latin1', off, off + 4) !== 'OggS') return { bad: true };
  const nseg = buf[off + 26];
  if (buf.length - off < 27 + nseg) return null;
  let body = 0;
  for (let i = 0; i < nseg; i++) body += buf[off + 27 + i];
  const len = 27 + nseg + body;
  if (buf.length - off < len) return null;
  return { len, bodyAt: 27 + nseg, granule: buf.readBigInt64LE(off + 6) };
}

function rewritePage(page, granule, seq) {
  const b = Buffer.from(page);
  b.writeBigInt64LE(granule, 6);
  b.writeUInt32LE(seq, 18);
  b.writeUInt32LE(0, 22);
  b.writeUInt32LE(crc32(b), 22);
  return b;
}

module.exports = { crc32, pageAt, rewritePage };
