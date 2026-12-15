const $ = (id) => document.getElementById(id);


async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('Активная вкладка не найдена');
  return tab;
}

async function sendToActiveTab(message) {
  const tab = await getActiveTab();
  return await chrome.tabs.sendMessage(tab.id, message);
}

function sendToBackground(type, payload) {
  return chrome.runtime.sendMessage({ type, payload });
}


function showStatus(text) {
  const el = $('status');
  el.textContent = text;
  el.hidden = !text;
}

function renderState(state) {
  $('toggleWidget').textContent = state.widgetVisible
    ? 'Скрыть виджет на странице'
    : 'Показать виджет на странице';

  for (const [id, key] of [['toggleHeadings', 'headings'], ['toggleImages', 'images']]) {
    $(id).classList.toggle('active', state[key]);
    $(id).setAttribute('aria-pressed', String(state[key]));
  }
}

function renderStats(stats) {
  $('pageTitle').textContent = stats.hostname + ' - ' + stats.title;
  $('wordCount').textContent = stats.wordCount;
  $('readingTimeMin').textContent = stats.readingTimeMin;
  $('headingsCount').textContent = stats.headingsCount;
  $('linksCount').textContent = `${stats.linksCount} (${stats.externalLinksCount})`;
  $('imagesWithoutAlt').textContent = stats.imagesWithoutAlt;
}

function setInspectorAvailable(available) {
  $('inspector').hidden = !available;
  showStatus(available ? '' : 'На этой странице инспектор недоступен');
}


async function loadInspector() {
  try {
    const res = await sendToActiveTab({ type: 'GET_STATS' });
    if (!res || !res.ok) throw new Error('Пустой ответ от content script');
    setInspectorAvailable(true);
    renderStats(res.stats);
    renderState(res.state);
  } catch (err) {
    setInspectorAvailable(false);
  }
}

async function command(type, payload) {
  try {
    const res = await sendToActiveTab({ type, payload });
    if (res && res.ok) renderState(res.state);
  } catch (err) {
    setInspectorAvailable(false);
  }
}

let currentHighlights = { headings: false, images: false };

$('toggleWidget').addEventListener('click', () => command('TOGGLE_WIDGET'));
$('toggleHeadings').addEventListener('click', () => {
  command('SET_HIGHLIGHT', { target: 'headings', enabled: !$('toggleHeadings').classList.contains('active') });
});
$('toggleImages').addEventListener('click', () => {
  command('SET_HIGHLIGHT', { target: 'images', enabled: !$('toggleImages').classList.contains('active') });
});


async function activeHostname() {
  try {
    const tab = await getActiveTab();
    return tab.url ? new URL(tab.url).hostname : null;
  } catch (_) {
    return null;
  }
}

async function deleteNote(hostname) {
  await sendToBackground('SAVE_DOMAIN_NOTE', { hostname, note: '' });
  if ((await activeHostname()) === hostname) {
    try {
      await sendToActiveTab({ type: 'SYNC_NOTE', payload: { hostname, note: '' } });
    } catch (_) { }
  }
  await loadNotes();
}

async function loadNotes() {
  const list = $('notesList');
  list.textContent = '';
  const res = await sendToBackground('GET_ALL_NOTES');
  const notes = res && res.ok ? res.notes : [];
  $('notesEmpty').hidden = notes.length > 0;

  for (const { hostname, note } of notes) {
    const li = document.createElement('li');

    const name = document.createElement('div');
    name.className = 'note-host';
    name.textContent = hostname;

    const text = document.createElement('div');
    text.className = 'note-text';
    text.textContent = note;

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.textContent = 'Перейти';
    openBtn.addEventListener('click', () => chrome.tabs.create({ url: 'https://' + hostname }));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = 'Удалить';
    delBtn.addEventListener('click', () => deleteNote(hostname));

    const actions = document.createElement('div');
    actions.className = 'note-actions';
    actions.append(openBtn, delBtn);

    li.append(name, text, actions);
    list.appendChild(li);
  }
}

loadInspector();
loadNotes();
