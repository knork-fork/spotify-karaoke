// Pure helpers for turning scraped lyric rows into lyrics.txt.

const esc = (s) => s.replace(/([^\w-])/g, '\\$1');

// CSS selector for an element described by scrape-lyrics.js `path` entries: tag + data-testid, else tag + classes.
function selectorFor(info) {
  let sel = info.tag;
  // data-testid is stable; hashed class names differ between Spotify views, so they are only a fallback.
  if (info.testid) return sel + `[data-testid="${info.testid}"]`;
  if (info.class) sel += info.class.split(/\s+/).filter(Boolean).map((c) => '.' + esc(c)).join('');
  return sel;
}

// Spotify draws the playing line brightest (white) and fades colours in and out on hover and on line changes. Hovered
// rows are underlined (an ancestor carries the underline), the playing line never is, so underlined rows are ignored. Of
// the rest the brightest row wins, which also ignores rows still fading out from a hover (always dimmer than the
// playing line). rows: [{ text, key, lum, underline? }]; key identifies colour/opacity, lum is the apparent brightness.
// Rows tied for brightest (two lines mid-change) keep `prev` if it is one of them. Returns -1 for none.
function pickHighlight(rows, prev = -1) {
  const live = rows.map((r, i) => ({ ...r, i })).filter((r) => r.text && !r.underline);
  if (live.length < 3) return -1;
  const counts = new Map();
  for (const r of live) counts.set(r.key, (counts.get(r.key) || 0) + 1);
  const modal = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const max = Math.max(...live.map((r) => r.lum));
  const top = live.filter((r) => r.lum === max);
  if (top.some((r) => r.key === modal)) return -1;
  if (top.length === 1) return top[0].i;
  return top.some((r) => r.i === prev) ? prev : -1;
}

// One lyric per line, the highlighted one in markdown bold.
function toText(rows, highlighted) {
  return rows.map((r, i) => (i === highlighted && r.text ? `**${r.text}**` : r.text)).join('\n') + '\n';
}

module.exports = { selectorFor, pickHighlight, toText };
