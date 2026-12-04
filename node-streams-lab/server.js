const express = require('express');
const fs = require('fs');
const path = require('path');
const { safeJoin } = require('./services/safePath');
const { streamMedia } = require('./services/mediaStream');
const { streamArchive } = require('./services/archive');

const app = express();
const PORT = process.env.PORT || 3000;

const MEDIA_DIR = path.join(__dirname, 'media');
const FILES_DIR = path.join(__dirname, 'files');
const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(express.static(PUBLIC_DIR));

async function listFiles(dir) {
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  const result = [];
  for (const e of entries) {
    if (!e.isFile()) continue;
    const full = path.join(dir, e.name);
    const st = await fs.promises.stat(full);
    result.push({ name: e.name, size: st.size });
  }
  return result;
}

app.get('/api/media', async (_req, res) => {
  try {
    res.json(await listFiles(MEDIA_DIR));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/files', async (_req, res) => {
  try {
    res.json(await listFiles(FILES_DIR));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/stream/:filename', async (req, res) => {
  const full = safeJoin(MEDIA_DIR, req.params.filename);
  if (!full) return res.status(400).json({ error: 'Недопустимое имя файла' });

  let stat;
  try {
    stat = await fs.promises.stat(full);
    if (!stat.isFile()) throw new Error('not a file');
  } catch {
    return res.status(404).json({ error: 'Файл не найден' });
  }

  try {
    await streamMedia(req, res, full, stat);
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else res.end();
  }
});

app.get('/api/archive', async (req, res) => {
  let names = req.query.files;
  if (names === undefined) return res.status(400).json({ error: 'Не выбраны файлы' });
  if (!Array.isArray(names)) names = [names];
  names = names.filter((n) => typeof n === 'string' && n.length > 0);
  if (names.length === 0) return res.status(400).json({ error: 'Не выбраны файлы' });

  // ВАЖНО: все проверки — ДО archive.pipe(res)
  const prepared = [];
  for (const name of names) {
    const full = safeJoin(FILES_DIR, name);
    if (!full) return res.status(400).json({ error: `Недопустимое имя: ${name}` });
    try {
      const st = await fs.promises.stat(full);
      if (!st.isFile()) return res.status(404).json({ error: `Не найден: ${name}` });
      prepared.push({ name, fullPath: full, size: st.size });
    } catch {
      return res.status(404).json({ error: `Не найден: ${name}` });
    }
  }

  try {
    await streamArchive(req, res, prepared);
  } catch (err) {
    console.error('archive route error:', err);
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else res.end();
  }
});

app.listen(PORT, () => console.log(`Server: http://localhost:${PORT}`));