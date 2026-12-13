const test = require('node:test');
const assert = require('node:assert');
const { crc32, pageAt } = require('../src/ogg');

// First page (OpusHead) of a real ffmpeg-written audio.ogg: the stored CRC must equal ours.
const REAL = Buffer.from('4f67675300020000000000000000357a8378000000007fcc0f2b01134f707573486561640102780080bb0000000000', 'hex');

test('crc32 matches a real Ogg page', () => {
  const p = pageAt(REAL, 0);
  assert.strictEqual(p.len, REAL.length);
  const stored = REAL.readUInt32LE(22);
  const zeroed = Buffer.from(REAL);
  zeroed.writeUInt32LE(0, 22);
  assert.strictEqual(crc32(zeroed), stored);
});
