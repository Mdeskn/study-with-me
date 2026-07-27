# study with me

A self-hosted study timer. YouTube video background, an embedded Spotify
playlist, four study methods (Pomodoro, 52/17, Ultradian, custom), and
study time stats by day, week, month, or year.

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env`:

- `BG_1_LABEL` and `BG_1_URL` (add `BG_2`, `BG_3`, etc. for more): any
  YouTube link. They show up as a theme picker in the app.
- `SPOTIFY_PLAYLIST_URL`: a Spotify playlist, album, or track link. Shown
  as Spotify's official embed player. No API key needed.

Run it:

```bash
npm start
```

Open http://localhost:3000.

## Notes

- Spotify only plays 30 second previews until you log in. Open
  open.spotify.com in the same browser and log in once, then the embed
  plays full songs too. Still stuck? Allow third party cookies for
  spotify.com.
- The YouTube background autoplays muted, since browsers block unmuted
  autoplay.
- Timer durations and auto-start are editable from the gear icon. Saved
  in the browser's localStorage.
- Study stats (the chart icon) track time spent studying, not on breaks.
  Saved to `data/study-log.json` on the server, created automatically and
  gitignored, so it survives clearing browser data.
