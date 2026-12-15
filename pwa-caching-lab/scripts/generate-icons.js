// Генерация PNG-иконок без внешних библиотек: node scripts/generate-icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function makeIcon(size) {
  const bg = [31, 31, 31];
  const accent = [79, 140, 255];
  const white = [255, 255, 255];
  // линия "пульса" (DevPulse) в относительных координатах
  const pts = [[0.15, 0.5], [0.35, 0.5], [0.43, 0.3], [0.54, 0.72], [0.62, 0.5], [0.85, 0.5]]
    .map(([x, y]) => [x * size, y * size]);
  const lineW = size * 0.045;
  const ringR = size * 0.38;

  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // фильтр None
    for (let x = 0; x < size; x++) {
      let col = bg.slice();
      // кольцо
      const dRing = Math.abs(Math.hypot(x - size / 2, y - size / 2) - ringR);
      const aRing = Math.max(0, Math.min(1, size * 0.018 - dRing + 0.5));
      col = col.map((c, i) => c * (1 - aRing) + accent[i] * aRing);
      // пульс
      let d = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        d = Math.min(d, distToSegment(x, y, ...pts[i], ...pts[i + 1]));
      }
      const aLine = Math.max(0, Math.min(1, lineW - d + 0.5));
      col = col.map((c, i) => c * (1 - aLine) + white[i] * aLine);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8 бит, RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const outDir = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), makeIcon(size));
  console.log(`icon-${size}.png создана`);
}
