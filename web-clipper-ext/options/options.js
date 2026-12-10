import { getSettings, saveSettings } from '../utils/storage.js';

const form = document.getElementById('form');
const colorEl = document.getElementById('badgeColor');
const maxEl = document.getElementById('maxItems');
const autoEl = document.getElementById('autoMarkRead');
const statusEl = document.getElementById('status');

async function load() {
  const s = await getSettings();
  colorEl.value = s.badgeColor;
  maxEl.value = s.maxItems;
  autoEl.checked = s.autoMarkRead;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.className = isError ? 'error' : '';
  setTimeout(() => { statusEl.textContent = ''; }, 2500);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const maxItems = Number(maxEl.value);
  if (!Number.isInteger(maxItems) || maxItems < 10 || maxItems > 200) {
    setStatus('Лимит должен быть целым числом от 10 до 200', true);
    return;
  }

  await saveSettings({
    badgeColor: colorEl.value,
    maxItems,
    autoMarkRead: autoEl.checked
  });
  setStatus('Сохранено');
});

load();
