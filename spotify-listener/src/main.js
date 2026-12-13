const { app, BaseWindow, WebContentsView, session } = require('electron');
const path = require('path');

// Config lives in the repo-root .env. Loaded first: other modules read process.env when required. Real env vars win.
try { process.loadEnvFile(path.resolve(__dirname, '..', '..', '.env')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const SCRAPE_INTERVAL_MS = Number(process.env.LYRICS_SCRAPE_INTERVAL_MS) > 0 ? Number(process.env.LYRICS_SCRAPE_INTERVAL_MS) : 500;

const out = require('./output');
const audio = require('./audio');
const { isTrackUrl } = require('./track');
const { showLyrics } = require('./show-lyrics');
const { startLiveLyrics } = require('./live-lyrics');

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

async function onTrackChange(s, key) {
  // Set state synchronously: now-playing events keep arriving while we await below.
  track = key ? { key, label: `${s.artist} – ${s.title}` } : null;
  if (track) console.log('[song]', track.label);
  await audio.stop();
  if (track && track.key === key && audioOk) {
    await audio.start(out.audioPath());
  }
}

ipcMain.on('toggle-mute', () => { if (audioOk) audio.setMuted(!audio.isMuted()); });

ipcMain.on('now-playing', async (_e, s) => {
  const key = s.title ? `${s.artist}|${s.title}` : null;
  now = s;
  if (key !== (track && track.key)) {
    if (!key) return; // transient empty read between songs: keep the previous one
    await onTrackChange(s, key);
  }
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
  startLiveLyrics(page.webContents, out.writeLyricsText, { intervalMs: SCRAPE_INTERVAL_MS, onFound: (f) => { lyricsFound = f; console.log('[live] lyrics', f ? 'found, writing lyrics.txt' : 'not on screen'); } });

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
  await audio.stop();
  audio.teardown();
  app.exit(0);
});
