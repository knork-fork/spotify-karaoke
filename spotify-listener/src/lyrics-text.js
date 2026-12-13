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

// rows: [{ text, key, lum }] where key identifies the row's text colour/opacity and lum is how bright it appears.
// Spotify highlights the current line by styling it differently from the rest, so the highlighted row is the one
// whose style is unique; if several are unique (e.g. fading by distance) the brightest wins. -1 = none highlighted.
function pickHighlight(rows) {
  const withText = rows.map((r, i) => ({ ...r, i })).filter((r) => r.text);
  const counts = new Map();
  for (const r of withText) counts.set(r.key, (counts.get(r.key) || 0) + 1);
  const unique = withText.filter((r) => counts.get(r.key) === 1);
  if (withText.length < 3 || !unique.length) return -1;
  return unique.reduce((a, b) => (b.lum > a.lum ? b : a)).i;
}

// One lyric per line, the highlighted one in markdown bold.
function toText(rows, highlighted) {
  return rows.map((r, i) => (i === highlighted && r.text ? `**${r.text}**` : r.text)).join('\n') + '\n';
}

module.exports = { selectorFor, pickHighlight, toText };
