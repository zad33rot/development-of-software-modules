const archiverModule = require('archiver');
// Эта конструкция заставит его работать, как бы криво он ни экспортировался
const archiver = typeof archiverModule === 'function' 
  ? archiverModule 
  : (archiverModule.default || archiverModule.Archiver || archiverModule);

async function streamArchive(req, res, files) {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="bundle.zip"');

  const archive = archiver('zip', { zlib: { level: 9 } });

  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      try { archive.abort(); } catch (_) {}
    }
  });

  archive.on('warning', (err) => {
    if (err.code === 'ENOENT') console.warn('archive warning:', err.message);
    else console.error('archive warning:', err);
  });
  archive.on('error', (err) => {
    console.error('archive error:', err);
    if (aborted) return;
    if (!res.headersSent) res.status(500).json({ error: 'Ошибка сборки архива' });
    else res.end();
  });

  archive.pipe(res);

  for (const f of files) {
    archive.file(f.fullPath, { name: f.name });
  }

  // Виртуальный манифест
  const manifest = [
    `Архив собран: ${new Date().toISOString()}`,
    `Файлов: ${files.length}`,
    '',
    'Содержимое:',
    ...files.map((f) => ` - ${f.name} (${f.size} байт)`),
    '',
  ].join('\n');
  archive.append(manifest, { name: 'manifest.txt' });

  // finalize() в archiver 7.x — промис; в 6.x — нет. Ждём событие close на res в любом случае.
  const p = archive.finalize();
  if (p && typeof p.then === 'function') await p;
  else await new Promise((resolve) => res.on('close', resolve));
}

module.exports = { streamArchive };