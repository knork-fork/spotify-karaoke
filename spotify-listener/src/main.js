const { app, BaseWindow, WebContentsView, session } = require('electron');
const path = require('path');

// Config lives in the repo-root .env. Loaded first: other modules read process.env when required. Real env vars win.
try { process.loadEnvFile(path.resolve(__dirname, '..', '..', '.env')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const SCRAPE_INTERVAL_MS = Number(process.env.LYRICS_SCRAPE_INTERVAL_MS) > 0 ? Number(process.env.LYRICS_SCRAPE_INTERVAL_MS) : 150;

const out = require('./output');
const audio = require('./audio');
const { isTrackUrl } = require('./track');
const { showLyrics } = require('./show-lyrics');
const { startLiveLyrics } = require('./live-lyrics');
const { createSession } = require('./session');

const audioOk = audio.setup(); // must run before Chromium starts its audio service
const { ipcMain } = require('electron');

const DESKTOP_UA = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

const STATUS_H = 28;
const HOME_URL = 'https://open.spotify.com';

let track = null;     // { key, label }
let lyricsFound = false; // lyrics container currently readable in the page (set by live-lyrics.js)
let now = null;       // latest now-playing snapshot from the page

// lyrics: none = no song, pending = lyrics not found on screen (not recording), paused = found but not playing, synced = being recorded.
function status() {
  return {
    title: track ? track.label : null,
    audio: audioOk ? audio.status() : 'unavailable',
    muted: audioOk && audio.isMuted(),
    lyrics: !track ? 'none' : !lyricsFound ? 'pending' : !now.playing ? 'paused' : 'synced',
  };
}

// One recording session per uninterrupted stretch of playback: a new one starts on song change and on unpause, the
// old one is closed on song change and on pause. The browser restarts its countdown for each.
let recording = null;
let queue = Promise.resolve();
async function applyRecording() {
  for (;;) { // state can change while we await, so re-evaluate until it matches
    const want = audioOk && track && now && now.playing ? track : null;
    if ((want ? want.key : null) === (recording ? recording.key : null)) return;
    if (recording) {
      const s = recording;
      recording = null;
      s.close(await audio.stop());
      console.log('[session] end', s.meta.title);
      continue;
    }
    out.pruneSessions(4);
    const startedAt = Date.now();
    const s = createSession(out.sessionDir(startedAt), { id: startedAt, title: want.label, startedAt });
    s.key = want.key;
    await audio.start(s.audioFile);
    recording = s;
    console.log('[session] start', want.label);
  }
}
const reconcile = () => { queue = queue.then(applyRecording).catch((e) => console.warn('[session]', e.message)); };

ipcMain.on('toggle-mute', () => { if (audioOk) audio.setMuted(!audio.isMuted()); });

// Song position (Spotify's own timer, 1 s resolution) vs audio time gives the offset of this session inside the song.
// The first sample is rough (+-1 s); the moment the displayed second ticks over is accurate to a poll, so refine once then.
function trackSong(s) {
  const a = audio.audioMs();
  if (!recording || a == null || s.positionMs == null || !track || recording.key !== track.key || !s.playing) return;
  if (recording.lastPos === s.positionMs) return;
  const first = recording.lastPos === undefined;
  recording.lastPos = s.positionMs;
  if (first || !recording.refined) {
    recording.setSong(Math.round(s.positionMs - a), s.durationMs);
    if (!first) recording.refined = true;
  }
}

ipcMain.on('now-playing', (_e, s) => {
  now = s;
  const key = s.title ? `${s.artist}|${s.title}` : null;
  if (key && key !== (track && track.key)) { // empty reads between songs keep the previous song
    track = { key, label: `${s.artist} – ${s.title}` };
    console.log('[song]', track.label);
  }
  reconcile();
  trackSong(s);
});

app.whenReady().then(async () => {
  // castlabs Electron: Widevine must be ready or Spotify refuses to play.
  const { components } = require('electron');
  if (components) await components.whenReady();
  const ses = session.fromPartition('persist:spotify'); // keeps the Spotify login between runs
  // Electron's default UA contains "Electron/...", which makes Spotify serve a reduced layout; present as plain desktop Chrome.
  ses.setUserAgent(DESKTOP_UA);
  const win = new BaseWindow({ width: 1280, height: 800 });
  const page = new WebContentsView({
    webPreferences: { session: ses, preload: path.join(__dirname, 'preload.js'), sandbox: false },
  });
  const bar = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'status-preload.js') } });
  win.contentView.addChildView(page);
  win.contentView.addChildView(bar);
  const layout = () => {
    const [width, height] = win.getContentSize();
    page.setBounds({ x: 0, y: 0, width, height: height - STATUS_H });
    bar.setBounds({ x: 0, y: height - STATUS_H, width, height: STATUS_H });
  };
  // Electron fires no event when the menu bar changes the content size after creation, so the initial layout is stale
  // until the first resize. Re-run it on size events and on the status tick below (cheap, converges on its own).
  for (const ev of ['resize', 'show', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, layout);
  layout();
  bar.webContents.on('preload-error', (_e, f, err) => console.log('[status-bar] preload error', f, err));
  bar.webContents.loadFile(path.join(__dirname, 'status.html'));
  page.webContents.loadURL(HOME_URL);

  // lyrics.txt follows whatever lyric rows are on screen (any page). On song pages we also open the lyrics view.
  let lastText = null;
  const onLyrics = (text, at) => {
    if (text !== lastText) { lastText = text; out.writeLyricsText(text); }
    if (recording && at != null) recording.setLyrics(text, at);
  };
  startLiveLyrics(page.webContents, onLyrics, { intervalMs: SCRAPE_INTERVAL_MS, clock: audio.audioMs, onFound: (f) => { lyricsFound = f; console.log('[live] lyrics', f ? 'found, writing lyrics.txt' : 'not on screen'); } });

  let navId = 0, handledPage = null;
  const onNavigate = async (url) => {
    // Opening a song changes the query string several times (?autoplay_ok, ?viewMode) on the same page: that is one navigation.
    const pageKey = url.split(/[?#]/)[0];
    if (pageKey === handledPage) return;
    handledPage = pageKey;
    const id = ++navId;
    console.log('[nav]', url, isTrackUrl(url) ? '(song page)' : '');
    if (!isTrackUrl(url)) return;
    // No warning when the button is missing: songs without lyrics legitimately have none.
    const opened = await showLyrics(page.webContents, { cancelled: () => id !== navId });
    if (!opened && id === navId) console.log('[nav] no Lyrics button on this page');
  };
  page.webContents.on('did-navigate', (_e, url) => onNavigate(url));
  page.webContents.on('did-navigate-in-page', (_e, url, isMainFrame) => isMainFrame && onNavigate(url));
  win.on('closed', () => app.quit());
  setInterval(() => {
    layout();
    const st = status();
    if (!bar.webContents.isDestroyed()) bar.webContents.send('status', st);
  }, 250);
});

let quitting = false;
app.on('before-quit', async (e) => {
  if (quitting) return;
  e.preventDefault(); quitting = true;
  await queue.catch(() => {});
  const ms = await audio.stop();
  if (recording) recording.close(ms);
  audio.teardown();
  app.exit(0);
});
