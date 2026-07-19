import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

function extractYouTubeId(url) {
  if (!url) return null;
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/);
  return match ? match[1] : null;
}

function extractSpotifyEmbedUrl(url) {
  if (!url) return null;
  // Accepts a plain share link (open.spotify.com/playlist/ID) as well as
  // a link already copied from Spotify's "Embed" option (.../embed/playlist/ID).
  const match = url.match(/open\.spotify\.com\/(?:embed\/)?(playlist|album|track|artist)\/([a-zA-Z0-9]+)/);
  if (!match) return null;
  return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
}

function extractDeezerEmbedUrl(url) {
  if (!url) return null;
  // Accepts a plain share link (deezer.com/en/playlist/ID) as well as a link
  // already copied from Deezer's widget generator (widget.deezer.com/widget/dark/playlist/ID).
  const match = url.match(/deezer\.com\/(?:widget\/[a-z]+\/)?(?:[a-z]{2}\/)?(track|album|playlist|artist|episode|show)\/(\d+)/);
  if (!match) return null;
  return `https://widget.deezer.com/widget/dark/${match[1]}/${match[2]}`;
}

app.get('/api/config', (req, res) => {
  const backgrounds = [];
  for (let i = 1; process.env[`BG_${i}_URL`]; i++) {
    const videoId = extractYouTubeId(process.env[`BG_${i}_URL`]);
    if (videoId) {
      backgrounds.push({
        label: process.env[`BG_${i}_LABEL`] || `Background ${i}`,
        videoId,
      });
    }
  }

  res.json({
    backgrounds,
    spotifyEmbedUrl: extractSpotifyEmbedUrl(process.env.SPOTIFY_PLAYLIST_URL),
    deezerEmbedUrl: extractDeezerEmbedUrl(process.env.DEEZER_PLAYLIST_URL),
  });
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`study with me running at http://localhost:${PORT}`);
});
