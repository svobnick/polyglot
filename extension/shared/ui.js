// Result rendering shared by the in-page bubble (content script) and the toolbar popup.
// Classic script: defines globalThis.PolyUI.
(() => {
  if (globalThis.PolyUI) return;

  const CSS = `
    :host, .pg-root {
      --pg-bg: #ffffff;
      --pg-fg: #1c1f23;
      --pg-muted: #6b7280;
      --pg-line: #e6e8eb;
      --pg-soft: #f4f5f7;
      --pg-accent: #0f766e;
      --pg-accent-soft: #e6f4f2;
      --pg-danger: #b42318;
      --pg-shadow: 0 8px 28px rgba(15, 23, 42, .16), 0 1px 3px rgba(15, 23, 42, .10);
      font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: var(--pg-fg);
    }
    @media (prefers-color-scheme: dark) {
      :host, .pg-root {
        --pg-bg: #1f2226;
        --pg-fg: #e8eaed;
        --pg-muted: #9aa0a6;
        --pg-line: #33373d;
        --pg-soft: #2a2e33;
        --pg-accent: #4fd1c0;
        --pg-accent-soft: #1d3a37;
        --pg-danger: #f97066;
        --pg-shadow: 0 8px 28px rgba(0, 0, 0, .5), 0 1px 3px rgba(0, 0, 0, .4);
      }
    }
    * { box-sizing: border-box; }
    button { font: inherit; color: inherit; }

    .pg-results { display: flex; flex-direction: column; }
    .pg-row { padding: 10px 14px; border-top: 1px solid var(--pg-line); }
    .pg-row:first-child { border-top: 0; }
    .pg-row-head { display: flex; align-items: center; gap: 6px; margin-bottom: 2px; }
    .pg-lang { font-size: 12px; font-weight: 600; color: var(--pg-accent); flex: 1; min-width: 0;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pg-text { white-space: pre-wrap; word-wrap: break-word; user-select: text; }
    .pg-alts { margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px; }
    .pg-alt { font-size: 12px; padding: 1px 7px; border-radius: 10px; background: var(--pg-soft); color: var(--pg-muted); }
    .pg-icon-btn { border: 0; background: transparent; width: 24px; height: 24px; border-radius: 6px;
      display: inline-grid; place-items: center; cursor: pointer; color: var(--pg-muted); padding: 0; }
    .pg-icon-btn:hover { background: var(--pg-soft); color: var(--pg-fg); }
    .pg-icon-btn svg { width: 15px; height: 15px; }
    .pg-icon-btn.pg-done { color: var(--pg-accent); }

    .pg-skel { height: 12px; border-radius: 4px; background: var(--pg-soft); margin-top: 6px;
      animation: pg-pulse 1.2s ease-in-out infinite; }
    .pg-skel.short { width: 55%; }
    @keyframes pg-pulse { 50% { opacity: .45; } }

    .pg-error { padding: 12px 14px; }
    .pg-error-title { color: var(--pg-danger); font-weight: 600; }
    .pg-error-hint { color: var(--pg-muted); margin-top: 4px; font-size: 13px; }
    .pg-link-btn { margin-top: 8px; border: 1px solid var(--pg-line); background: var(--pg-bg);
      border-radius: 6px; padding: 4px 10px; cursor: pointer; }
    .pg-link-btn:hover { border-color: var(--pg-accent); color: var(--pg-accent); }
  `;

  const ICONS = {
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>',
    speak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    translate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h9M8.5 3v2M6 5c.8 3.4 3 6 6 7.5M11 5c-.8 3.6-3.3 6.6-7 8"/><path d="M13 21l4-9 4 9M14.5 18h5"/></svg>',
  };

  // Language names follow the language of the extension's own messages, not the browser's.
  const uiLocale = (() => {
    try {
      return chrome.i18n.getMessage('locale') || 'en';
    } catch {
      return 'en';
    }
  })();

  function langName(code) {
    if (!code) return '';
    try {
      const n = new Intl.DisplayNames([uiLocale], { type: 'language' }).of(code);
      return n ? n.charAt(0).toUpperCase() + n.slice(1) : code;
    } catch {
      return code;
    }
  }

  const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

  // Fill [data-i18n] text and [data-i18n-<attr>] attributes from _locales.
  function localize(root = document) {
    for (const n of root.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
    for (const attr of ['placeholder', 'title', 'aria-label']) {
      const key = `i18n${attr.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())}`;
      for (const n of root.querySelectorAll(`[data-i18n-${attr}]`)) n.setAttribute(attr, t(n.dataset[key]));
    }
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function iconButton(name, title, onClick) {
    const b = el('button', 'pg-icon-btn');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = ICONS[name];
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(b);
    });
    return b;
  }

  function speak(text, lang) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      speechSynthesis.speak(u);
    } catch {
      /* no TTS available */
    }
  }

  async function copy(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    btn.innerHTML = ICONS.check;
    btn.classList.add('pg-done');
    setTimeout(() => {
      btn.innerHTML = ICONS.copy;
      btn.classList.remove('pg-done');
    }, 1200);
  }

  function renderLoading(container, codes) {
    container.replaceChildren();
    const list = el('div', 'pg-results');
    for (const code of codes) {
      const row = el('div', 'pg-row');
      const head = el('div', 'pg-row-head');
      head.append(el('span', 'pg-lang', langName(code)));
      row.append(head, el('div', 'pg-skel'), el('div', 'pg-skel short'));
      list.append(row);
    }
    container.append(list);
  }

  function renderResult(container, result) {
    container.replaceChildren();
    const list = el('div', 'pg-results');
    for (const item of result.items) {
      const row = el('div', 'pg-row');
      row.lang = item.code;
      const head = el('div', 'pg-row-head');
      head.append(
        el('span', 'pg-lang', langName(item.code)),
        iconButton('speak', t('speak'), () => speak(item.text, item.code)),
        iconButton('copy', t('copy'), (b) => copy(item.text, b)),
      );
      row.append(head, el('div', 'pg-text', item.text || '—'));
      if (item.alts?.length) {
        const alts = el('div', 'pg-alts');
        for (const a of item.alts) alts.append(el('span', 'pg-alt', a));
        row.append(alts);
      }
      list.append(row);
    }
    container.append(list);
  }

  function renderError(container, res, onSetup) {
    container.replaceChildren();
    const box = el('div', 'pg-error');
    box.append(el('div', 'pg-error-title', res.error || t('errTranslation')));
    if (res.hint) box.append(el('div', 'pg-error-hint', res.hint));
    if (res.needsSetup && onSetup) {
      const b = el('button', 'pg-link-btn', t('openSettings'));
      b.type = 'button';
      b.addEventListener('click', onSetup);
      box.append(b);
    }
    container.append(box);
  }

  globalThis.PolyUI = { CSS, ICONS, t, localize, langName, renderLoading, renderResult, renderError, iconButton };
})();
