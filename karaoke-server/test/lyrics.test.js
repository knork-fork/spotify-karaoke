const test = require('node:test');
const assert = require('node:assert');
const { activeAt, windowAround } = require('../public/lyrics.js');

const events = [{ i: 0, from: 1000, to: 2000 }, { i: 1, from: 2500, to: null }];

test('activeAt: before, during, gap, open-ended', () => {
  assert.deepStrictEqual(activeAt(events, 500), { index: -1, lit: false });
  assert.deepStrictEqual(activeAt(events, 1500), { index: 0, lit: true });
  assert.deepStrictEqual(activeAt(events, 2200), { index: 0, lit: false });
  assert.deepStrictEqual(activeAt(events, 99999), { index: 1, lit: true });
});

test('windowAround clamps at edges and gives offsets', () => {
  const lines = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepStrictEqual(windowAround(lines, 2, 1, 1).map((l) => [l.text, l.offset]), [['b', -1], ['c', 0], ['d', 1]]);
  assert.deepStrictEqual(windowAround(lines, -1, 3, 1).map((l) => l.text), ['a', 'b']);
});
