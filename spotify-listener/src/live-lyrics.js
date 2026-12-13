// Polls the rendered lyrics container and reports the lyrics.txt content on every poll (callers dedupe: a new recording
// session needs the current state even if nothing changed). `clock()` (optional) is sampled around each read; the
// midpoint is passed as the second argument = when the highlight was seen.
const { pickHighlight, toText } = require('./lyrics-text');

// Runs in the page. Finds the lyric rows in whatever view is showing them (song page, fullscreen lyrics, ...) by appearance:
// the biggest group of >= 5 sibling elements with text in a large font (lyrics are drawn at ~30px+; menus, language
// pickers and card lists are small). No markup knowledge needed, since Spotify's markup differs per view and even per run.
// Row style = colour + opacity of the element holding the text, opacity multiplied up to the group's parent.
const READ = (minFontPx) => `(() => {
  const textEl = (row) => {
    const w = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) if (n.textContent.trim()) return n.parentElement;
    return row;
  };
  let rows = null;
  for (const el of document.querySelectorAll('*')) {
    if (el.children.length < 5 || (rows && el.children.length <= rows.length)) continue;
    const kids = [...el.children];
    const texty = kids.filter((k) => k.textContent.trim());
    if (texty.length < 5) continue;
    if (parseFloat(getComputedStyle(textEl(texty[0])).fontSize) < ${minFontPx}) continue;
    if (parseFloat(getComputedStyle(textEl(texty[Math.floor(texty.length / 2)])).fontSize) < ${minFontPx}) continue;
    rows = kids;
  }
  if (!rows) return null;
  const top = rows[0].parentElement;
  return rows.map((row) => {
    const el = textEl(row);
    let alpha = 1;
    for (let e = el; e && e !== top.parentElement; e = e.parentElement) { const o = parseFloat(getComputedStyle(e).opacity); alpha *= Number.isNaN(o) ? 1 : o; }
    // Hovered rows are underlined via an ancestor's text-decoration; the playing line is not, even when hovered.
    let underline = false;
    for (let e = el; e && !underline; e = e.parentElement) underline = getComputedStyle(e).textDecorationLine.includes('underline');
    const cs = getComputedStyle(el);
    let anc = 0; for (let e = el.parentElement; e; e = e.parentElement) if (getComputedStyle(e).textDecorationLine !== 'none') anc++;
    const dbg = { w: cs.fontWeight, deco: cs.textDecorationLine, hover: row.matches(':hover'), anc };
    const m = getComputedStyle(el).color.match(/[\\d.]+/g).map(Number);
    const a = (m[3] === undefined ? 1 : m[3]) * alpha;
    return { text: row.innerText.trim(), underline, dbg, key: m.slice(0, 3).join(',') + '|' + a.toFixed(2), lum: (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) * a };
  });
})()`;

const MIN_LYRIC_FONT_PX = 24;

function startLiveLyrics(webContents, onText, { intervalMs = 150, onFound = () => {}, clock = () => null } = {}) {
  let lastRows = 0, lastPick = -1, lastDbg = '', found = null, stopped = false, busy = false;
  const setFound = (f) => { if (f !== found) { found = f; onFound(f); } };
  const timer = setInterval(async () => {
    if (stopped || busy || webContents.isDestroyed()) return;
    busy = true;
    try {
      const t0 = clock();
      const rows = await webContents.executeJavaScript(READ(MIN_LYRIC_FONT_PX)).catch(() => null);
      const t1 = clock();
      setFound(!!rows);
      if (!rows) return;
      if (process.env.KARAOKE_DEBUG_LYRICS) { // style groups of the rows; logged only when they change
        const groups = {};
        rows.forEach((r, i) => (groups[[r.key, r.dbg.w, r.dbg.deco, r.dbg.hover, r.dbg.anc].join('/')] ||= []).push(i));
        const line = JSON.stringify({ picked: pickHighlight(rows), groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length > 6 ? v.length + ' rows' : v])) });
        if (line !== lastDbg) { lastDbg = line; console.log('[lyrics-debug]', Date.now(), line); }
      }
      const picked = pickHighlight(rows, rows.length === lastRows ? lastPick : -1);
      lastRows = rows.length; lastPick = picked;
      onText(toText(rows, picked), t0 == null || t1 == null ? null : (t0 + t1) / 2);
    } finally { busy = false; }
  }, intervalMs);
  return () => { stopped = true; clearInterval(timer); };
}

module.exports = { startLiveLyrics };
