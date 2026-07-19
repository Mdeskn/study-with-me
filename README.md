# study with me

A self-hosted study timer: YouTube video background, an embedded
Spotify/Deezer playlist, and four study methods (Pomodoro, 52/17, Ultradian
90/20, and a fully custom timer).

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env`:

- `BG_1_LABEL` / `BG_1_URL`, `BG_2_LABEL` / `BG_2_URL`, ... — any YouTube
  watch/share/embed URL. Add as many numbered pairs as you want; they show up
  as a theme picker in the top right of the app.
- `SPOTIFY_PLAYLIST_URL` — a share link to a Spotify playlist, album, or
  track. It's rendered with Spotify's official embed player (bottom left),
  so no API key is required. See the note below about logging in for full
  track playback.
- `DEEZER_PLAYLIST_URL` (optional) — same idea, for a Deezer playlist,
  album, or track. Set only one of the two to always show that player, or
  set both to get a small Spotify/Deezer switcher above the player.

Then run:

```bash
npm start
```

and open http://localhost:3000.

## Notes

- **Spotify/Deezer play 30-second previews only until you log in.** Both
  embed players need a live session in the same browser to unlock full
  tracks — open `open.spotify.com` and/or `deezer.com` in a regular
  (non-incognito) tab in that browser and log in once; after that, the
  embeds on this page will play full songs too. If your browser blocks
  third-party cookies, you may need to allow them for `[*.]spotify.com`
  and/or `[*.]deezer.com`.
- The YouTube video autoplays muted (browsers block unmuted autoplay) and
  loops; the on-page volume/interaction controls are Spotify's, for music.
- Per-method timer durations and auto-start behavior are editable from the
  gear icon and persist in the browser's localStorage.
- No data leaves your machine except direct requests to YouTube/Spotify to
  load the embedded players.
