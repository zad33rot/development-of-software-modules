// Page Lens: content script (isolated world).
(() => {
  'use strict';

  if (window.__pageLensLoaded) return;
  window.__pageLensLoaded = true;

  const HOST_ID = 'page-lens-host';
  const STYLE_ID = 'page-lens-highlight-style';
  const WORDS_PER_MINUTE = 200;

  const state = { widgetVisible: true, collapsed: false, headings: false, images: false };
  const ui = {};


  function isMissingAlt(img) {
    const alt = img.getAttribute('alt');
    return alt === null || alt.trim() === '';
  }

  function collectPageStats() {
    const host = document.getElementById(HOST_ID);
    const prevDisplay = host ? host.style.display : '';
    if (host) host.style.display = 'none';
    const text = document.body ? document.body.innerText : '';
    if (host) host.style.display = prevDisplay;

    const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const wordCount = words.length;
    const readingTimeMin = Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));

    const headingsCount = document.querySelectorAll('h1, h2, h3').length;

    const links = document.querySelectorAll('a[href]');
    let externalLinksCount = 0;
    links.forEach((a) => {
      try {
        const url = new URL(a.href, location.href);
        const isWeb = url.protocol === 'http:' || url.protocol === 'https:';
        if (isWeb && url.hostname !== location.hostname) externalLinksCount++;
      } catch (_) { }
    });

    const imagesWithoutAlt = Array.from(document.images).filter(isMissingAlt).length;

    return {
      title: document.title,
      hostname: location.hostname,
      wordCount,
      readingTimeMin,
      headingsCount,
      linksCount: links.length,
      externalLinksCount,
      imagesWithoutAlt
    };
  }


  function ensureHighlightStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      [data-page-lens-h] { outline: 2px solid #2563eb !important; }
      [data-page-lens-i] { outline: 3px solid #dc2626 !important; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function applyHighlights() {
    ensureHighlightStyle();
    document.querySelectorAll('[data-page-lens-h]').forEach((el) => el.removeAttribute('data-page-lens-h'));
    document.querySelectorAll('[data-page-lens-i]').forEach((el) => el.removeAttribute('data-page-lens-i'));

    if (state.headings) {
      document.querySelectorAll('h1, h2, h3').forEach((el) => el.setAttribute('data-page-lens-h', ''));
    }
    if (state.images) {
      Array.from(document.images)
        .filter(isMissingAlt)
        .forEach((el) => el.setAttribute('data-page-lens-i', ''));
    }
  }

  function setHighlight(target, enabled) {
    if (target !== 'headings' && target !== 'images') return;
    state[target] = Boolean(enabled);
    applyHighlights();
    if (ui[target + 'Checkbox']) ui[target + 'Checkbox'].checked = state[target];
  }


  async function send(type, payload) {
    try {
      return await chrome.runtime.sendMessage({ type, payload });
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  }


  function h(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'text') node.textContent = value;
      else if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    children.forEach((c) => node.appendChild(c));
    return node;
  }

  const WIDGET_CSS = `
    :host {
      all: initial;
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      color: #1f1f1f;
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .panel {
      width: 280px;
      background: #ffffff;
      color: #1f1f1f;
      border: 1px solid #1f1f1f;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
      overflow: hidden;
    }
    .panel.collapsed { width: auto; }
    .header {
      display: flex; align-items: center; justify-content: space-between;
      gap: 12px; padding: 8px 12px; background: #1f1f1f; color: #ffffff;
    }
    .title { font-weight: 700; font-size: 13px; }
    .body { padding: 12px; }
    .section { margin-bottom: 12px; }
    .section-title { font-weight: 600; margin-bottom: 6px; font-size: 12px; color: #444; }
    .stats { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; margin: 0 0 8px; }
    .stats dt { color: #555; }
    .stats dd { margin: 0; font-weight: 600; text-align: right; }
    button {
      cursor: pointer; font: inherit; padding: 5px 10px;
      border: 1px solid #1f1f1f; border-radius: 6px; background: #ffffff; color: #1f1f1f;
    }
    button:hover { background: #eeeeee; }
    .header button { background: transparent; color: #ffffff; border-color: #ffffff; padding: 2px 8px; font-size: 12px; }
    .header button:hover { background: rgba(255,255,255,0.18); }
    label.toggle { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; cursor: pointer; }
    input[type="checkbox"] { margin: 0; width: 15px; height: 15px; }
    textarea {
      width: 100%; min-height: 64px; resize: vertical; padding: 6px;
      font: inherit; color: #1f1f1f; background: #ffffff;
      border: 1px solid #888; border-radius: 6px; margin-bottom: 6px;
    }
    .row { display: flex; align-items: center; gap: 8px; }
    .status { color: #15803d; font-size: 12px; }
    .status.error { color: #dc2626; }
  `;

  const STAT_ROWS = [
    ['wordCount', 'Слов'],
    ['readingTimeMin', 'Время чтения, мин'],
    ['headingsCount', 'Заголовки H1-H3'],
    ['externalLinksCount', 'Внешние ссылки'],
    ['imagesWithoutAlt', 'Картинки без alt']
  ];

  function renderStats() {
    const stats = collectPageStats();
    STAT_ROWS.forEach(([key]) => { ui.statValues[key].textContent = String(stats[key]); });
    return stats;
  }

  function setStatus(text, isError = false) {
    ui.status.textContent = text;
    ui.status.classList.toggle('error', isError);
    if (text) {
      clearTimeout(setStatus._t);
      setStatus._t = setTimeout(() => { ui.status.textContent = ''; }, 2500);
    }
  }

  function setCollapsed(collapsed) {
    state.collapsed = collapsed;
    ui.body.hidden = collapsed;
    ui.panel.classList.toggle('collapsed', collapsed);
    ui.collapseBtn.textContent = collapsed ? 'Развернуть' : 'Свернуть';
  }

  function setWidgetVisible(visible) {
    state.widgetVisible = visible;
    ui.host.style.display = visible ? '' : 'none';
  }

  function mountWidget() {
    if (document.getElementById(HOST_ID) || !document.body) return;

    const host = document.createElement('div');
    host.id = HOST_ID;
    document.body.appendChild(host);
    ui.host = host;

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = WIDGET_CSS;
    shadow.appendChild(style);

    ui.collapseBtn = h('button', { type: 'button', text: 'Свернуть', onclick: () => setCollapsed(!state.collapsed) });
    const header = h('div', { class: 'header' }, [h('span', { class: 'title', text: 'Page Lens' }), ui.collapseBtn]);

    ui.statValues = {};
    const dl = h('dl', { class: 'stats' });
    STAT_ROWS.forEach(([key, label]) => {
      ui.statValues[key] = h('dd', { text: '0' });
      dl.appendChild(h('dt', { text: label }));
      dl.appendChild(ui.statValues[key]);
    });
    const refreshBtn = h('button', {
      type: 'button',
      text: 'Обновить',
      onclick: () => { renderStats(); applyHighlights(); }
    });
    const statsSection = h('div', { class: 'section' }, [
      h('div', { class: 'section-title', text: 'Статистика страницы' }), dl, refreshBtn
    ]);

    ui.headingsCheckbox = h('input', { type: 'checkbox' });
    ui.headingsCheckbox.addEventListener('change', () => setHighlight('headings', ui.headingsCheckbox.checked));
    ui.imagesCheckbox = h('input', { type: 'checkbox' });
    ui.imagesCheckbox.addEventListener('change', () => setHighlight('images', ui.imagesCheckbox.checked));
    const highlightSection = h('div', { class: 'section' }, [
      h('div', { class: 'section-title', text: 'Подсветка на странице' }),
      h('label', { class: 'toggle' }, [ui.headingsCheckbox, h('span', { text: 'Подсветить заголовки (H1-H3)' })]),
      h('label', { class: 'toggle' }, [ui.imagesCheckbox, h('span', { text: 'Показать img без alt' })])
    ]);

    ui.noteTitle = h('div', { class: 'section-title', text: 'Заметка для ' + location.hostname });
    ui.textarea = h('textarea', { placeholder: 'Ваша заметка об этом сайте...' });
    ui.status = h('span', { class: 'status' });
    const saveBtn = h('button', { type: 'button', text: 'Сохранить', onclick: saveNote });
    const noteSection = h('div', { class: 'section' }, [
      ui.noteTitle, ui.textarea, h('div', { class: 'row' }, [saveBtn, ui.status])
    ]);
    noteSection.style.marginBottom = '0';

    ui.body = h('div', { class: 'body' }, [statsSection, highlightSection, noteSection]);
    ui.panel = h('div', { class: 'panel' }, [header, ui.body]);
    shadow.appendChild(ui.panel);

    renderStats();
    loadNote();
  }


  async function loadNote() {
    const res = await send('GET_DOMAIN_NOTE', { hostname: location.hostname });
    if (res && res.ok) ui.textarea.value = res.note;
  }

  async function saveNote() {
    const res = await send('SAVE_DOMAIN_NOTE', { hostname: location.hostname, note: ui.textarea.value });
    if (res && res.ok) {
      setStatus(res.deleted ? 'Заметка удалена' : 'Сохранено');
    } else {
      setStatus('Ошибка: обновите страницу (F5)', true);
    }
  }


  function currentState() {
    return { widgetVisible: state.widgetVisible, headings: state.headings, images: state.images };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') return false;
    const payload = message.payload || {};

    switch (message.type) {
      case 'GET_STATS':
        sendResponse({ ok: true, stats: collectPageStats(), state: currentState() });
        break;

      case 'TOGGLE_WIDGET':
        setWidgetVisible(!state.widgetVisible);
        sendResponse({ ok: true, state: currentState() });
        break;

      case 'SET_HIGHLIGHT':
        setHighlight(payload.target, payload.enabled);
        sendResponse({ ok: true, state: currentState() });
        break;

      case 'SYNC_NOTE':
        if (payload.hostname === location.hostname && ui.textarea) {
          ui.textarea.value = payload.note || '';
        }
        sendResponse({ ok: true });
        break;

      default:
        return false;
    }
    return false;
  });

  mountWidget();
})();
