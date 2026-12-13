// resources/ layout: lyrics.txt (live text, debugging aid) and sessions/<id>/{audio.ogg,lyrics.json}.
// A session is one uninterrupted stretch of playback (song start or unpause until pause or song change).
const fs = require('fs');
const path = require('path');

const ROOT = process.env.KARAOKE_OUTPUT_DIR || path.resolve(__dirname, '..', '..', 'resources');
const SESSIONS = path.join(ROOT, 'sessions');
fs.mkdirSync(ROOT, { recursive: true });
for (const old of ['lyrics.json', 'current.json', 'audio.ogg']) fs.rmSync(path.join(ROOT, old), { force: true }); // leftovers of removed outputs
fs.rmSync(SESSIONS, { recursive: true, force: true }); // sessions of a previous run are meaningless
fs.mkdirSync(SESSIONS, { recursive: true });

const writeLyricsText = (text) => { const f = path.join(ROOT, 'lyrics.txt'); fs.writeFileSync(f + '.tmp', text); fs.renameSync(f + '.tmp', f); };
const sessionDir = (id) => path.join(SESSIONS, String(id));

// Keep the newest `keep` sessions; the server only serves the last few.
function pruneSessions(keep) {
  const ids = fs.readdirSync(SESSIONS).filter((n) => /^\d+$/.test(n)).sort((a, b) => a - b);
  for (const id of ids.slice(0, Math.max(0, ids.length - keep))) fs.rmSync(path.join(SESSIONS, id), { recursive: true, force: true });
}

module.exports = { ROOT, writeLyricsText, sessionDir, pruneSessions };
