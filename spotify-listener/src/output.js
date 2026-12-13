// The listener keeps only the *current* song in resources/: lyrics.txt, audio.ogg.
const fs = require('fs');
const path = require('path');

const ROOT = process.env.KARAOKE_OUTPUT_DIR || path.resolve(__dirname, '..', '..', 'resources');
fs.mkdirSync(ROOT, { recursive: true });
for (const old of ['lyrics.json', 'current.json']) fs.rmSync(path.join(ROOT, old), { force: true }); // leftovers of removed outputs

const writeLyricsText = (text) => { const f = path.join(ROOT, 'lyrics.txt'); fs.writeFileSync(f + '.tmp', text); fs.renameSync(f + '.tmp', f); };
const audioPath = () => path.join(ROOT, 'audio.ogg');

module.exports = { ROOT, writeLyricsText, audioPath };
