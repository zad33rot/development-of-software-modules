import { addClip, getClips, getSettings, isSystemUrl } from './utils/storage.js';


async function updateBadge() {
  const { flashUntil = 0 } = await chrome.storage.session.get('flashUntil');
  if (Date.now() < flashUntil) return;

  const clips = await getClips();
  const { badgeColor } = await getSettings();
  const unread = clips.filter((clip) => !clip.read).length;

  let text = '';
  if (unread > 99) text = '99+';
  else if (unread > 0) text = String(unread);

  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color: badgeColor });
}

async function flashBadge(text, color) {
  await chrome.storage.session.set({ flashUntil: Date.now() + 800 });
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
  setTimeout(updateBadge, 850);
}

async function saveAndNotify(data) {
  const result = await addClip(data);
  if (result.added) {
    await flashBadge('OK', '#2e9d4f');
  } else {
    await flashBadge('DUP', '#d98e04');
  }
}


chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'save-selection',
      title: 'Сохранить цитату в Web Clipper',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: 'save-page',
      title: 'Сохранить страницу в Web Clipper',
      contexts: ['page']
    });
  });
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  updateBadge();
});


chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (isSystemUrl(tab?.url)) return;

  if (info.menuItemId === 'save-selection' && info.selectionText) {
    await saveAndNotify({
      type: 'quote',
      text: info.selectionText.trim(),
      title: tab?.title ?? '',
      url: tab?.url ?? ''
    });
  } else if (info.menuItemId === 'save-page') {
    await saveAndNotify({
      type: 'page',
      text: '',
      title: tab?.title ?? '',
      url: tab?.url ?? ''
    });
  }
});


chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'save-current-tab') return;

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || isSystemUrl(tab.url)) {
    await flashBadge('X', '#c0392b');
    return;
  }

  await saveAndNotify({
    type: 'page',
    text: '',
    title: tab.title ?? '',
    url: tab.url
  });
});


chrome.storage.onChanged.addListener((changes, areaName) => {
  if (
    (areaName === 'local' && changes.clips) ||
    (areaName === 'sync' && (changes.badgeColor || changes.settings))
  ) {
    updateBadge();
  }
});
