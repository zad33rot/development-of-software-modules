import {
  getClips, addClip, removeClip, toggleClipRead, clearReadClips,
  getSettings, isSystemUrl
} from '../utils/storage.js';

const listEl = document.getElementById('list');
const searchEl = document.getElementById('search');
const messageEl = document.getElementById('message');

let query = '';
let filter = 'all';
let messageTimer = null;


function showMessage(text, isError = false) {
  messageEl.textContent = text;
  messageEl.className = 'message' + (isError ? ' error' : '');
  messageEl.hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { messageEl.hidden = true; }, 3000);
}

function getDomain(url) {
  try { return new URL(url).hostname; } catch { return ''; }
}

function formatDate(ts) {
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function makeButton(label, action) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.action = action;
  btn.textContent = label;
  return btn;
}


function createItem(clip) {
  const li = document.createElement('li');
  li.className = 'clip' + (clip.read ? ' read' : '');
  li.dataset.id = clip.id;

  const meta = document.createElement('div');
  meta.className = 'meta';

  const badge = document.createElement('span');
  badge.className = 'badge ' + clip.type;
  badge.textContent = clip.type === 'quote' ? 'Цитата' : 'Страница';

  const domain = document.createElement('span');
  domain.textContent = getDomain(clip.url);

  const date = document.createElement('span');
  date.textContent = formatDate(clip.createdAt);

  meta.append(badge, domain, date);

  const link = document.createElement('a');
  link.className = 'title' + (clip.type === 'quote' ? ' quote-text' : '');
  link.href = clip.url;
  link.dataset.action = 'open';
  link.textContent = clip.type === 'quote' ? clip.text : (clip.title || clip.url);

  li.append(meta, link);

  if (clip.type === 'quote' && clip.title) {
    const source = document.createElement('div');
    source.className = 'source';
    source.textContent = clip.title;
    li.append(source);
  }

  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(
    makeButton(clip.read ? 'Не прочитано' : 'Прочитано', 'toggle'),
    makeButton('Копировать', 'copy'),
    makeButton('Удалить', 'delete')
  );
  li.append(actions);

  return li;
}

async function render() {
  const clips = await getClips();
  const q = query.trim().toLowerCase();

  const visible = clips.filter((clip) => {
    if (filter === 'unread' && clip.read) return false;
    if (filter === 'quote' && clip.type !== 'quote') return false;
    if (!q) return true;
    return [clip.text, clip.title, clip.url].some((s) => (s ?? '').toLowerCase().includes(q));
  });

  listEl.replaceChildren();

  if (visible.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'Ничего не найдено';
    listEl.append(empty);
    return;
  }

  listEl.append(...visible.map(createItem));
}


document.getElementById('save-tab').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || isSystemUrl(tab.url)) {
    showMessage('Системные страницы (chrome://, edge://) сохранять нельзя', true);
    return;
  }

  const result = await addClip({ type: 'page', text: '', title: tab.title, url: tab.url });
  if (result.added) showMessage('Страница сохранена');
  else showMessage('Эта страница уже сохранена', true);
});


searchEl.addEventListener('input', () => {
  query = searchEl.value;
  render();
});

document.querySelector('.filters').addEventListener('click', (e) => {
  const btn = e.target.closest('.filter');
  if (!btn) return;
  filter = btn.dataset.filter;
  document.querySelectorAll('.filter').forEach((b) => b.classList.toggle('active', b === btn));
  render();
});


listEl.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;

  const li = target.closest('li');
  const clips = await getClips();
  const clip = clips.find((c) => c.id === li?.dataset.id);
  if (!clip) return;

  switch (target.dataset.action) {
    case 'open': {
      e.preventDefault();
      const { autoMarkRead } = await getSettings();
      if (autoMarkRead && !clip.read) await toggleClipRead(clip.id);
      await chrome.tabs.create({ url: clip.url });
      break;
    }
    case 'toggle':
      await toggleClipRead(clip.id);
      break;
    case 'copy':
      try {
        await navigator.clipboard.writeText(clip.type === 'quote' ? clip.text : clip.url);
        showMessage('Скопировано в буфер обмена');
      } catch {
        showMessage('Не удалось скопировать', true);
      }
      break;
    case 'delete':
      await removeClip(clip.id);
      break;
  }
});


document.getElementById('clear-read').addEventListener('click', async () => {
  await clearReadClips();
  showMessage('Прочитанные записи удалены');
});

document.getElementById('export').addEventListener('click', async () => {
  const clips = await getClips();
  const blob = new Blob([JSON.stringify(clips, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'web-clipper-export.json';
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('open-options').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});


chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.clips) render();
});

render();
