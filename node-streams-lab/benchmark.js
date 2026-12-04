const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const TMP = path.join(__dirname, 'tmp');
const BIG_LOG = path.join(TMP, 'big.log');
const BUFFER_GZ = path.join(TMP, 'big-buffer.gz');
const STREAM_GZ = path.join(TMP, 'big-stream.gz');

const TARGET_SIZE = 50 * 1024 * 1024; // 50 МБ

const rss = () => +(process.memoryUsage().rss / 1024 / 1024).toFixed(2);

// Генерация big.log с учётом backpressure (событие drain)
async function generateBigFile() {
  await fs.promises.mkdir(TMP, { recursive: true });
  return new Promise((resolve, reject) => {
    const stream = fs.createWriteStream(BIG_LOG);
    let written = 0;
    let i = 0;
    let done = false;
    const line = (n) => `line ${n}: ${'x'.repeat(200)}\n`;

    function writeMore() {
      if (done) return;
      let ok = true;
      while (written < TARGET_SIZE && ok) {
        const chunk = line(i++);
        written += Buffer.byteLength(chunk);
        ok = stream.write(chunk);
      }
      if (written >= TARGET_SIZE) {
        done = true;
        stream.end();
      }
    }

    stream.on('drain', writeMore);
    stream.on('finish', resolve);
    stream.on('error', reject);
    writeMore();
  });
}

async function compressBuffered() {
  const before = rss();
  const t0 = Date.now();
  const data = await fs.promises.readFile(BIG_LOG); // весь файл в память
  const afterRead = rss();
  const gz = zlib.gzipSync(data);                   // синхронно жмём весь буфер
  const afterGzip = rss();
  await fs.promises.writeFile(BUFFER_GZ, gz);
  const elapsed = Date.now() - t0;
  const peak = Math.max(before, afterRead, afterGzip);
  console.log(
    `[BUFFER] time=${elapsed}ms  RSS before=${before}MB  afterRead=${afterRead}MB  afterGzip=${afterGzip}MB  peak≈${peak}MB`
  );
}

async function compressStreamed() {
  const before = rss();
  let peak = before;
  const timer = setInterval(() => {
    const m = rss();
    if (m > peak) peak = m;
  }, 30);

  const t0 = Date.now();
  await pipeline(
    fs.createReadStream(BIG_LOG),
    zlib.createGzip(),
    fs.createWriteStream(STREAM_GZ)
  );
  clearInterval(timer);
  const elapsed = Date.now() - t0;
  console.log(`[STREAM] time=${elapsed}ms  RSS before=${before}MB  peak≈${peak}MB`);
}

(async () => {
  console.log('Генерация tmp/big.log (~50 МБ)...');
  await generateBigFile();

  console.log('\n--- Буферизация (readFile + gzipSync) ---');
  await compressBuffered();

  console.log('\n--- Потоки (pipeline) ---');
  await compressStreamed();

  const [b, s] = await Promise.all([
    fs.promises.stat(BUFFER_GZ),
    fs.promises.stat(STREAM_GZ),
  ]);
  console.log(
    `\nРазмеры: buffer.gz=${b.size} B, stream.gz=${s.size} B, match=${b.size === s.size}`
  );
})();