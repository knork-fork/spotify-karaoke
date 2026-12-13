const test = require('node:test');
const assert = require('node:assert');
const { selectorFor, pickHighlight, toText } = require('../src/lyrics-text');

const row = (text, key, lum) => ({ text, key, lum });

test('selector from tag, test id and classes', () => {
  assert.strictEqual(selectorFor({ tag: 'div', testid: 'lyrics', class: 'a b' }), 'div[data-testid="lyrics"]');
  assert.strictEqual(selectorFor({ tag: 'div', class: 'a  b:c' }), 'div.a.b\\:c');
  assert.strictEqual(selectorFor({ tag: 'section' }), 'section');
});
test('highlight is the row with a unique style', () => {
  const rows = [row('a', 'dim', 1), row('b', 'dim', 1), row('C', 'white', 9), row('d', 'pink', 5), row('e', 'pink', 5)];
  assert.strictEqual(pickHighlight(rows), 2);
});
test('brightest wins when several styles are unique', () => {
  assert.strictEqual(pickHighlight([row('a', '1', 3), row('b', '2', 9), row('c', '3', 5)]), 1);
});
test('no highlight when every row looks the same, or rows are empty', () => {
  assert.strictEqual(pickHighlight([row('a', 'x', 1), row('b', 'x', 1), row('c', 'x', 1)]), -1);
  assert.strictEqual(pickHighlight([row('', 'x', 1), row('b', 'y', 1)]), -1);
});
test('text has one line per row with the highlight in bold', () => {
  const rows = [row('one', 'a', 1), row('', 'a', 1), row('three', 'b', 2)];
  assert.strictEqual(toText(rows, 2), 'one\n\n**three**\n');
  assert.strictEqual(toText(rows, -1), 'one\n\nthree\n');
});
