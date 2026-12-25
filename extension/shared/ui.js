// Result rendering shared by the in-page bubble (content script) and the toolbar popup.
// Classic script: defines globalThis.PolyUI.
(() => {
  if (globalThis.PolyUI) return;

  // Quiet chrome, bookish content: translations are set like dictionary entries, and each one
  // carries its language code in a mono margin gutter.
  const CSS = `
    :host, .pg-root {
      --pg-bg: #ffffff;
      --pg-soft: #f5f5f3;
      --pg-fg: #1b1b1a;
      --pg-fg2: #55555a;
      --pg-muted: #8b8b90;
      --pg-line: rgba(27, 27, 26, .09);
      --pg-accent: #0c6b63;
      --pg-on-accent: #ffffff;
      --pg-ring: rgba(12, 107, 99, .14);
      --pg-danger: #b4321f;
      --pg-shadow: 0 12px 32px rgba(20, 20, 18, .10), 0 1px 2px rgba(20, 20, 18, .06);
      --pg-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      --pg-serif: "Iowan Old Style", Charter, Georgia, Cambria, "Times New Roman", serif;
      --pg-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      --pg-ease: cubic-bezier(.2, .7, .2, 1);
      font: 13px/1.45 var(--pg-sans);
      color: var(--pg-fg);
    }
    @media (prefers-color-scheme: dark) {
      :host, .pg-root {
        --pg-bg: #1d1d1f;
        --pg-soft: #262628;
        --pg-fg: #ececec;
        --pg-fg2: #b0b0b5;
        --pg-muted: #85858b;
        --pg-line: rgba(236, 236, 236, .10);
        --pg-accent: #6cbcb2;
        --pg-on-accent: #0f1e1c;
        --pg-ring: rgba(108, 188, 178, .2);
        --pg-danger: #e5806f;
        --pg-shadow: 0 12px 32px rgba(0, 0, 0, .36), 0 1px 2px rgba(0, 0, 0, .3);
      }
    }
    * { box-sizing: border-box; }
    button { font: inherit; color: inherit; }
    :focus-visible { outline: 2px solid var(--pg-accent); outline-offset: 1px; }

    .pg-results { display: flex; flex-direction: column; }
    .pg-row {
      display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; column-gap: 8px; align-items: baseline;
      padding: 12px 8px 12px 16px; border-top: 1px solid var(--pg-line);
    }
    .pg-row:first-child { border-top: 0; }
    .pg-code {
      font: 11px/22px var(--pg-mono); color: var(--pg-muted); cursor: default;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .pg-entry { min-width: 0; }
    .pg-text {
      font: 15px/22px var(--pg-serif); color: var(--pg-fg);
      white-space: pre-wrap; overflow-wrap: anywhere; user-select: text;
    }
    .pg-alts { margin-top: 4px; font: 13px/20px var(--pg-serif); color: var(--pg-fg2); user-select: text; }
    .pg-alts span + span::before { content: " · "; color: var(--pg-muted); }
    .pg-roman { margin-top: 2px; font-size: 13px; line-height: 20px; color: var(--pg-muted); user-select: text; }
    .pg-orig .pg-text { color: var(--pg-fg2); }
    .pg-clamp .pg-text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .pg-pick { position: relative; display: inline-flex; align-items: center; gap: 2px; max-width: 100%;
      color: var(--pg-fg2); border-radius: 4px; transition: color .12s var(--pg-ease); }
    .pg-pick svg { flex: none; width: 10px; height: 10px; }
    .pg-pick:hover, .pg-pick:focus-within { color: var(--pg-accent); }
    .pg-pick select { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; font-size: 13px; }
    .pg-actions { display: flex; gap: 0; align-self: start; }
    .pg-actions .pg-icon-btn { color: var(--pg-muted); opacity: .6; }
    .pg-row:hover .pg-actions .pg-icon-btn, .pg-actions .pg-icon-btn:focus-visible { opacity: 1; }

    .pg-icon-btn {
      border: 0; background: transparent; width: 24px; height: 24px; border-radius: 6px; padding: 0;
      display: inline-grid; place-items: center; cursor: pointer; color: var(--pg-fg2);
      transition: background-color .12s var(--pg-ease), color .12s var(--pg-ease), opacity .12s var(--pg-ease);
    }
    .pg-icon-btn:hover { background: var(--pg-soft); color: var(--pg-fg); }
    .pg-icon-btn:disabled { opacity: .3; cursor: default; background: transparent; }
    .pg-icon-btn svg { width: 16px; height: 16px; }
    .pg-icon-btn.pg-done, .pg-actions .pg-icon-btn.pg-done { color: var(--pg-accent); opacity: 1; }

    .pg-skel { height: 12px; border-radius: 4px; background: var(--pg-soft); margin-top: 5px;
      animation: pg-pulse 1.4s ease-in-out infinite; }
    .pg-skel.short { width: 55%; margin-top: 8px; }
    @keyframes pg-pulse { 50% { opacity: .5; } }

    .pg-error { padding: 12px 16px 16px; }
    .pg-error-title { color: var(--pg-danger); font-weight: 500; }
    .pg-error-hint { color: var(--pg-fg2); margin-top: 4px; }
    .pg-link-btn {
      margin-top: 12px; height: 28px; padding: 0 12px; border-radius: 8px; cursor: pointer;
      border: 1px solid var(--pg-line); background: var(--pg-bg); font-weight: 500;
      transition: background-color .12s var(--pg-ease);
    }
    .pg-link-btn:hover { background: var(--pg-soft); }
  `;

  const svg = (paths) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

  // Lucide icons, one size and stroke everywhere.
  const ICONS = {
    copy: svg('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    speak: svg('<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6a1.4 1.4 0 0 1-1 .4H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>'),
    gear: svg('<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>'),
    close: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    edit: svg('<path d="M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5z"/><path d="m15 5 4 4"/>'),
    chevron: svg('<path d="m6 9 6 6 6-6"/>'),
    up: svg('<path d="m18 15-6-6-6 6"/>'),
    down: svg('<path d="m6 9 6 6 6-6"/>'),
    // Two overlapping speech bubbles, the extension's own mark: many languages, not one pair.
    bubbles: svg('<path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>'),
  };

  // Languages offered in the settings and in the source language picker.
  const LANGUAGE_CODES = [
    'en', 'ru', 'uk', 'be', 'de', 'fr', 'es', 'it', 'pt', 'pt-BR', 'pl', 'cs', 'sk', 'nl', 'sv', 'nb',
    'da', 'fi', 'is', 'et', 'lv', 'lt', 'hu', 'ro', 'bg', 'sr', 'hr', 'bs', 'sl', 'mk', 'sq', 'el',
    'tr', 'az', 'ka', 'hy', 'kk', 'uz', 'ky', 'tg', 'tk', 'mn', 'he', 'ar', 'fa', 'ur', 'hi', 'bn',
    'pa', 'gu', 'mr', 'ta', 'te', 'kn', 'ml', 'si', 'ne', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'vi',
    'th', 'lo', 'km', 'my', 'id', 'ms', 'tl', 'sw', 'am', 'af', 'zu', 'ca', 'eu', 'gl', 'ga', 'cy',
    'la', 'eo', 'yi',
  ];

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

  const base = (code) => String(code || '').toLowerCase().split(/[-_]/)[0];

  // Reading aloud needs a voice for the language: the system's own, or Chrome's online ones.
  // undefined: the voice list has not loaded yet; null: there is no voice for this language.
  function voiceFor(code) {
    let list = [];
    try {
      list = speechSynthesis.getVoices();
    } catch {
      return null;
    }
    if (!list.length) return undefined;
    const lc = String(code).toLowerCase();
    return list.find((v) => v.lang.toLowerCase() === lc) || list.find((v) => base(v.lang) === base(code)) || null;
  }
  try {
    speechSynthesis.getVoices(); // starts loading the list
  } catch {
    /* no TTS available */
  }

  function speak(text, lang) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const voice = voiceFor(lang);
      if (voice) u.voice = voice;
      speechSynthesis.speak(u);
    } catch {
      /* no TTS available */
    }
  }

  function speakButton(text, code) {
    return voiceFor(code) === null ? null : iconButton('speak', t('speak'), () => speak(text, code));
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

  // The language code in the margin, with the full name on hover.
  function codeCell(code) {
    const c = el('span', 'pg-code', code);
    c.title = langName(code);
    return c;
  }

  function renderLoading(container, codes) {
    container.replaceChildren();
    const list = el('div', 'pg-results');
    for (const code of codes) {
      const row = el('div', 'pg-row');
      const entry = el('div', 'pg-entry');
      entry.append(el('div', 'pg-skel'), el('div', 'pg-skel short'));
      row.append(codeCell(code), entry, el('div', 'pg-actions'));
      list.append(row);
    }
    container.append(list);
  }

  function entryCell(code, text, alts, roman) {
    const entry = el('div', 'pg-entry');
    if (code) entry.lang = code;
    entry.append(el('div', 'pg-text', text || '—'));
    if (roman) entry.append(el('div', 'pg-roman', roman));
    if (alts?.length) {
      const box = el('div', 'pg-alts');
      for (const a of alts) box.append(el('span', null, a));
      entry.append(box);
    }
    return entry;
  }

  // The source language in the margin, as a picker: the model may guess it wrong.
  function sourcePicker(code, onSource) {
    const pick = el('label', 'pg-code pg-pick');
    pick.title = t('sourceLangPick', code ? langName(code) : '?');
    const label = el('span', null, code || '?');
    pick.append(label);
    pick.insertAdjacentHTML('beforeend', ICONS.chevron);
    const select = document.createElement('select');
    select.setAttribute('aria-label', pick.title);
    const codes = LANGUAGE_CODES.includes(code) || !code ? LANGUAGE_CODES : [code, ...LANGUAGE_CODES];
    const options = codes.map((c) => ({ c, n: langName(c) })).sort((a, b) => a.n.localeCompare(b.n));
    if (!code) select.append(new Option('?', '', true, true));
    for (const { c, n } of options) select.append(new Option(`${n} (${c})`, c, false, c === code));
    select.addEventListener('change', () => select.value && onSource(select.value));
    pick.append(select);
    return pick;
  }

  // opts: onSource(code) re-translates from another source language, onEdit() returns to the
  // input, clamp shortens a long original to two lines.
  function renderResult(container, result, opts = {}) {
    container.replaceChildren();
    const list = el('div', 'pg-results');

    const orig = result.original;
    if (orig?.text) {
      const row = el('div', `pg-row pg-orig${opts.clamp ? ' pg-clamp' : ''}`);
      const code = opts.onSource ? sourcePicker(result.source, opts.onSource) : codeCell(result.source || '?');
      const actions = el('div', 'pg-actions');
      const say = result.source && speakButton(orig.text, result.source);
      if (say) actions.append(say);
      if (opts.onEdit) actions.append(iconButton('edit', t('editText'), opts.onEdit));
      row.append(code, entryCell(result.source, orig.text, null, orig.roman), actions);
      list.append(row);
    }

    for (const item of result.items) {
      const row = el('div', 'pg-row');
      const actions = el('div', 'pg-actions');
      const say = speakButton(item.text, item.code);
      if (say) actions.append(say);
      actions.append(iconButton('copy', t('copy'), (b) => copy(item.text, b)));
      row.append(codeCell(item.code), entryCell(item.code, item.text, item.alts, item.roman), actions);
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

  // Uncaught errors of the extension's own code go to the worker to be reported. This script also
  // runs inside web pages, whose errors are not ours: only what points into the extension is sent.
  function watchErrors() {
    const own = chrome.runtime.getURL('');
    const area = location.protocol === 'chrome-extension:' ? location.pathname.slice(1).replace('.html', '') : 'bubble';
    const pass = (error, file) => {
      if (!`${file || ''}\n${error?.stack || ''}`.includes(own)) return;
      const { name, message = String(error), stack } = error || {};
      // After a reload of the extension an old page has no worker left to tell.
      try {
        chrome.runtime.sendMessage({ type: 'report-error', name, message, stack, area })?.catch(() => {});
      } catch {
        /* context invalidated */
      }
    };
    addEventListener('error', (e) => pass(e.error, e.filename));
    addEventListener('unhandledrejection', (e) => pass(e.reason));
  }
  watchErrors();

  // Extension pages load this script in <head>: the colors are there before the first paint.
  if (location.protocol === 'chrome-extension:' && document.head) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.prepend(style);
  }

  globalThis.PolyUI = { CSS, ICONS, LANGUAGE_CODES, t, localize, langName, renderLoading, renderResult, renderError, iconButton };
})();
