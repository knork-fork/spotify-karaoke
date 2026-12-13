const test = require('node:test');
const { after } = test;
const assert = require('node:assert');
const http = require('node:http');
const { tmpResources, writeSession } = require('./helpers');

test('SSE: delay + sessions on connect, and pushed when a session appears', async () => {
  const dir = tmpResources();
  writeSession(dir, '1000', { title: 'one', lines: ['a', 'b'] });
  const { server, watch } = require('../src/server.js');
  watch();
  await new Promise((r) => server.listen(0, r));
  after(() => { server.closeAllConnections(); server.close(); }); // also on failure, or node --test hangs
  const port = server.address().port;

  const msgs = [];
  const req = http.get({ port, path: '/events' });
  const res = await new Promise((r) => req.on('response', r));
  let waiter;
  res.setEncoding('utf8');
  res.on('data', (chunk) => {
    for (const m of chunk.matchAll(/^data: (.*)$/gm)) msgs.push(JSON.parse(m[1]));
    waiter && waiter();
  });
  const until = (n) => new Promise((r, rej) => {
    const t = setTimeout(() => rej(new Error('timeout, got ' + JSON.stringify(msgs))), 1500);
    waiter = () => msgs.length >= n && (clearTimeout(t), r());
    waiter();
  });

  await until(1);
  assert.strictEqual(msgs[0].delayMs, 5000);
  assert.deepStrictEqual(msgs[0].sessions.map((s) => s.title), ['one']);
  assert.ok(Math.abs(msgs[0].now - Date.now()) < 1000);

  const t0 = Date.now();
  writeSession(dir, '2000', { title: 'two' });
  await until(2);
  assert.deepStrictEqual(msgs[1].sessions.map((s) => s.title), ['one', 'two']);
  assert.ok(Date.now() - t0 < 600);

  req.destroy();
});
