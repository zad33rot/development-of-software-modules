import { getOutbox, removeOp, updateOp, getAllTasks, putTask } from './db.js';

let isSyncing = false;

async function sendOperationToServer(op) {
  let res;
  try {
    if (op.type === 'CREATE') {
      const { id, title, priority, done, updatedAt } = op.payload;
      res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, title, priority, done, updatedAt }),
      });
    } else if (op.type === 'UPDATE') {
      const { title, priority, done, updatedAt } = op.payload;
      res = await fetch(`/api/tasks/${op.taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, priority, done, updatedAt }),
      });
    } else if (op.type === 'DELETE') {
      res = await fetch(`/api/tasks/${op.taskId}`, { method: 'DELETE' });
    } else {
      return 'logic';
    }
  } catch (e) {
    return 'network';
  }

  if (res.ok) return 'ok';
  if (res.status >= 500) return 'network';
  return 'logic';
}

async function markSynced(op) {
  if (op.type === 'DELETE') return;
  const queue = await getOutbox();
  if (queue.some((o) => o.taskId === op.taskId)) return;
  const tasks = await getAllTasks();
  const task = tasks.find((t) => t.id === op.taskId);
  if (task) {
    task.syncStatus = 'synced';
    await putTask(task);
  }
}

export async function syncOutbox(onProgress) {
  if (isSyncing || !navigator.onLine) return { skipped: true };
  isSyncing = true;

  let sent = 0;
  let errors = 0;
  let stopped = false;

  try {
    while (true) {
      const queue = await getOutbox();
      if (queue.length === 0) break;

      const op = queue[0];
      const result = await sendOperationToServer(op);

      if (result === 'network') {
        op.retries = (op.retries || 0) + 1;
        op.lastAttempt = Date.now();
        await updateOp(op);
        stopped = true;
        break;
      }

      if (result === 'logic') {
        errors++;
      } else {
        sent++;
      }
      await removeOp(op.opId);
      if (result === 'ok') await markSynced(op);
      if (onProgress) await onProgress();
    }
  } finally {
    isSyncing = false;
  }

  return { skipped: false, sent, errors, stopped };
}
