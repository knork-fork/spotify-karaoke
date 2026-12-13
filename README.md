# Spotify Karaoke

Sing along with whatever is playing on Spotify. Everyone on the same local network opens a page on their phone and sees the lyrics scroll in time with the song, and can optionally hear the audio too.

## How it works

One device is the **master**. It runs the Spotify listener app, logs in to Spotify and plays the music. The app records the audio and grabs the synced lyrics of the current song.

Everyone else is a **listener**. They just open the web page on their phone and get the stream from the master. They don't need Spotify or any install.

```
 master device                         everyone else
┌──────────────────────┐              ┌──────────────┐
│ Spotify listener app │──► server ──►│ phone browser│
│ plays + records song │              │ lyrics+audio │
└──────────────────────┘              └──────────────┘
```

Only songs with time-synced lyrics show lyrics. Everything runs locally, with a single room and no accounts.

## Setup

### Master device (Spotify listener)

Requirements: Linux with PulseAudio/PipeWire, Node.js, `ffmpeg` and `parec` (audio capture is Linux-only for now), and a Spotify account.

```bash
cd spotify-listener
npm install
npm start
```

Log in to Spotify in the window that opens, open a song and switch to lyrics mode, then play it. The lyrics are read from the screen, so they must stay visible while the song plays. Songs without time-synced lyrics (plain, non-timestamped lyrics or none at all) won't work. The captured track info, lyrics and audio are written to `resources/`.

If the app crashes on start with a GPU error, use `npm run start:safe` instead.

### Server

From the repo root, start the karaoke server (port 3000):

```bash
docker compose up
```

### Everyone else

Nothing to set up. Open the server's address on your phone while on the same network.
