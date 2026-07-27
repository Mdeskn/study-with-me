import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const STUDY_LOG_FILE = path.join(DATA_DIR, 'study-log.json');

function loadStudyLog() {
  try {
    return JSON.parse(fs.readFileSync(STUDY_LOG_FILE, 'utf8'));
  } catch (e) {
    return {};
  }
}

let studyLog = loadStudyLog();

function saveStudyLog() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STUDY_LOG_FILE, JSON.stringify(studyLog));
}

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

app.use(express.json());

app.get('/api/study-log', (req, res) => {
  res.json(studyLog);
});

app.post('/api/study-log', (req, res) => {
  const { date, seconds } = req.body || {};
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'invalid date' });
  }
  const addSeconds = Number(seconds);
  if (!Number.isFinite(addSeconds) || addSeconds <= 0 || addSeconds > 3600) {
    return res.status(400).json({ error: 'invalid seconds' });
  }
  studyLog[date] = (studyLog[date] || 0) + Math.round(addSeconds);
  saveStudyLog();
  res.json({ ok: true, total: studyLog[date] });
});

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
  });
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`study with me running at http://localhost:${PORT}`);
});
