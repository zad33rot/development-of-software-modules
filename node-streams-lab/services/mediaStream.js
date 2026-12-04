const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

const MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

const CHUNK_SIZE = 1024 * 1024; // 1 МБ, если end не задан

async function streamMedia(req, res, filePath, stat) {
  const fileSize = stat.size;
  const mime =
    MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';

  const range = req.headers.range;

  if (range) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (!m) {
      res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const start = Number(m[1]);
    const requestedEnd = m[2] ? Number(m[2]) : start + CHUNK_SIZE - 1;
    const end = Math.min(requestedEnd, fileSize - 1);

    if (start >= fileSize || start > end) {
      res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const contentLength = end - start + 1; // включительно!

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': contentLength,
      'Content-Type': mime,
    });

    const stream = fs.createReadStream(filePath, { start, end });
    try {
      await pipeline(stream, res);
    } catch (err) {
      if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
        console.error('media stream error:', err.message);
      }
      // pipeline сам уничтожит поток чтения при обрыве клиента
    }
    return;
  }

  // Весь файл
  res.writeHead(200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': fileSize,
    'Content-Type': mime,
  });

  const stream = fs.createReadStream(filePath);
  try {
    await pipeline(stream, res);
  } catch (err) {
    if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
      console.error('media stream error:', err.message);
    }
  }
}

module.exports = { streamMedia };