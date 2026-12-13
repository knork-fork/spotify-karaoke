// Captures the app's audio via PulseAudio/PipeWire-pulse.
// Chromium can't capture Widevine-protected output, so we route Electron's output to a private null sink
// (via PULSE_SINK, set before launch) and record its monitor with ffmpeg. A loopback keeps it audible.
const { spawn, execFileSync } = require('child_process');
const SINK = 'karaoke_capture';
const BYTES_PER_MS = 44100 * 4 / 1000; // s16le stereo
const SOUND_LEVEL = 200; // of 32768; above digital silence/dither

function pactl(...args) {
  return execFileSync('pactl', args, { encoding: 'utf8' }).trim();
}

// Call before app ready. Returns true if capture is available.
function setup() {
  if (process.platform !== 'linux') return false;
  try {
    const sinks = pactl('list', 'short', 'sinks');
    if (!sinks.includes(SINK)) pactl('load-module', 'module-null-sink', `sink_name=${SINK}`, `sink_properties=device.description=KaraokeCapture`);
    setMuted(false); // also repairs a sink left muted by a crashed run
    process.env.PULSE_SINK = SINK; // inherited by Chromium's audio service
    return true;
  } catch (e) {
    console.warn('[audio] pulse setup failed, audio capture disabled:', e.message);
    return false;
  }
}

// The app plays into the private sink; the loopback is the only thing that makes it audible on the system.
// Muting removes the loopback, so the recorder (which reads the private sink's monitor) is unaffected.
const loopbackIds = () => pactl('list', 'short', 'modules').split('\n')
  .filter((l) => l.includes('module-loopback') && l.includes(`${SINK}.monitor`)).map((l) => l.split('\t')[0]);

let muted = false; // cached: status() is polled 4x/s and must not spawn pactl
const isMuted = () => muted;

function setMuted(m) {
  const ids = loopbackIds();
  if (m) for (const id of ids) pactl('unload-module', id);
  else if (!ids.length) pactl('load-module', 'module-loopback', `source=${SINK}.monitor`, `sink=${pactl('get-default-sink')}`, 'latency_msec=40');
  muted = m;
}

function teardown() {
  // Look modules up by argument rather than remembering ids, so a sink left by a crashed run is cleaned too.
  try {
    const ids = pactl('list', 'short', 'modules').split('\n').filter((l) => l.includes(SINK)).map((l) => l.split('\t')[0]);
    for (const id of ids.reverse()) pactl('unload-module', id);
  } catch {}
}

let current = null;
// Starts recording to `file`; returns { startedAt }. Stops any previous recording first.
// parec -> ffmpeg (ffmpeg's own pulse input delivered no samples from a null-sink monitor in testing).
async function start(file) {
  await stop();
  const rec = spawn('parec', ['-d', `${SINK}.monitor`, '--format=s16le', '--rate=44100', '--channels=2', '--latency-msec=50'],
    { stdio: ['ignore', 'pipe', 'inherit'] });
  const enc = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', '-',
    '-c:a', 'libopus', '-b:a', '128k', '-application', 'lowdelay', '-page_duration', '20000', '-flush_packets', '1', file], { stdio: ['pipe', 'ignore', 'inherit'] });
  const state = { rec, lastSoundAt: 0, bytes: 0 };
  // Chromium keeps feeding silence while paused, so "samples arriving" says nothing: look at the level.
  rec.stdout.on('data', (buf) => {
    state.bytes += buf.length;
    for (let i = 0; i + 1 < buf.length; i += 2) {
      if (Math.abs(buf.readInt16LE(i)) > SOUND_LEVEL) { state.lastSoundAt = Date.now(); return; }
    }
  });
  rec.stdout.pipe(enc.stdin);
  enc.stdin.on('error', () => {});
  const done = new Promise((r) => enc.on('close', r));
  current = Object.assign(state, { done });
  return { startedAt: Date.now() };
}

// Recorded audio so far in ms (null when not recording). This is the session timeline: lyrics timestamps use it.
const audioMs = () => (current ? current.bytes / BYTES_PER_MS : null);

// Returns the final length in ms of what was recorded (null if nothing was recording).
async function stop() {
  if (!current) return null;
  const { rec, done } = current;
  const st = current;
  current = null;
  rec.kill('SIGTERM'); // ends stdin of ffmpeg, which then finalises the file
  await done;
  return st.bytes / BYTES_PER_MS;
}

// 'off' = no recorder, 'silent' = recorder running but no audible sound lately (paused), 'recording' = sound being captured.
function status() {
  if (!current) return 'off';
  return Date.now() - current.lastSoundAt < 1500 ? 'recording' : 'silent';
}

module.exports = { setup, teardown, start, stop, status, audioMs, isMuted, setMuted };
