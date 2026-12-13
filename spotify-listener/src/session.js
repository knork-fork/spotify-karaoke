// Records one session's lyrics timeline to <dir>/lyrics.json. All times are ms of *audio* (bytes recorded so far), not wall
// clock, so they line up with audio.ogg whatever the recorder did in between. The server and phones read this file.
const fs = require('fs');
const path = require('path');

// lyrics.txt text -> { lines: [text], active: index of the **bold** line or -1 }. Blank rows are dropped, so indices
// refer to `lines` (what the phones display), not to the scraped rows.
function parseLyrics(text) {
  const lines = [];
  let active = -1;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const t = raw.trim();
    if (!t) continue;
    const m = /^\*\*(.*)\*\*$/.exec(t);
    if (m && active < 0) active = lines.length;
    lines.push(m ? m[1].trim() : t);
  }
  return { lines, active };
}

function createSession(dir, { id, title, startedAt }) {
  fs.mkdirSync(dir, { recursive: true });
  const meta = { id: String(id), title, startedAt, endedAt: null, durationMs: null, lines: [], events: [] };
  let open = null; // events[] entry of the line currently highlighted
  const file = path.join(dir, 'lyrics.json');
  const save = () => { fs.writeFileSync(file + '.tmp', JSON.stringify(meta)); fs.renameSync(file + '.tmp', file); };
  const closeOpen = (ms) => { if (open) { open.to = ms; open = null; } };
  save();

  return {
    meta,
    audioFile: path.join(dir, 'audio.ogg'),
    // Idempotent: call with every scrape. `ms` = audio time of the scrape.
    setLyrics(text, ms) {
      ms = Math.round(ms);
      const { lines, active } = parseLyrics(text);
      let changed = false;
      if (lines.length && JSON.stringify(lines) !== JSON.stringify(meta.lines)) {
        meta.lines = lines; meta.events = []; open = null; changed = true; // different lyrics: earlier indices are void
      }
      if ((active >= 0 ? active : null) !== (open ? open.i : null)) {
        closeOpen(ms);
        if (active >= 0) { open = { i: active, from: ms, to: null }; meta.events.push(open); }
        changed = true;
      }
      if (changed) save();
    },
    // Where in the song this session's audio time 0 is, and the song length (for the phones' progress bar).
    setSong(offsetMs, durationMs) {
      if (meta.songOffsetMs === offsetMs && meta.songDurationMs === durationMs) return;
      meta.songOffsetMs = offsetMs;
      meta.songDurationMs = durationMs;
      save();
    },
    close(ms) {
      closeOpen(Math.round(ms));
      meta.endedAt = Date.now();
      meta.durationMs = Math.round(ms);
      save();
    },
  };
}

module.exports = { parseLyrics, createSession };
