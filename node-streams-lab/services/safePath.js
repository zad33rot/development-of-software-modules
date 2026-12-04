const path = require('path');

// Возвращает безопасный абсолютный путь или null, если имя недопустимо.
function safeJoin(baseDir, userInput) {
  if (!userInput || typeof userInput !== 'string') return null;

  // Defence 1: имя не должно содержать слэшей и ".."
  if (path.basename(userInput) !== userInput) return null;

  const base = path.resolve(baseDir);
  const full = path.resolve(base, userInput);

  // Defence 2: итоговый путь обязан лежать внутри baseDir
  if (!full.startsWith(base + path.sep)) return null;

  return full;
}

module.exports = { safeJoin };