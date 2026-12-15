const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data', 'tasks.json');

function readTasks() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    return [];
  }
}

function writeTasks(tasks) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2), 'utf8');
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/tasks', (req, res) => {
  res.json(readTasks());
});

app.post('/api/tasks', (req, res) => {
  const { id, title, priority, done, updatedAt } = req.body;
  if (!id || !title) {
    return res.status(400).json({ error: 'id и title обязательны' });
  }
  const tasks = readTasks();
  const existing = tasks.find((t) => t.id === id);
  if (existing) {
    return res.status(200).json(existing);
  }
  const task = { id, title, priority, done: !!done, updatedAt };
  tasks.push(task);
  writeTasks(tasks);
  res.status(201).json(task);
});

app.patch('/api/tasks/:id', (req, res) => {
  const tasks = readTasks();
  const task = tasks.find((t) => t.id === req.params.id);
  if (!task) {
    return res.status(404).json({ error: 'Задача не найдена' });
  }
  const { title, done, priority, updatedAt } = req.body;
  if (title !== undefined) task.title = title;
  if (done !== undefined) task.done = done;
  if (priority !== undefined) task.priority = priority;
  if (updatedAt !== undefined) task.updatedAt = updatedAt;
  writeTasks(tasks);
  res.json(task);
});

app.delete('/api/tasks/:id', (req, res) => {
  const tasks = readTasks();
  const filtered = tasks.filter((t) => t.id !== req.params.id);
  if (filtered.length !== tasks.length) {
    writeTasks(filtered);
  }
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});
