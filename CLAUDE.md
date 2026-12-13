# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A local-network "karaoke" app that syncs everyone's Spotify: one host plays Spotify, and phones on the same network see timestamped lyrics (and optionally hear the audio) in sync. The folder name is not the app's name; no name is chosen yet.

**Status: `spotify-listener/` (Electron) has a collector writing to `resources/`; `karaoke-server/` plays the recorded sessions in `resources/` in browsers, `KARAOKE_DELAY_MS` behind the app (Docker, port 3000).** Electron-to-server transport is undecided.

## Internal docs

Topic-specific guidance lives next to the code so unrelated sessions aren't cluttered.

**Before any planning, code reading or editing in a folder in the index below, read its doc first and follow it.** This applies to implementation tasks, not only to discussion. Don't read docs for other folders.

### Topic index

- `spotify-listener/NOTES.md`: Electron app (Spotify login, lyrics/audio capture)
- `karaoke-server/NOTES.md`: server and phone frontend (single-room streaming, lyrics display, mute persistence)

## Commands

Electron app: see `spotify-listener/NOTES.md`. Server: see `karaoke-server/NOTES.md` (Docker only, never run npm on the host).

## Definition of done

A task is done only when:

1. Tests/linters (once they exist) pass, with new or changed behavior covered by tests.
2. The feature works in the running app (check it, don't just assume).
3. `CLAUDE.md` is updated for anything a future session needs to know (see "Keeping this file current"). Do not touch `README.md`.
4. No secrets committed, and never create, read or reference `.env.local`. If a secret is needed, ask the user where it should live.

## Architecture

The only link between the two parts is `resources/sessions/<id>/{audio.ogg,lyrics.json}` (written by the listener, read-only to the server); its contract is in `spotify-listener/NOTES.md`. Part-specific architecture lives in the folder docs above; keep only cross-folder concerns here (e.g. the Electron-to-server protocol once it exists).

## Keeping this file current

**This file is a jumpstart for future sessions, not documentation or version control.** Update it in the same change whenever you add or change a feature, so the next session doesn't have to re-explore. Specifically:

- Add or adjust the entry in "Architecture" with the key files/classes, routes, env vars, and non-obvious decisions (the *why*, not a file listing).
- Record new commands, scripts, services/ports, env vars (never use `.env.local`), and data/schema conventions (how it is managed and where).
- Remove or correct anything that is no longer true. Replace the "nothing yet" placeholders above as they get filled in.
- Keep it concise; don't duplicate what the code makes obvious, and don't log history, changelogs or per-task details (that's what git is for). If an entry just restates what a quick look at the code would tell you, leave it out. Prefer a pointer to a file over a description of its contents.
- **Default to adding nothing.** Most features (UI behavior, thresholds, prompts, labels, copy, styling) need no entry: a session finds them by reading the code. Only add what a fresh session would get wrong or waste time rediscovering: gotchas, cross-file invariants, env/infra quirks, non-obvious *why*. Before adding a line, ask "would reading the relevant file make this obvious?"; if yes, skip it. Before finishing, also re-read the lines you added this task and delete any that fail that test.
- Before finishing any task, re-read this file and ask: would a fresh session be misled by anything here, or missing something it can't cheaply discover? Fix it.
- **Never edit `README.md`**; the user maintains it themselves. Put anything a future session needs in this file instead.