# Практическая работа №4.6 - PWA, веб-манифест, Service Worker и стратегии кэширования

Приложение **DevPulse** - технический дайджест (новости + советы), работающий офлайн.

## Запуск

```bash
npm install
npm start          # http://localhost:3000
# или npm run dev  # через nodemon
```

Иконки уже лежат в `public/icons/`. При необходимости их можно пересоздать: `npm run icons`.

## Структура

```
server.js                  Express: статика public/ + /api/news + /api/tips (задержка 700 мс)
public/
  index.html               главная страница
  offline.html             резервная страница
  manifest.webmanifest     веб-манифест
  sw.js                    Service Worker (в корне public/)
  styles.css, app.js       стили и клиентская логика
  icons/                   icon-192.png, icon-512.png
scripts/generate-icons.js  генерация иконок
```

## Стратегии кэширования

| Ресурс | Стратегия | Кэш |
|---|---|---|
| Навигация (HTML) | сеть -> кэш -> `/offline.html` | runtime |
| `/api/news` | Network-First, при пустом кэше 503 JSON `{offline:true,items:[]}` | runtime |
| `/api/tips` | Stale-While-Revalidate (фон через `event.waitUntil`) | runtime |
| CSS, JS, иконки, шрифты | Cache-First | static |

В `fetch` игнорируются не-GET запросы, схемы кроме http/https и чужие домены. В кэш кладутся только ответы с `response.ok`.

## Проверка версионирования

1. Открыть DevTools -> Application -> Cache Storage: есть `static-v1` и `runtime-v1`.
2. В `public/sw.js` сменить `CACHE_VERSION` на `'v2'`, обновить страницу.
3. `static-v1` и `runtime-v1` удалены в `activate`, остались `static-v2` и `runtime-v2`.

> Важно: `app.js` и `styles.css` отдаются по Cache-First, поэтому после их изменения нужно повышать `CACHE_VERSION`.
