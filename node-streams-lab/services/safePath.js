const path = require('path');

function safeJoin(baseDir, userInput) {
  if (!userInput || typeof userInput !== 'string') return null;

  if (path.basename(userInput) !== userInput) return null;

  const base = path.resolve(baseDir);
  const full = path.resolve(base, userInput);

  if (!full.startsWith(base + path.sep)) return null;

  return full;
}

module.exports = { safeJoin };