const test = require('node:test');
const { after } = test;
const assert = require('node:assert');
const { crc32, pageAt } = require('../src/ogg');
const { PRE, oggFile, tmpResources, writeSession, get } = require('./helpers');

function pages(buf) {
  const out = [];
  for (let off = 0; ;) {
    const p = pageAt(buf, off);
    if (!p) break;
    out.push({ buf: buf.subarray(off, off + p.len), granule: p.granule, seq: buf.readUInt32LE(off + 18), body: buf.toString('latin1', off + p.bodyAt, off + p.len) });
    off += p.len;
  }
  return out;
}

test('audio: from=0 is the file; from>0 is rebased with valid pages; ends with the session', async () => {
  const dir = tmpResources();
  const file = oggFile(10);
  writeSession(dir, '1000', { endedAt: 5000, durationMs: 200 }, file);
  const { server, watch } = require('../src/server.js');
  watch();
  await new Promise((r) => server.listen(0, r));
  after(() => { server.closeAllConnections(); server.close(); }); // also on failure, or node --test hangs
  const port = server.address().port;

  const all = await get(port, '/audio/1000?from=0');
  assert.deepStrictEqual(all.body, Buffer.concat(file));

  const cut = pages((await get(port, '/audio/1000?from=100')).body);
  assert.deepStrictEqual(cut.map((p) => p.body.replace(/^.*(a\d\d)$/s, '$1')).slice(2), ['a05', 'a06', 'a07', 'a08', 'a09', 'a10']);
  assert.deepStrictEqual(cut.slice(0, 2).map((p) => p.granule), [0n, 0n]);   // headers kept
  assert.strictEqual(cut[2].granule, BigInt(PRE + 960));                      // first page re-based to start at 0 (+ preskip)
  assert.strictEqual(cut[3].granule, BigInt(PRE + 1920));
  assert.deepStrictEqual(cut.map((p) => p.seq), [0, 1, 2, 3, 4, 5, 6, 7]);    // contiguous
  for (const p of cut) {                                                      // CRCs valid
    const z = Buffer.from(p.buf);
    z.writeUInt32LE(0, 22);
    assert.strictEqual(crc32(z), p.buf.readUInt32LE(22));
  }

});

