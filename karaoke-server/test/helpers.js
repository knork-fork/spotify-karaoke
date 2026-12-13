const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { crc32 } = require('../src/ogg');

const PRE = 312;
function page(granule, body, seq) {
  const h = Buffer.alloc(27);
  h.write('OggS', 0, 'latin1');
  h.writeBigInt64LE(BigInt(granule), 6);
  h.writeUInt32LE(7, 14);
  h.writeUInt32LE(seq, 18);
  h[26] = 1;
  const pg = Buffer.concat([h, Buffer.from([body.length]), Buffer.from(body)]);
  pg.writeUInt32LE(crc32(pg), 22);
  return pg;
}
function opusHead() {
  const b = Buffer.alloc(19);
  b.write('OpusHead', 0, 'latin1');
  b[8] = 1; b[9] = 2; b.writeUInt16LE(PRE, 10);
  return page(0, b, 0);
}
// header pages + `n` audio pages of 20 ms each: page k (1-based) ends at 20k ms and has body `a<k>`.
function oggFile(n) {
  const pages = [opusHead(), page(0, 'OpusTags', 1)];
  for (let k = 1; k <= n; k++) pages.push(page(PRE + 960 * k, 'a' + String(k).padStart(2, '0'), 1 + k));
  return pages;
}

function tmpResources() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karaoke-'));
  process.env.KARAOKE_OUTPUT_DIR = dir;
  process.env.KARAOKE_DELAY_MS = '5000';
  return dir;
}
function writeSession(dir, id, meta, audio) {
  const d = path.join(dir, 'sessions', String(id));
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'lyrics.json'), JSON.stringify({ id: String(id), title: 't', startedAt: Number(id), endedAt: null, durationMs: null, lines: [], events: [], ...meta }));
  if (audio) fs.writeFileSync(path.join(d, 'audio.ogg'), Buffer.concat(audio));
  return d;
}
const get = (port, p) => new Promise((resolve) => http.get({ port, path: p }, (res) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
}));

module.exports = { PRE, page, oggFile, tmpResources, writeSession, get };
