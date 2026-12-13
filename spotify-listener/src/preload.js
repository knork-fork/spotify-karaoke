// Runs in the Spotify page: polls the now-playing state and forwards it to main over IPC.
const { ipcRenderer } = require('electron');

const q = (s) => document.querySelector(s);

function snapshot() {
  const md = navigator.mediaSession && navigator.mediaSession.metadata; // Spotify keeps this up to date
  const playBtn = q('[data-testid="control-button-playpause"]');
  return {
    title: md ? md.title : null,
    artist: md ? md.artist : null,
    playing: playBtn ? /pause/i.test(playBtn.getAttribute('aria-label') || '') : false,
  };
}

setInterval(() => {
  const s = snapshot();
  ipcRenderer.send('now-playing', s);
}, 500);
