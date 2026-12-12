// In-page UI: a small button next to the selection, and a bubble with translations.
(() => {
  if (window.__polyglotContentLoaded) return;
  window.__polyglotContentLoaded = true;

  const UI = globalThis.PolyUI;
  const t = UI.t;
  const MAX_CHARS = 5000;
  const FAB_SIZE = 28;
  const FAB_GAP = 8; // from the pointer to the button
  const FAB_EDGE = 16; // room the button keeps from the bottom of the window, shadow included
  const BUBBLE_WIDTH = 360;

  let settings = { trigger: 'icon', targetLangs: ['ru', 'en'] };
  chrome.storage.sync.get('settings').then(({ settings: s }) => Object.assign(settings, s || {}));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.settings) Object.assign(settings, changes.settings.newValue || {});
  });

  // ---------- shadow host ----------

  let host, root, fab, bubble, srcLabel, body, footer;
  let pending = null; // { text, anchor }
  let requestId = 0;

  function ensureHost() {
    if (host?.isConnected) return;
    host = document.createElement('polyglot-translate');
    host.style.cssText = 'all: initial; position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = UI.CSS + LOCAL_CSS;
    root = document.createElement('div');
    root.className = 'pg-root';

    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'pg-fab';
    fab.title = t('translate');
    fab.setAttribute('aria-label', t('translateSelection'));
    fab.innerHTML = UI.ICONS.bubbles;
    fab.hidden = true;
    fab.addEventListener('mousedown', (e) => e.preventDefault()); // keep the page selection
    fab.addEventListener('click', () => {
      if (pending) openBubble(pending.text, pending.anchor);
    });

    bubble = document.createElement('div');
    bubble.className = 'pg-bubble';
    bubble.hidden = true;
    const head = document.createElement('div');
    head.className = 'pg-head';
    srcLabel = document.createElement('span');
    srcLabel.className = 'pg-src';
    head.append(
      srcLabel,
      UI.iconButton('gear', t('settings'), () => chrome.runtime.sendMessage({ type: 'open-options' })),
      UI.iconButton('close', t('close'), hideAll),
    );
    body = document.createElement('div');
    body.className = 'pg-body';
    footer = document.createElement('div');
    footer.className = 'pg-foot';
    bubble.append(head, body, footer);

    root.append(fab, bubble);
    shadow.append(style, root);
    document.documentElement.append(host);
  }

  const LOCAL_CSS = `
    .pg-fab {
      position: absolute; width: ${FAB_SIZE}px; height: ${FAB_SIZE}px; padding: 0; border-radius: 8px;
      border: 1px solid var(--pg-line); background: var(--pg-bg); color: var(--pg-accent);
      box-shadow: var(--pg-shadow); cursor: pointer; display: grid; place-items: center;
      transition: background-color .12s var(--pg-ease), transform .12s var(--pg-ease);
      animation: pg-in .14s var(--pg-ease);
    }
    .pg-fab:hover { background: var(--pg-soft); }
    .pg-fab:active { transform: scale(.94); }
    .pg-fab svg { width: 16px; height: 16px; }
    .pg-bubble {
      position: absolute; width: ${BUBBLE_WIDTH}px; max-width: calc(100vw - 16px);
      background: var(--pg-bg); border: 1px solid var(--pg-line); border-radius: 12px;
      box-shadow: var(--pg-shadow); overflow: hidden; animation: pg-in .16s var(--pg-ease);
      text-align: left; direction: ltr;
    }
    .pg-head {
      display: flex; align-items: center; gap: 0; height: 40px; padding: 0 8px 0 16px;
      border-bottom: 1px solid var(--pg-line);
    }
    .pg-src { flex: 1; font-size: 12px; color: var(--pg-fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pg-body { max-height: min(420px, 60vh); overflow-y: auto; overscroll-behavior: contain; }
    .pg-foot {
      padding: 8px 16px; font: 11px/16px var(--pg-mono); color: var(--pg-muted);
      border-top: 1px solid var(--pg-line); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .pg-foot:empty { display: none; }
    [hidden] { display: none !important; }
    @keyframes pg-in { from { opacity: 0; transform: translateY(-4px); } }
  `;

  // ---------- selection ----------

  function readSelection(mouse) {
    const active = document.activeElement;
    if (active && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && /^(text|search|url|email)?$/i.test(active.type)))) {
      try {
        const text = active.value.substring(active.selectionStart, active.selectionEnd).trim();
        if (!text) return null;
        const r = active.getBoundingClientRect();
        const x = mouse?.x ?? r.left;
        const y = mouse?.y ?? r.bottom;
        return { text, mouse, anchor: { left: x, right: x, top: y - 10, bottom: y + 4 } };
      } catch {
        return null;
      }
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const text = sel.toString().trim();
    if (!text) return null;
    const range = sel.getRangeAt(0);
    const rects = range.getClientRects();
    const last = rects[rects.length - 1] || range.getBoundingClientRect();
    const all = range.getBoundingClientRect();
    if (!all.width && !all.height && mouse) {
      return { text, mouse, anchor: { left: mouse.x, right: mouse.x, top: mouse.y - 10, bottom: mouse.y + 4 } };
    }
    return { text, mouse, anchor: { left: all.left, right: last.right, top: all.top, bottom: last.bottom, lastTop: last.top } };
  }

  function insideUs(e) {
    return host && e.composedPath().includes(host);
  }

  document.addEventListener(
    'mousedown',
    (e) => {
      if (insideUs(e)) return;
      if (fab && !fab.hidden) fab.hidden = true;
      if (bubble && !bubble.hidden) hideAll();
    },
    true,
  );

  document.addEventListener(
    'mouseup',
    (e) => {
      if (e.button !== 0 || insideUs(e)) return;
      const mouse = { x: e.clientX, y: e.clientY };
      setTimeout(() => {
        if (settings.trigger === 'off') return;
        const s = readSelection(mouse);
        if (!s || s.text.length > MAX_CHARS) return;
        if (settings.trigger === 'instant') openBubble(s.text, s.anchor);
        else showFab(s);
      }, 10);
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && host && (!fab.hidden || !bubble.hidden)) hideAll();
    },
    true,
  );

  // ---------- positioning ----------

  const sx = () => window.scrollX;
  const sy = () => window.scrollY;

  function showFab(s) {
    ensureHost();
    pending = s;
    bubble.hidden = true;
    // Where the mouse let go of the selection, just below and right of the pointer, as Google
    // Translate does. Near the bottom of the window it goes above the line instead, and it never
    // leaves the visible area (clientHeight leaves out a horizontal scrollbar).
    const vw = document.documentElement.clientWidth;
    const vh = Math.min(window.innerHeight, document.documentElement.clientHeight || window.innerHeight);
    const a = s.anchor;
    const p = s.mouse ?? { x: a.right, y: a.bottom };
    const x = Math.max(4, Math.min(p.x + FAB_GAP, vw - FAB_SIZE - 4));
    const below = p.y + FAB_GAP;
    const lineTop = Math.min(p.y, a.lastTop ?? a.top);
    const y = below + FAB_SIZE + FAB_EDGE <= vh ? below : lineTop - FAB_GAP - FAB_SIZE;
    const top = Math.max(4, Math.min(y, vh - FAB_SIZE - FAB_EDGE));
    fab.style.left = `${x + sx()}px`;
    fab.style.top = `${top + sy()}px`;
    fab.hidden = false;
  }

  function placeBubble(anchor) {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const w = Math.min(BUBBLE_WIDTH, vw - 16);
    const left = Math.max(8, Math.min(anchor.left, vw - w - 8));
    const h = bubble.offsetHeight;
    let top = anchor.bottom + 8;
    if (top + h > vh - 8 && anchor.top - h - 8 > 8) top = anchor.top - h - 8;
    bubble.style.left = `${left + sx()}px`;
    bubble.style.top = `${top + sy()}px`;
  }

  function hideAll() {
    if (!host) return;
    fab.hidden = true;
    bubble.hidden = true;
    pending = null;
    requestId++;
  }

  // ---------- translate ----------

  async function openBubble(text, anchor, source = '') {
    ensureHost();
    const scrolled = { x: sx(), y: sy() };
    fab.hidden = true;
    const id = ++requestId;
    srcLabel.textContent = t('translating');
    footer.textContent = '';
    UI.renderLoading(body, settings.targetLangs?.length ? settings.targetLangs : ['en']);
    bubble.hidden = false;
    placeBubble(anchor);

    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'translate', text, source });
    } catch (e) {
      res = { ok: false, error: t('errExtensionUpdated'), hint: t('hintReloadPage') };
    }
    if (id !== requestId) return;
    if (!res) res = { ok: false, error: t('errNoResponse') };

    if (res.ok) {
      srcLabel.textContent = t('translationTitle');
      footer.textContent = res.model || '';
      UI.renderResult(body, res, {
        clamp: true,
        // Same place on the page even if it was scrolled since.
        onSource: (code) => {
          const dx = scrolled.x - sx();
          const dy = scrolled.y - sy();
          const a = { left: anchor.left + dx, right: anchor.right + dx, top: anchor.top + dy, bottom: anchor.bottom + dy };
          openBubble(text, a, code);
        },
      });
    } else {
      srcLabel.textContent = t('failed');
      UI.renderError(body, res, () => chrome.runtime.sendMessage({ type: 'open-options' }));
    }
    placeBubble(anchor);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== 'translate-selection') return;
    const s = readSelection(null);
    const text = (msg.text || s?.text || '').trim();
    if (!text) return;
    const vw = document.documentElement.clientWidth;
    const anchor = s?.anchor || { left: vw / 2 - BUBBLE_WIDTH / 2, right: vw / 2, top: 80, bottom: 80 };
    openBubble(text, anchor);
  });
})();
