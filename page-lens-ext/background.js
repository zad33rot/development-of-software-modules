async function readNotes() {
  const { domainNotes = {} } = await chrome.storage.local.get({ domainNotes: {} });
  return domainNotes;
}

async function handleMessage(message) {
  const payload = message.payload || {};

  switch (message.type) {
    case 'GET_DOMAIN_NOTE': {
      const notes = await readNotes();
      const entry = notes[payload.hostname];
      return { ok: true, note: entry ? entry.text : '', updatedAt: entry ? entry.updatedAt : null };
    }

    case 'SAVE_DOMAIN_NOTE': {
      if (!payload.hostname) return { ok: false, error: 'hostname не передан' };
      const notes = await readNotes();
      const text = String(payload.note ?? '').trim();
      if (text === '') {
        delete notes[payload.hostname];
      } else {
        notes[payload.hostname] = { text, updatedAt: Date.now() };
      }
      await chrome.storage.local.set({ domainNotes: notes });
      return { ok: true, deleted: text === '' };
    }

    case 'GET_ALL_NOTES': {
      const notes = await readNotes();
      const list = Object.entries(notes)
        .map(([hostname, { text, updatedAt }]) => ({ hostname, note: text, updatedAt }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      return { ok: true, notes: list };
    }

    default:
      return null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;
  if (!['GET_DOMAIN_NOTE', 'SAVE_DOMAIN_NOTE', 'GET_ALL_NOTES'].includes(message.type)) {
    return false;
  }

  handleMessage(message)
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, error: String(err && err.message ? err.message : err) }));

  return true;
});
