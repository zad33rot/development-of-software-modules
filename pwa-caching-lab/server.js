const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const news = [
  { id: 1, title: 'Вышел Node.js 22 LTS', category: 'Backend', summary: 'Платформа получила статус LTS: обновлённый V8, встроенный test runner и улучшенная работа с ESM.' },
  { id: 2, title: 'Что нового в CSS: container queries и :has()', category: 'Frontend', summary: 'Адаптивные компоненты теперь можно строить без медиазапросов по ширине окна.' },
  { id: 3, title: 'PWA на iOS: чего ждать от Safari', category: 'PWA', summary: 'Safari улучшает поддержку Web Push и установки веб-приложений на домашний экран.' },
  { id: 4, title: 'TypeScript 5: декораторы и const-параметры типов', category: 'Языки', summary: 'Разбираем основные нововведения и как они влияют на повседневный код.' },
  { id: 5, title: 'Основы Docker для начинающих разработчиков', category: 'DevOps', summary: 'Образы, контейнеры и docker-compose: минимум, чтобы запустить свой проект.' },
  { id: 6, title: 'Как читать DevTools: вкладка Application', category: 'Инструменты', summary: 'Manifest, Service Workers, Cache Storage - где что искать при отладке PWA.' },
  { id: 7, title: 'Git: rebase или merge?', category: 'Git', summary: 'Сравниваем подходы к слиянию веток и историю коммитов, которую они оставляют.' }
];

const tips = [
  { id: 1, title: 'Версионируйте кэш', text: 'Меняйте CACHE_VERSION при каждом изменении App Shell, иначе пользователи увидят старые файлы.' },
  { id: 2, title: 'Клонируйте Response', text: 'Тело ответа читается один раз: в cache.put() передавайте response.clone().' },
  { id: 3, title: 'Кладите sw.js в корень', text: 'Scope Service Worker ограничен папкой, где лежит файл sw.js.' },
  { id: 4, title: 'Не кэшируйте ошибки', text: 'Перед cache.put() проверяйте response.ok, чтобы не сохранить 404 или 500.' },
  { id: 5, title: 'Тестируйте офлайн', text: 'DevTools -> Network -> Offline помогает быстро проверить работу без сети.' }
];

app.get('/api/news', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ serverTime: new Date().toISOString(), items: news });
});

app.get('/api/tips', (req, res) => {
  setTimeout(() => {
    res.set('Cache-Control', 'no-store');
    res.json({ updatedAt: new Date().toISOString(), items: tips });
  }, 700);
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});
