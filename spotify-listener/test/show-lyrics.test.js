const test = require('node:test');
const assert = require('node:assert');
const { showLyrics } = require('../src/show-lyrics');

const fake = (results) => ({ isDestroyed: () => false, executeJavaScript: async () => results.shift() });

test('clicks as soon as the button appears', async () => {
  assert.strictEqual(await showLyrics(fake([false, false, true]), { timeoutMs: 1000, intervalMs: 5 }), true);
});
test('gives up when the button never appears', async () => {
  assert.strictEqual(await showLyrics(fake([]), { timeoutMs: 50, intervalMs: 5 }), false);
});

test('stops polling when cancelled', async () => {
  let calls = 0;
  const wc = { isDestroyed: () => false, executeJavaScript: async () => { calls++; return false; } };
  let c = false;
  setTimeout(() => { c = true; }, 30);
  assert.strictEqual(await showLyrics(wc, { timeoutMs: 5000, intervalMs: 5, cancelled: () => c }), false);
  assert.ok(calls < 100);
});
