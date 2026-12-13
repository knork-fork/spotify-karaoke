'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pageAt, rewritePage } = require('./ogg');

const PORT = Number(process.env.PORT) || 3000;
// How far behind the app every browser plays. Global (not per client): late joiners land on the same moment.
const DELAY_MS = Number(process.env.KARAOKE_DELAY_MS) || 5000;
const LEAD_MS = Number(process.env.KARAOKE_LYRICS_LEAD_MS) || 0; // lyrics shown this much earlier than audio time
const RESOURCES = path.resolve(process.env.KARAOKE_OUTPUT_DIR || path.join(__dirname, '..', '..', 'resources'));
const SESSIONS = path.join(RESOURCES, 'sessions');
const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const KEEP = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const clients = new Set();
let sessions = []; // newest KEEP lyrics.json contents, ascending by id (= start time)
let signature = '[]';

const message = (withSessions) => `data: ${JSON.stringify({ now: Date.now(), delayMs: DELAY_MS, lyricsLeadMs: LEAD_MS, ...(withSessions && { sessions }) })}\n\n`;

// The listener writes lyrics.json atomically (rename), so polling it never sees a partial file. Polling is enough
// because browsers play DELAY_MS behind anyway.
function poll() {
  let ids = [];
  try { ids = fs.readdirSync(SESSIONS).filter((n) => /^\d+$/.test(n)).sort((a, b) => a - b).slice(-KEEP); } catch {}
  const next = [];
  for (const id of ids) {
    try { next.push(JSON.parse(fs.readFileSync(path.join(SESSIONS, id, 'lyrics.json'), 'utf8'))); } catch {}
  }
  const sig = JSON.stringify(next);
  if (sig === signature) return;
  signature = sig;
  sessions = next;
  const msg = message(true);
  for (const res of clients) res.write(msg);
}

function watch() {
  poll();
  setInterval(poll, 200).unref();
  // Time-only message so clients keep refining their clock offset.
  setInterval(() => { const m = message(false); for (const res of clients) res.write(m); }, 3000).unref();
}

function events(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.socket.setNoDelay(true);
  res.write('retry: 1000\n');
  res.write(message(true));
  clients.add(res);
  req.on('close', () => clients.delete(res));
}

const isEnded = (id) => { const s = sessions.find((x) => x.id === id); return !s || s.endedAt != null; };

// GET /audio/<id>?from=<ms>: the session's audio starting at `from` ms of audio time, as a stream whose t=0 is `from`.
// Follows the file while the session is live, and ends when the session is closed and everything was sent.
async function audio(req, res, id, fromMs) {
  let closed = false;
  req.on('close', () => { closed = true; });
  const file = path.join(SESSIONS, id, 'audio.ogg');
  let fh = null;
  for (let i = 0; i < 30 && !closed && !fh; i++) {
    try { fh = await fs.promises.open(file, 'r'); } catch { await sleep(100); }
  }
  if (!fh) { res.writeHead(404).end(); return; }
  try {
    const from = BigInt(Math.max(0, Math.round(fromMs))) * 48n; // Opus granules are 48 kHz samples
    const head = [];
    let pre = 312n, prev = 0n, started = false, base = 0n, outSeq = 0, audioSeen = false;
    let pos = 0, pending = Buffer.alloc(0);
    const chunk = Buffer.alloc(262144);
    const send = (page) => res.write(page);
    while (!closed) {
      const ended = isEnded(id); // read before the file: if it was closed, the file is complete
      const { bytesRead } = await fh.read(chunk, 0, chunk.length, pos);
      pos += bytesRead;
      if (bytesRead) pending = Buffer.concat([pending, chunk.subarray(0, bytesRead)]);
      let off = 0;
      for (;;) {
        const p = pageAt(pending, off);
        if (!p) break;
        if (p.bad) { const i = pending.indexOf('OggS', off + 1); off = i < 0 ? pending.length : i; continue; }
        const page = pending.subarray(off, off + p.len);
        off += p.len;
        if (!audioSeen && p.granule === 0n) { // header pages (OpusHead, OpusTags)
          if (page.toString('latin1', p.bodyAt, p.bodyAt + 8) === 'OpusHead') pre = BigInt(page.readUInt16LE(p.bodyAt + 10));
          head.push(page);
          continue;
        }
        audioSeen = true;
        if (!started) {
          if (p.granule === -1n || p.granule - pre < from) { if (p.granule !== -1n) prev = p.granule; continue; }
          started = true;
          base = prev; // the page before this one ends where this one starts; 0 = stream start, no rewriting needed
          outSeq = head.length;
          res.writeHead(200, { 'Content-Type': 'audio/ogg', 'Cache-Control': 'no-store' });
          res.socket.setNoDelay(true);
          for (const h of head) send(h);
        }
        if (p.granule !== -1n) prev = p.granule;
        send(base === 0n ? page : rewritePage(page, p.granule === -1n ? -1n : p.granule - base + pre, outSeq++));
      }
      pending = pending.subarray(off);
      if (!bytesRead) {
        if (ended) break;
        await sleep(50);
      }
    }
  } catch {
    if (!res.headersSent) res.writeHead(500);
  } finally {
    res.end();
    fh.close().catch(() => {});
  }
}

function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (err, buf) => {
    if (err) return res.writeHead(404).end('not found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/events') return events(req, res);
  const m = /^\/audio\/(\d+)$/.exec(url.pathname);
  if (m) return audio(req, res, m[1], Number(url.searchParams.get('from')) || 0);
  serveStatic(req, res);
});

if (require.main === module) {
  watch();
  server.listen(PORT, '0.0.0.0', () => console.log(`karaoke-server on :${PORT}, delay ${DELAY_MS} ms, watching ${RESOURCES}`));
}

module.exports = { server, watch };
