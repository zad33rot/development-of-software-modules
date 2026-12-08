'use strict';

const path = require('path');
const fsp = require('fs/promises');
const crypto = require('crypto');
const sharp = require('sharp');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

const MAX_FULL_WIDTH = 1200;
const THUMB_SIZE = 300;
const THUMB_QUALITY = 75;
const WATERMARK_MAX_WIDTH = 400;
const WATERMARK_HEIGHT = 48;
const MAX_WATERMARK_TEXT = 30;
const MIN_QUALITY = 30;
const MAX_QUALITY = 95;
const DEFAULT_QUALITY = 80;

function escapeXml(str) {
  return String(str).replace(/[&<>'"]/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&apos;',
    '"': '&quot;'
  }[ch]));
}

function createWatermarkSvg(text, maxWidth) {
  const safeText = escapeXml(text);
  const svgWidth = Math.max(1, Math.min(Math.floor(maxWidth), WATERMARK_MAX_WIDTH));

  const svg = `<svg width="${svgWidth}" height="${WATERMARK_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="${svgWidth}" height="${WATERMARK_HEIGHT}" rx="6" fill="rgba(0,0,0,0.45)"/>
  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
        font-family="Arial, sans-serif" font-size="18" fill="rgba(255,255,255,0.9)">${safeText}</text>
</svg>`;

  return Buffer.from(svg, 'utf8');
}

function normalizeQuality(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_QUALITY;
  return Math.min(MAX_QUALITY, Math.max(MIN_QUALITY, Math.round(n)));
}

function normalizeWatermarkText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, MAX_WATERMARK_TEXT);
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

/**
 * 
 * @param {Buffer} buffer
 * @param {{ watermarkText?: string, quality?: number|string, format?: string, originalName?: string }} options
 */
async function processImage(buffer, options = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw badRequest('Пустой файл');
  }

  const quality = normalizeQuality(options.quality);
  const watermarkText = normalizeWatermarkText(options.watermarkText);

  let meta;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw badRequest('Файл повреждён или не является изображением');
  }
  if (!meta.width || !meta.height) {
    throw badRequest('Не удалось определить размеры изображения');
  }

  const isRotated = typeof meta.orientation === 'number'
    && meta.orientation >= 5 && meta.orientation <= 8;
  const srcWidth = isRotated ? meta.height : meta.width;
  const srcHeight = isRotated ? meta.width : meta.height;
  const fullWidth = Math.min(srcWidth, MAX_FULL_WIDTH);
  const fullHeight = Math.max(1, Math.round(srcHeight * (fullWidth / srcWidth)));

  const id = crypto.randomUUID();
  const thumbFile = `${id}-thumb.webp`;
  const fullFile = `${id}-full.webp`;
  const thumbPath = path.join(UPLOADS_DIR, thumbFile);
  const fullPath = path.join(UPLOADS_DIR, fullFile);

  await fsp.mkdir(UPLOADS_DIR, { recursive: true });

  try {
    const thumbInfo = await sharp(buffer)
      .rotate()
      .resize(THUMB_SIZE, THUMB_SIZE, { fit: 'cover', position: 'centre' })
      .webp({ quality: THUMB_QUALITY })
      .toFile(thumbPath);

    let pipeline = sharp(buffer)
      .rotate() // сбрасываем EXIF, но сначала поворачиваем пиксели
      .resize({ width: MAX_FULL_WIDTH, withoutEnlargement: true });

    const watermarkAllowed =
      watermarkText.length > 0 &&
      fullHeight >= WATERMARK_HEIGHT &&
      fullWidth >= 100;

    if (watermarkAllowed) {
      const svg = createWatermarkSvg(
        watermarkText,
        Math.min(fullWidth, WATERMARK_MAX_WIDTH)
      );
      pipeline = pipeline.composite([{ input: svg, gravity: 'southeast' }]);
    }

    const fullInfo = await pipeline
      .webp({ quality })
      .toFile(fullPath);

    const savings = Math.round((1 - fullInfo.size / buffer.length) * 1000) / 10;

    return {
      id,
      format: options.format || null,
      originalName: options.originalName || null,
      quality,
      watermark: watermarkText || null,
      originalSize: buffer.length,
      fullSize: fullInfo.size,
      thumbSize: thumbInfo.size,
      savings,
      sourceWidth: srcWidth,
      sourceHeight: srcHeight,
      width: fullInfo.width,
      height: fullInfo.height,
      thumbUrl: `/uploads/${thumbFile}`,
      fullUrl: `/uploads/${fullFile}`,
      createdAt: new Date().toISOString()
    };
  } catch (err) {
    await Promise.all([
      fsp.rm(thumbPath, { force: true }).catch(() => {}),
      fsp.rm(fullPath, { force: true }).catch(() => {})
    ]);
    if (err.status) throw err;
    console.error('sharp pipeline error:', err);
    throw badRequest('Не удалось обработать изображение');
  }
}

module.exports = {
  processImage,
  createWatermarkSvg,
  escapeXml,
  UPLOADS_DIR,
  MIN_QUALITY,
  MAX_QUALITY
};