// Runs in the Spotify page: polls the now-playing state and forwards it to main over IPC.
const { ipcRenderer } = require('electron');

const q = (s) => document.querySelector(s);

// "1:23" / "1:02:03" -> ms (null if absent)
function clock(sel) {
  const el = q(sel);
  const parts = el ? el.textContent.trim().split(':').map(Number) : [];
  if (!parts.length || parts.some(Number.isNaN)) return null;
  return parts.reduce((t, n) => t * 60 + n, 0) * 1000;
}

function snapshot() {
  const md = navigator.mediaSession && navigator.mediaSession.metadata; // Spotify keeps this up to date
  const playBtn = q('[data-testid="control-button-playpause"]');
  return {
    title: md ? md.title : null,
    artist: md ? md.artist : null,
    positionMs: clock('[data-testid="playback-position"]'),
    durationMs: clock('[data-testid="playback-duration"]'),
    playing: playBtn ? /pause/i.test(playBtn.getAttribute('aria-label') || '') : false,
  };
}

setInterval(() => {
  const s = snapshot();
  ipcRenderer.send('now-playing', s);
}, 250);
