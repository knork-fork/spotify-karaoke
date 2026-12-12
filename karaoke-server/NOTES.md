# Karaoke server and phone frontend (internal guidance)

This file provides guidance to Claude Code (claude.ai/code) when working on anything related to the **server and phone frontend in `karaoke-server/`**. It is referenced from the root `CLAUDE.md`; all context for this part lives here so it doesn't clutter unrelated sessions.

## What this is

- **Server**: receives lyrics + audio from the Electron app (`spotify-listener/`) and streams them to browser clients. Local-only, so there is a single room/channel.
- **Phone frontend**: a web page opened on a phone that shows lyrics and can optionally play the audio. The mute/unmute choice is persisted client-side in localStorage.

Status: **concept only, no code yet.** Don't assume or invent stack, endpoints, message formats or names without asking the user.

Decided: single room, no accounts; localStorage for the mute choice.
Undecided: stack, ports, transport/streaming protocol.

## Commands

None yet.

## Definition of done

A task here is done only when:

1. Tests/linters pass, with new or changed behavior covered by tests.
2. The feature works in the running app (check it, don't just assume).
3. This file is updated for anything a future session needs to know (see "Keeping this file current"). Do not touch `README.md`.
4. No secrets committed, and never create, read or reference `.env.local`. If a secret is needed, ask the user where it should live.

## Architecture

- Single room by design (local-only): don't add room/session/auth concepts.

## Keeping this file current

**This file is a jumpstart for future sessions, not documentation or version control.** Update it in the same change whenever you add or change a feature here.

- Add or adjust "Architecture" entries (key files/classes, routes, env vars, non-obvious *why*); record new commands and services/ports.
- Remove or correct anything no longer true.
- Keep it concise; no history or changelogs. **Default to adding nothing**: only add what a fresh session would get wrong or waste time rediscovering.
- **Never edit `README.md`.**
