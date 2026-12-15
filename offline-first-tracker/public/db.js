const DB_NAME = 'offline-tracker-db';
const DB_VERSION = 1;

export function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('tasks')) {
        db.createObjectStore('tasks', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'opId', autoIncrement: true });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function runStore(storeName, mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = action(store);

    let result;
    req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || req.error);
  });
}

export function getAllTasks() {
  return runStore('tasks', 'readonly', (store) => store.getAll());
}

export function putTask(task) {
  return runStore('tasks', 'readwrite', (store) => store.put(task));
}

export function deleteTaskLocal(id) {
  return runStore('tasks', 'readwrite', (store) => store.delete(id));
}

export async function replaceAllSyncedTasks(serverTasks) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['tasks', 'outbox'], 'readwrite');
    const tasksStore = tx.objectStore('tasks');
    const outboxStore = tx.objectStore('outbox');

    const localReq = tasksStore.getAll();
    const outboxReq = outboxStore.getAll();

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);

    let localTasks;
    let ops;
    const proceed = () => {
      if (!localTasks || !ops) return;
      const pendingIds = new Set(ops.map((op) => op.taskId));

      const serverIds = new Set(serverTasks.map((t) => t.id));
      for (const t of localTasks) {
        if (t.syncStatus === 'synced' && !serverIds.has(t.id) && !pendingIds.has(t.id)) {
          tasksStore.delete(t.id);
        }
      }
      for (const t of serverTasks) {
        if (!pendingIds.has(t.id)) {
          tasksStore.put({ ...t, syncStatus: 'synced' });
        }
      }
    };

    localReq.onsuccess = () => { localTasks = localReq.result; proceed(); };
    outboxReq.onsuccess = () => { ops = outboxReq.result; proceed(); };
  });
}

// ---------- Хранилище outbox ----------
export function enqueueOp(op) {
  return runStore('outbox', 'readwrite', (store) => store.add(op));
}

export function getOutbox() {
  return runStore('outbox', 'readonly', (store) => store.getAll()); // порядок по opId (FIFO)
}

export function removeOp(opId) {
  return runStore('outbox', 'readwrite', (store) => store.delete(opId));
}

export function updateOp(op) {
  return runStore('outbox', 'readwrite', (store) => store.put(op));
}
