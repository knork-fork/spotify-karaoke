# Karaoke server and phone frontend (internal guidance)

This file provides guidance to Claude Code (claude.ai/code) when working on anything related to the **server and phone frontend in `karaoke-server/`**. It is referenced from the root `CLAUDE.md`; all context for this part lives here so it doesn't clutter unrelated sessions.

## What this is

- **Server**: receives lyrics + audio from the Electron app (`spotify-listener/`) and streams them to browser clients. Local-only, so there is a single room/channel.
- **Phone frontend**: a web page opened on a phone that shows lyrics and can optionally play the audio. The mute/unmute choice is persisted client-side in localStorage.

Status: **implemented: timed lyrics + audio, played `KARAOKE_DELAY_MS` behind the app.** The Electron app does not send anything; the server reads `../resources/sessions/` (see `spotify-listener/NOTES.md`). Don't invent more endpoints/protocol without asking.

Decided: single room, no accounts; localStorage for the mute choice; zero-dependency Node 18.

## Commands

Everything runs in Docker (never run npm/node on the host) (`docker-compose.yml` at the repo root, `node:18-alpine`, no image build, no host npm): `docker compose up -d karaoke-server` (port 3000), `docker compose run --rm --no-deps karaoke-server npm test`.

## Definition of done

A task here is done only when:

1. Tests/linters pass, with new or changed behavior covered by tests.
2. The feature works in the running app (check it, don't just assume).
3. This file is updated for anything a future session needs to know (see "Keeping this file current"). Do not touch `README.md`.
4. No secrets committed, and never create, read or reference `.env.local`. If a secret is needed, ask the user where it should live.

## Architecture

- Single room by design (local-only): don't add room/session/auth concepts to the *product* (a "session" below is just one stretch of playback).
- **Global delay**: `KARAOKE_DELAY_MS` (root `.env`, default 5000, passed by compose) is how far every browser plays behind the app. It is global, not per client: a late joiner is placed on the same moment (`T = serverNow - delay`) by joining the covering session at audio time `T - startedAt`, not by waiting for the next song. Browser and app timelines never meet on the wall clock except via `startedAt`.
- `src/server.js`: polls `resources/sessions/` every 200 ms (atomic renames by the listener make that safe; no `fs.watch`, the delay hides the latency) and pushes `{now, delayMs, sessions}` (last 3 `lyrics.json`s) over SSE `/events`, plus a time-only message every 3 s. `GET /audio/<id>?from=<ms>` streams that session's Ogg/Opus from audio time `from` and follows the file while the session is live, ending when `endedAt` is set.
- Mid-song start works by cutting at an Ogg page and rewriting granule positions, page sequence numbers and CRCs (`src/ogg.js`) so the browser sees a fresh stream whose t=0 is `from` (a page is 20 ms, so up to 20 ms off). A bare `<audio>` can't read response headers, so the client relies on that exact t=0 = `from` contract.
- `public/index.html`: one rule drives everything: find the live session started before `T` (a closed session is never played, and is dropped immediately if playing, so a song change or pause restarts the countdown instead of playing out the delayed tail; the last `delay` of a song that ends naturally is cut for the same reason), else count down to the next one (that is the "Starting in N" screen on song start and on unpause), else wait. Lyrics follow `player.currentTime` (+ `from`), never wall clock. Clock offset to the server = largest `now - Date.now()` sample (least network delay). `playbackRate` is nudged ±2 % only when >250 ms off target (back to 1 under 60 ms) to hold the delay; time-stretching is audible, so keep it rare; `startLatency` (measured) is added to `from`. Mute = `player.muted` (stream keeps running, stays in sync), stored in localStorage `karaoke-muted`; playback always starts muted (the only autoplay browsers allow) and the first tap anywhere unmutes it, so there is no join gate.
- `KARAOKE_LYRICS_LEAD_MS` (root `.env`, sent to clients in the SSE message) shifts lyric lookup earlier. The progress bar uses the delayed wall clock (`serverNow() - delay - startedAt`) plus `songOffsetMs`/`songDurationMs` from `lyrics.json` (hidden when absent).
- "Get ready" dots: the next line (even while the current one is lit) gets a dot either side that grows over its last 3 s (`SOON_MS`, must stay below the delay: the page only knows `delay` ms ahead) and vanishes when it lights up.
- Screen stays on: Wake Lock API when available, else (plain http on the LAN is not a secure context, so that's the usual phone case) a 1px muted canvas-stream `<video>` (NoSleep trick). Unverified on real phones; may need one tap.
- `public/lyrics.js` is shared by the browser and tests. Lyrics are untrusted scraped text: use `textContent`.
- Not verified in a real browser by tests (no browser in the container): check the page by hand after audio/timeline changes.

## Keeping this file current

**This file is a jumpstart for future sessions, not documentation or version control.** Update it in the same change whenever you add or change a feature here.

- Add or adjust "Architecture" entries (key files/classes, routes, env vars, non-obvious *why*); record new commands and services/ports.
- Remove or correct anything no longer true.
- Keep it concise; no history or changelogs. **Default to adding nothing**: only add what a fresh session would get wrong or waste time rediscovering.
- **Never edit `README.md`.**
