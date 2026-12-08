'use strict';

const path = require('path');
const fsp = require('fs/promises');
const express = require('express');
const multer = require('multer');

const { detectImageFormat } = require('./utils/magicBytes');
const { processImage } = require('./services/mediaService');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOADS_DIR = path.join(ROOT, 'uploads');
const MANIFEST_FILE = path.join(UPLOADS_DIR, 'manifest.json');

const MAX_FILE_SIZE = 5 * 1024 * 1024; 
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const app = express();

app.use(express.json());
app.use(express.static(PUBLIC_DIR));
app.use('/uploads', express.static(UPLOADS_DIR, { index: false, dotfiles: 'ignore' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  }
});


let manifestQueue = Promise.resolve();

function enqueue(task) {
  const result = manifestQueue.then(task, task);
  manifestQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readManifest() {
  try {
    const raw = await fsp.readFile(MANIFEST_FILE, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('manifest read error:', err);
    return [];
  }
}

async function writeManifest(list) {
  const tmp = `${MANIFEST_FILE}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(list, null, 2), 'utf8');
  await fsp.rename(tmp, MANIFEST_FILE);
}

app.post('/api/images', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Файл не передан (ожидается поле "image")' });
    }

    const format = detectImageFormat(req.file.buffer);
    if (!format) {
      return res.status(400).json({
        error: 'Файл не является допустимым изображением (JPEG, PNG или WebP)'
      });
    }

    const originalName = String(req.file.originalname || '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .slice(0, 120);

    const result = await processImage(req.file.buffer, {
      watermarkText: req.body?.watermark,
      quality: req.body?.quality,
      format,
      originalName
    });

    await enqueue(async () => {
      const list = await readManifest();
      list.unshift(result);
      await writeManifest(list);
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

app.get('/api/images', async (req, res, next) => {
  try {
    res.json(await readManifest());
  } catch (err) {
    next(err);
  }
});

app.delete('/api/images/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    if (!UUID_RE.test(id)) {
      return res.status(400).json({ error: 'Некорректный идентификатор' });
    }

    const removed = await enqueue(async () => {
      const list = await readManifest();
      const index = list.findIndex((item) => item.id === id);
      if (index === -1) return null;
      const [item] = list.splice(index, 1);
      await writeManifest(list);
      return item;
    });

    if (!removed) {
      return res.status(404).json({ error: 'Изображение не найдено' });
    }

    await Promise.all([
      fsp.rm(path.join(UPLOADS_DIR, `${id}-thumb.webp`), { force: true }),
      fsp.rm(path.join(UPLOADS_DIR, `${id}-full.webp`), { force: true })
    ]);

    res.json({ ok: true, id });
  } catch (err) {
    next(err);
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Маршрут не найден' });
});


app.use((err, req, res, next) => { 
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: `Файл превышает лимит ${MAX_FILE_SIZE / (1024 * 1024)} МБ`
      });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Неожиданное поле файла: ' + err.field });
    }
    return res.status(400).json({ error: 'Ошибка загрузки: ' + err.code });
  }

  if (err.status === 400) {
    return res.status(400).json({ error: err.message });
  }

  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});


async function start() {
  await fsp.mkdir(UPLOADS_DIR, { recursive: true });
  app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
    console.log(`Папка загрузок: ${UPLOADS_DIR}`);
  });
}

start().catch((err) => {
  console.error('Не удалось запустить сервер:', err);
  process.exit(1);
});