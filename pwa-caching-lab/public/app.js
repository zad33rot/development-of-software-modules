const $ = (id) => document.getElementById(id);

const netStatus = $('net-status');
const swStatus = $('sw-status');
const newsList = $('news-list');
const tipsList = $('tips-list');
const newsTime = $('news-time');
const tipsTime = $('tips-time');
const refreshBtn = $('refresh-btn');
const installBtn = $('install-btn');

function updateNetStatus() {
  const online = navigator.onLine;
  netStatus.textContent = online ? 'Вы онлайн' : 'Вы офлайн';
  netStatus.className = 'badge ' + (online ? 'badge-online' : 'badge-offline');
}
window.addEventListener('online', updateNetStatus);
window.addEventListener('offline', updateNetStatus);
updateNetStatus();

/* ---------- Регистрация Service Worker и статус ---------- */
function setSwStatus(text) {
  swStatus.textContent = 'Service Worker: ' + text;
}

function trackWorker(worker, scope) {
  const show = () => setSwStatus(`${worker.state} (scope: ${scope})`);
  show();
  worker.addEventListener('statechange', show);
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      console.log('SW зарегистрирован, scope:', reg.scope);
      const worker = reg.installing || reg.waiting || reg.active;
      if (worker) trackWorker(worker, reg.scope);
    } catch (err) {
      console.error('Ошибка регистрации SW:', err);
      setSwStatus('ошибка регистрации - ' + err.message);
    }
  });
} else {
  setSwStatus('не поддерживается этим браузером');
}

/* ---------- Отрисовка списков ---------- */
function renderList(ul, items, withTag) {
  ul.replaceChildren();
  if (!items.length) {
    const li = document.createElement('li');
    li.textContent = 'Нет данных';
    ul.append(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');

    const title = document.createElement('div');
    title.className = 'item-title';
    title.textContent = item.title;
    if (withTag && item.category) {
      const tag = document.createElement('span');
      tag.className = 'item-tag';
      tag.textContent = item.category;
      title.append(tag);
    }

    const text = document.createElement('p');
    text.className = 'item-text';
    text.textContent = item.summary || item.text || '';

    li.append(title, text);
    ul.append(li);
  }
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString('ru-RU');
}

/* ---------- Загрузка данных ---------- */
async function loadNews() {
  const t0 = performance.now();
  try {
    const res = await fetch('/api/news');
    const data = await res.json();
    const ms = Math.round(performance.now() - t0);
    if (!res.ok || data.offline) {
      renderList(newsList, []);
      newsTime.innerHTML = '<span class="error">Нет данных: сервер недоступен, кэш пуст</span>';
      return;
    }
    renderList(newsList, data.items, true);
    newsTime.textContent = `Время ответа сервера: ${formatTime(data.serverTime)} (получено за ${ms} мс)`;
  } catch (err) {
    renderList(newsList, []);
    newsTime.textContent = 'Ошибка загрузки новостей: ' + err.message;
  }
}

async function loadTips() {
  const t0 = performance.now();
  try {
    const res = await fetch('/api/tips');
    const data = await res.json();
    const ms = Math.round(performance.now() - t0);
    if (!res.ok || data.offline) {
      renderList(tipsList, []);
      tipsTime.innerHTML = '<span class="error">Нет данных: сервер недоступен, кэш пуст</span>';
      return;
    }
    renderList(tipsList, data.items, false);
    tipsTime.textContent = `Обновлено на сервере: ${formatTime(data.updatedAt)} (получено за ${ms} мс)`;
  } catch (err) {
    renderList(tipsList, []);
    tipsTime.textContent = 'Ошибка загрузки советов: ' + err.message;
  }
}

async function loadAll() {
  refreshBtn.disabled = true;
  await Promise.all([loadNews(), loadTips()]);
  refreshBtn.disabled = false;
}

refreshBtn.addEventListener('click', loadAll);
loadAll();

/* ---------- Кнопка установки PWA ---------- */
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // отключаем стандартный баннер
  deferredPrompt = e;
  installBtn.hidden = false;
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  console.log('Результат установки:', outcome);
  deferredPrompt = null;
  installBtn.hidden = true;
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  installBtn.hidden = true;
  console.log('PWA установлено');
});
