import {
  getAllTasks, putTask, deleteTaskLocal, replaceAllSyncedTasks, enqueueOp, getOutbox,
} from './db.js';
import { syncOutbox } from './sync.js';

const netStatusEl = document.getElementById('net-status');
const queueCountEl = document.getElementById('queue-count');
const syncBtn = document.getElementById('sync-btn');
const form = document.getElementById('task-form');
const titleInput = document.getElementById('task-title');
const prioritySelect = document.getElementById('task-priority');
const listEl = document.getElementById('task-list');
const logEl = document.getElementById('log');

const PRIORITY_LABELS = { low: 'Низкий', medium: 'Средний', high: 'Высокий' };

function addLog(text) {
  const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const li = document.createElement('li');
  li.textContent = `${time} - ${text}`;
  logEl.prepend(li);
  while (logEl.children.length > 10) logEl.removeChild(logEl.lastChild);
}

function updateNetStatus() {
  const online = navigator.onLine;
  netStatusEl.textContent = online ? 'Онлайн' : 'Офлайн';
  netStatusEl.className = 'net ' + (online ? 'online' : 'offline');
}

async function render() {
  updateNetStatus();
  const tasks = await getAllTasks();
  const outbox = await getOutbox();
  queueCountEl.textContent = outbox.length;

  tasks.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  listEl.innerHTML = '';

  for (const task of tasks) {
    const li = document.createElement('li');
    if (task.done) li.classList.add('done');

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.done;
    checkbox.addEventListener('change', () => toggleTask(task.id));

    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = task.title;

    const priority = document.createElement('span');
    priority.className = 'priority';
    priority.textContent = PRIORITY_LABELS[task.priority] || task.priority;

    const badge = document.createElement('span');
    const pending = task.syncStatus === 'pending';
    badge.className = 'badge ' + (pending ? 'pending' : 'synced');
    badge.textContent = pending ? 'Ожидает отправки' : 'Синхронизировано';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = 'Удалить';
    delBtn.addEventListener('click', () => removeTask(task.id));

    li.append(checkbox, title, priority, badge, delBtn);
    listEl.appendChild(li);
  }
}

// ---------- Синхронизация ----------
async function pullFromServer() {
  try {
    const res = await fetch('/api/tasks');
    if (!res.ok) return;
    const serverTasks = await res.json();
    await replaceAllSyncedTasks(serverTasks);
  } catch (e) {
    // сервер недоступен - остаёмся на локальных данных
  }
}

async function runSync() {
  const result = await syncOutbox(render);
  if (result.skipped) return;

  if (result.sent > 0 || result.errors > 0) {
    addLog(`Отправлено операций: ${result.sent}, ошибок: ${result.errors}`);
  }
  if (result.stopped) {
    addLog('Сервер недоступен: оставшиеся операции ждут в очереди');
  } else {
    await pullFromServer();
  }
  await render();
}

function afterAction() {
  if (navigator.onLine) runSync();
}

function logQueued(type) {
  const prefix = navigator.onLine ? 'Онлайн' : 'Офлайн';
  addLog(`${prefix}: операция ${type} добавлена в очередь`);
}

// ---------- Действия пользователя ----------
async function createTask(title, priority) {
  const task = {
    id: crypto.randomUUID(),
    title,
    priority,
    done: false,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };
  await putTask(task);
  await enqueueOp({ type: 'CREATE', taskId: task.id, payload: task, createdAt: Date.now(), retries: 0 });
  logQueued('CREATE');
  await render();
  afterAction();
}

async function toggleTask(id) {
  const tasks = await getAllTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  task.done = !task.done;
  task.updatedAt = new Date().toISOString();
  task.syncStatus = 'pending';
  await putTask(task);
  await enqueueOp({ type: 'UPDATE', taskId: id, payload: task, createdAt: Date.now(), retries: 0 });
  logQueued('UPDATE');
  await render();
  afterAction();
}

async function removeTask(id) {
  await deleteTaskLocal(id);
  await enqueueOp({ type: 'DELETE', taskId: id, payload: null, createdAt: Date.now(), retries: 0 });
  logQueued('DELETE');
  await render();
  afterAction();
}

// ---------- События ----------
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  if (!title) return;
  createTask(title, prioritySelect.value);
  form.reset();
  prioritySelect.value = 'medium';
});

syncBtn.addEventListener('click', () => {
  if (!navigator.onLine) {
    addLog('Офлайн: синхронизация невозможна');
    return;
  }
  runSync();
});

window.addEventListener('online', () => {
  addLog('Сеть восстановлена');
  render();
  runSync();
});

window.addEventListener('offline', () => {
  addLog('Сеть пропала: работаем офлайн');
  render();
});

// ---------- Старт ----------
async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.error('SW:', e));
  }
  await render(); // сразу показываем локальные данные
  if (navigator.onLine) await runSync();
}

init();
