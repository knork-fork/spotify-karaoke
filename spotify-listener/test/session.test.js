const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseLyrics, createSession } = require('../src/session');

test('parseLyrics drops blank rows and indexes the bold line among the kept ones', () => {
  assert.deepStrictEqual(parseLyrics('\n\nA\n**B**\n\nC\n'), { lines: ['A', 'B', 'C'], active: 1 });
  assert.deepStrictEqual(parseLyrics('A\nB\n'), { lines: ['A', 'B'], active: -1 });
  assert.deepStrictEqual(parseLyrics(''), { lines: [], active: -1 });
});

test('session records from/to of each highlighted line in audio ms', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sess-'));
  const s = createSession(dir, { id: 1, title: 't', startedAt: 123 });
  const read = () => JSON.parse(fs.readFileSync(path.join(dir, 'lyrics.json'), 'utf8'));
  s.setLyrics('A\nB\nC\n', 100);                 // lyrics known, nothing highlighted
  s.setLyrics('**A**\nB\nC\n', 1000.4);
  s.setLyrics('**A**\nB\nC\n', 1500);            // unchanged: no new event
  s.setLyrics('A\n**B**\nC\n', 2000);
  s.setLyrics('A\nB\nC\n', 2600);                // highlight gone (gap)
  s.setLyrics('A\nB\n**C**\n', 3000);
  s.close(4000);
  const m = read();
  assert.deepStrictEqual(m.lines, ['A', 'B', 'C']);
  assert.deepStrictEqual(m.events, [{ i: 0, from: 1000, to: 2000 }, { i: 1, from: 2000, to: 2600 }, { i: 2, from: 3000, to: 4000 }]);
  assert.strictEqual(m.durationMs, 4000);
  assert.ok(m.endedAt > 0);
});

test('different lyrics reset the events', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sess-'));
  const s = createSession(dir, { id: 1, title: 't', startedAt: 1 });
  s.setLyrics('**A**\nB\n', 10);
  s.setLyrics('**X**\nY\n', 20);
  assert.deepStrictEqual(s.meta.events, [{ i: 0, from: 20, to: null }]);
});

test('setSong stores the song offset and length', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sess-'));
  const s = createSession(dir, { id: 1, title: 't', startedAt: 1 });
  s.setSong(12000, 210000);
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'lyrics.json'), 'utf8'));
  assert.deepStrictEqual([m.songOffsetMs, m.songDurationMs], [12000, 210000]);
});
