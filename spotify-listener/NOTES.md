# Spotify listener / Electron app (internal guidance)

This file provides guidance to Claude Code (claude.ai/code) when working on anything related to the **Electron app in `spotify-listener/`**. It is referenced from the root `CLAUDE.md`; all context for this part lives here so it doesn't clutter unrelated sessions.

## What this is

A browser-like Electron app. It opens spotify.com with normal user login and has a built-in listener that captures the active track's lyrics (scraped from the page, with the currently highlighted line marked) and the audio, and is meant to stream both to the server in `karaoke-server/`.

Status: **collector implemented, not yet streaming to the server.** Don't invent transport/endpoints to `karaoke-server/` without asking the user.

Decided: normal Spotify login in the app. Lyrics are plain text with the live-highlighted line, not timestamped; songs without lyrics simply produce none.
Undecided: transport to the server.

## Commands

Config: repo-root `.env`, loaded by `main.js` via `process.loadEnvFile` (Electron's Node; existing env vars take precedence).

Run in `spotify-listener/` (Node 18 host): `npm install`, `npm start`. Tests (pure modules only) run in Docker: `docker compose --profile tools run --rm listener-tests` from the repo root. `npm run start:safe` adds `--in-process-gpu`, needed where the GPU process crashes (it did in the Claude Code sandbox).

## Definition of done

A task here is done only when:

1. Tests/linters pass, with new or changed behavior covered by tests.
2. The feature works in the running app (check it, don't just assume).
3. This file is updated for anything a future session needs to know (see "Keeping this file current"). Do not touch `README.md`.
4. No secrets committed, and never create, read or reference `.env.local`. If a secret is needed, ask the user where it should live.

## Architecture

Output goes to `../resources/` (override: `KARAOKE_OUTPUT_DIR`), wiped at startup: `lyrics.txt` (live scrape, one lyric per line, highlighted line in `**bold**`, a debugging aid) and `sessions/<startedAtMs>/{audio.ogg,lyrics.json}`. A **session** = one uninterrupted stretch of playback: `applyRecording` in `main.js` closes it on pause or song change and opens a new one on play/unpause (song change = media-session artist+title). Only the newest 4 are kept, since the server serves the last 3 (the old one must stay until a delayed browser finishes it).
- `lyrics.json` (`src/session.js`): `{id,title,startedAt,endedAt,durationMs,lines[],events:[{i,from,to}]}`. `from`/`to` are ms of **audio recorded** (`audio.audioMs()` = parec bytes), never wall clock, so they match `audio.ogg` whatever the recorder did; each is the midpoint of the scrape that saw the change (`clock` in `live-lyrics.js`). `i` indexes `lines` (blank rows dropped). New lyrics text replaces `lines` and resets `events`. `songOffsetMs`/`songDurationMs` (progress bar) come from Spotify's own `[data-testid="playback-position"|"playback-duration"]` timers read in `preload.js` (unverified testids; bar just hides if they vanish): offset = song position - audio ms, refined once when the displayed second ticks (`trackSong` in `main.js`). Written atomically; `endedAt` is set only after ffmpeg finalised the audio (the server relies on that to end streams).

- `src/main.js`: window + song-change orchestration. `src/preload.js` only polls `navigator.mediaSession` for title/artist plus the play/pause button's `data-testid` (will break if Spotify renames it).
- Electron is the **castlabs Widevine fork** (`github:castlabs/electron-releases#v39.8.10+wvcus`), required for Spotify web playback. Pinned to 39 because the Electron 40+ installer needs a newer Node than the host's 18.
- Lyrics come from scraping the rendered DOM, never from Spotify's network calls, and need no startup song or recorded markup. `live-lyrics.js` polls every `LYRICS_SCRAPE_INTERVAL_MS` (root `.env`, default 150; its resolution is the timestamp precision) on *any* page and reports every poll (main dedupes `lyrics.txt`; a new session needs the state even when unchanged). `READ` finds the lyric rows *by appearance*: the biggest group of >= 5 sibling elements with text at >= 24px. Spotify's markup differs per view (song page vs fullscreen lyrics) and even between runs, so never select by tag/class/test id (a generic selector once matched a language-picker list). Opening a `/track/*` page also clicks `button[aria-label="Lyrics"]` (`show-lyrics.js`); no warning if it's missing, since songs without lyrics have none. Navigations differing only in query string count as one (`onNavigate`).
- Highlighted row = the row whose text colour/opacity is unique (`pickHighlight` in `lyrics-text.js`).
- Window is a `BaseWindow` with two `WebContentsView`s: Spotify page plus a 28px status bar (audio/lyrics recording state only; the app records, it never displays lyrics) (`src/status.html`, fed by `status()` in `main.js` every 250 ms). A separate view, not injected into the page, so Spotify's DOM can't break or cover it.
- Audio (`src/audio.js`, Linux/Pulse only): Chromium can't capture Widevine output, so a null sink `karaoke_capture` is created and `PULSE_SINK` routes the app to it; a loopback keeps it audible; `parec | ffmpeg` records its monitor. ffmpeg flushes every page (`-page_duration 20000 -flush_packets 1` (no `-application lowdelay`: it costs quality and the delay hides latency anyway)) because the server tails the file live. Idle null sinks emit no samples, so pauses are not in the file. The status bar's Mute button unloads the loopback (`setMuted` in `audio.js`), so the system hears nothing while the recorder, which reads the private sink's monitor, keeps going. Stale sinks from crashed runs are removed by name in `teardown()`.

## Keeping this file current

**This file is a jumpstart for future sessions, not documentation or version control.** Update it in the same change whenever you add or change a feature here.

- Add or adjust "Architecture" entries (key files/classes, env vars, non-obvious *why*); record new commands and services/ports.
- Remove or correct anything no longer true.
- Keep it concise; no history or changelogs. **Default to adding nothing**: only add what a fresh session would get wrong or waste time rediscovering.
- **Never edit `README.md`.**
