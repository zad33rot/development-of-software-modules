export const DEFAULT_SETTINGS = {
  badgeColor: '#1f1f1f',
  maxItems: 50,
  autoMarkRead: true
};


export async function getClips() {
  const { clips = [] } = await chrome.storage.local.get({ clips: [] });
  return clips;
}

export async function addClip(data) {
  const clips = await getClips();
  const { maxItems } = await getSettings();

  const text = data.text ?? '';
  const url = data.url ?? '';

  if (clips.some((c) => c.url === url && c.text === text)) {
    return { added: false, reason: 'duplicate' };
  }

  const clip = {
    id: crypto.randomUUID(),
    type: data.type === 'quote' ? 'quote' : 'page',
    text,
    title: data.title ?? '',
    url,
    createdAt: Date.now(),
    read: false
  };

  let updated = [clip, ...clips];
  if (updated.length > maxItems) {
    updated = updated.slice(0, maxItems);
  }

  await chrome.storage.local.set({ clips: updated });
  return { added: true, clip };
}

export async function removeClip(id) {
  const clips = await getClips();
  await chrome.storage.local.set({ clips: clips.filter((c) => c.id !== id) });
}

export async function toggleClipRead(id) {
  const clips = await getClips();
  const updated = clips.map((c) => (c.id === id ? { ...c, read: !c.read } : c));
  await chrome.storage.local.set({ clips: updated });
}

export async function clearReadClips() {
  const clips = await getClips();
  await chrome.storage.local.set({ clips: clips.filter((c) => !c.read) });
}

export async function getSettings() {
  return await chrome.storage.sync.get(DEFAULT_SETTINGS);
}

export async function saveSettings(settings) {
  await chrome.storage.sync.set(settings);
}

export function isSystemUrl(url) {
  return !url || /^(chrome|edge|about|brave|chrome-extension):/i.test(url);
}
