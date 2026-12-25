// Records a short demo video of the extension against the mock model:
//   npm run demo   →   tests/shots/demo/polyglot-demo.mp4
// Captions are Russian and the extension runs in Russian (LOCALE=en for English).
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockSentry } from './mock-sentry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOCALE = process.env.LOCALE || 'ru';
const BASE = 'http://127.0.0.1:8765';
const OUT = path.join(HERE, 'shots', 'demo');
const W = 1280;
const H = 800;

const CAPTIONS = {
  ru: {
    intro: 'Перевод выделенного текста через LLM — сразу на все ваши языки',
    chPage: ['Перевод на странице', 'Выделите текст и нажмите на кнопку'],
    chSettings: ['Настройки', 'Свой провайдер, ключ и список языков'],
    chAgain: ['Результат', 'Тот же абзац — с новым списком языков'],
    chPopup: ['Окно расширения', 'Перевод текста, вставленного вручную'],
    select: 'Выделите текст — рядом появится кнопка',
    bubble: 'Один запрос к модели — перевод на все сохранённые языки',
    word: 'Для слова или короткой фразы — ещё и варианты, как в словаре',
    source: 'Язык оригинала определяется сам, перевод на него скрыт',
    settings: 'Настройки: свой провайдер и ключ — Gemini бесплатно, OpenAI, Claude, OpenRouter, Ollama',
    langs: 'Языки перевода: добавляйте, убирайте, меняйте порядок',
    again: 'Теперь тот же абзац — уже на три языка',
    popup: 'Окно расширения: можно вставить текст вручную',
    outro: 'Это демо на подставной модели: в работе ответы даст выбранная LLM',
  },
  en: {
    intro: 'Translate the selection through an LLM, into all your languages at once',
    chPage: ['On the page', 'Select text and press the button'],
    chSettings: ['Settings', 'Your own provider, key and languages'],
    chAgain: ['The result', 'The same paragraph, with the new languages'],
    chPopup: ['The toolbar popup', 'Translate text you type or paste'],
    select: 'Select text and a button appears beside it',
    bubble: 'One request to the model — every saved language',
    word: 'For a word or a short phrase, dictionary-style alternatives too',
    source: 'The source language is detected, and its own translation is hidden',
    settings: 'Settings: your own provider and key — Gemini for free, OpenAI, Claude, OpenRouter, Ollama',
    langs: 'Translation languages: add, remove, reorder',
    again: 'The same paragraph, now in three languages',
    popup: 'The toolbar popup translates typed text',
    outro: 'This demo runs on a mock model; in use, your chosen LLM answers',
  },
}[LOCALE];

// The extension in one locale only (Chromium on macOS ignores --lang).
const EXT = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-demo-ext-'));
fs.cpSync(path.resolve(HERE, '..', 'extension'), EXT, { recursive: true });
for (const l of fs.readdirSync(path.join(EXT, '_locales'))) {
  if (l !== LOCALE) fs.rmSync(path.join(EXT, '_locales', l), { recursive: true });
}
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify({ ...manifest, default_locale: LOCALE }));
mockSentry(EXT, 8765);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-demo-')), {
  executablePath:
    process.env.CHROME_PATH ||
    `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1217/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
});

// A visible cursor with a click ripple, a caption bar, and a full-window card between the sections:
// headless video shows none of them by itself. A page opened with #__demo=<card> starts under that
// card (the hash is dropped before the page's own scripts run), so a navigation never shows a cut.
await ctx.addInitScript(() => {
  const install = () => {
    if (document.getElementById('__demo_cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #__demo_cursor { position: fixed; left: 0; top: 0; width: 22px; height: 22px; z-index: 2147483647;
        pointer-events: none; transform: translate(-100px, -100px); transition: none; }
      #__demo_cursor svg { width: 22px; height: 22px; filter: drop-shadow(0 1px 2px rgba(0,0,0,.35)); }
      .__demo_ripple { position: fixed; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
        border: 2px solid rgba(15,118,110,.8); pointer-events: none; z-index: 2147483645;
        animation: __demo_r .45s ease-out forwards; }
      @keyframes __demo_r { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.3); opacity: 0; } }
      #__demo_caption { position: fixed; left: 50%; top: 10px; transform: translateX(-50%);
        max-width: 1000px; padding: 12px 22px; border-radius: 12px; z-index: 2147483644;
        background: rgba(20,24,28,.88); color: #fff; pointer-events: none; text-align: center;
        font: 500 20px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        opacity: 0; transition: opacity .25s ease; }
      #__demo_caption.on { opacity: 1; }
      #__demo_cover { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
        background: radial-gradient(120% 120% at 30% 20%, #134e4a 0%, #0f2a2a 45%, #111518 100%);
        color: #fff; text-align: center; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        opacity: 0; transition: opacity .45s ease; }
      #__demo_cover.on { opacity: 1; }
      #__demo_cover.instant { transition: none; }
      #__demo_cover > * { transform: translateY(10px); opacity: 0; transition: transform .6s ease, opacity .6s ease; }
      #__demo_cover.on > * { transform: none; opacity: 1; }
      #__demo_cover.on.swap > * { transform: translateY(-10px); opacity: 0; transition-duration: .25s; transition-delay: 0s; }
      #__demo_cover.on > :nth-child(2) { transition-delay: .08s; }
      #__demo_cover.on > :nth-child(3) { transition-delay: .16s; }
      #__demo_cover .step { font-weight: 600; font-size: 15px; line-height: 1; letter-spacing: .12em; color: #5eead4; min-height: 15px; }
      #__demo_cover .title { font-weight: 700; font-size: 58px; line-height: 1.1; letter-spacing: -.01em; }
      #__demo_cover .sub { font-size: 24px; line-height: 1.4; color: rgba(255,255,255,.78); max-width: 900px; }`;
    const cursor = document.createElement('div');
    cursor.id = '__demo_cursor';
    cursor.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9 3.9 7.4-2.9 1.5-3.9-7.5L4 20z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    const caption = document.createElement('div');
    caption.id = '__demo_caption';
    const cover = document.createElement('div');
    cover.id = '__demo_cover';
    cover.innerHTML = '<div class="step"></div><div class="title"></div><div class="sub"></div>';
    const fill = (card) => {
      cover.querySelector('.step').textContent = card.step || '';
      cover.querySelector('.title').textContent = card.title || '';
      cover.querySelector('.sub').textContent = card.sub || '';
    };
    if (location.hash.startsWith('#__demo=')) {
      fill(JSON.parse(decodeURIComponent(location.hash.slice(8))));
      cover.classList.add('on', 'instant');
      history.replaceState(null, '', location.pathname + location.search);
    }
    document.documentElement.append(style, caption, cursor, cover);
    const last = JSON.parse(sessionStorage.getItem('__demo_pos') || 'null');
    if (last) cursor.style.transform = `translate(${last[0] - 4}px, ${last[1] - 2}px)`;
    addEventListener('mousemove', (e) => {
      cursor.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`;
      sessionStorage.setItem('__demo_pos', JSON.stringify([e.clientX, e.clientY]));
      // The bubble's host has the same z-index, so the cursor and then the card stay last in the DOM.
      const root = document.documentElement;
      if (root.lastElementChild !== cover || cover.previousElementSibling !== cursor) root.append(cursor, cover);
    }, true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.className = '__demo_ripple';
      r.style.left = `${e.clientX}px`;
      r.style.top = `${e.clientY}px`;
      document.documentElement.append(r);
      setTimeout(() => r.remove(), 500);
    }, true);
    window.__cover = (card) => {
      cover.classList.remove('instant');
      if (!cover.classList.contains('on')) {
        fill(card);
        cover.classList.add('on');
        return;
      }
      // Already showing a card: the old text slides away, the new one comes in.
      cover.classList.add('swap');
      setTimeout(() => {
        fill(card);
        cover.classList.remove('swap');
      }, 300);
    };
    window.__uncover = () => {
      cover.classList.remove('instant');
      cover.classList.remove('on');
    };
    window.__caption = (text) => {
      caption.classList.remove('on');
      if (!text) return;
      setTimeout(() => {
        caption.textContent = text;
        caption.classList.add('on');
      }, 120);
    };
  };
  if (document.documentElement) install();
  document.addEventListener('DOMContentLoaded', install);
});

let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
await sw.evaluate(async () => {
  await chrome.storage.sync.set({
    settings: {
      provider: 'custom',
      customBaseUrl: 'http://127.0.0.1:8765/v1',
      models: { gemini: 'gemini-2.5-flash-lite', openai: 'gpt-4.1-mini', anthropic: 'claude-haiku-5-5', custom: 'demo-model' },
      targetLangs: ['ru', 'de', 'en'],
      hideSourceLang: true,
      dictionary: true,
      trigger: 'icon',
    },
  });
});
for (const p of ctx.pages()) if (p.url().includes('options.html')) await p.close();
const page = ctx.pages()[0] || (await ctx.newPage());
await page.addInitScript(() => addEventListener('mouseup', (e) => (window.__up = { x: e.clientX, y: e.clientY }), true));
for (const p of ctx.pages()) if (p !== page) await p.close();

// Frames come from the DevTools screencast (Playwright's own recorder needs a separate ffmpeg build).
const FRAMES = path.join(OUT, 'frames');
fs.mkdirSync(FRAMES);
const frames = [];
const cdp = await ctx.newCDPSession(page);
cdp.on('Page.screencastFrame', ({ data, sessionId, metadata }) => {
  const file = path.join(FRAMES, `${String(frames.length).padStart(5, '0')}.jpg`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

// ---------- helpers ----------

const wait = (ms) => page.waitForTimeout(ms);
const caption = (text) => page.evaluate((t) => window.__caption?.(t), text);
// Runs step(e) as often as the browser takes it for ms, e going from 0 to 1 eased by the clock:
// every rendered frame gets a new position, and a slow step only makes the next one larger.
async function animate(ms, step) {
  const t0 = performance.now();
  for (;;) {
    const t = Math.min(1, (performance.now() - t0) / ms);
    await step(easeInOut(t));
    if (t === 1) return;
    await new Promise((r) => setTimeout(r, 4));
  }
}
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
let pos = { x: W / 2, y: H / 2 };
// Glides the real mouse there; the time grows with the distance.
async function moveTo(x, y, ms) {
  const from = pos;
  const dist = Math.hypot(x - from.x, y - from.y);
  ms ??= Math.min(1000, Math.max(380, 280 + dist * 0.8));
  await animate(ms, (e) => page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e));
  pos = { x, y };
}
async function clickAt(x, y) {
  await moveTo(x, y);
  await wait(180);
  await page.mouse.down();
  await wait(60);
  await page.mouse.up();
}
async function clickOn(locator) {
  const b = await locator.boundingBox();
  await clickAt(b.x + b.width / 2, b.y + b.height / 2);
}
// Scrolls by dy over about half a second, a little every frame.
async function scrollBy(dy, ms = 600) {
  let done = 0;
  await animate(ms, async (e) => {
    const to = Math.round(dy * e);
    if (to !== done) await page.mouse.wheel(0, to - done);
    done = to;
  });
}
// Fades the window to a section card, opens url under the same card, then fades it away.
async function section(url, card, prepare) {
  await caption('');
  await page.evaluate((c) => window.__cover?.(c), card);
  await wait(650);
  await page.goto(`${url}#__demo=${encodeURIComponent(JSON.stringify(card))}`);
  if (prepare) await prepare();
  await page.mouse.move(pos.x, pos.y); // the new page draws the cursor where it was
  await wait(1500);
  await page.evaluate(() => window.__uncover());
  await wait(500);
}
const card = ([title, sub], step) => ({ step: step ? `${step} / 4` : '', title, sub });
// Viewport point of a character offset in the first text node of an element (end: true = after the last char).
function textPoint(selector, end = false) {
  return page.evaluate(
    ([sel, end]) => {
      const node = document.querySelector(sel).firstChild;
      const r = document.createRange();
      const i = end ? node.length - 1 : 0;
      r.setStart(node, i);
      r.setEnd(node, i + 1);
      const b = r.getBoundingClientRect();
      return { x: end ? b.right - 1 : b.left + 1, y: b.top + b.height / 2 };
    },
    [selector, end],
  );
}
async function dragSelect(selector) {
  const a = await textPoint(selector);
  const b = await textPoint(selector, true);
  await moveTo(a.x, a.y);
  await wait(220);
  await page.mouse.down();
  await moveTo(b.x, b.y, 1100);
  await page.mouse.up();
}
// Where the mouse let go of the selection: the button sits 8px right and below the pointer, or
// above the line when that would come within 16px of the bottom of the window (28px button).
async function fabPoint() {
  return page.evaluate(() => {
    const p = window.__up;
    const rs = getSelection().getRangeAt(0).getClientRects();
    const vh = Math.min(innerHeight, document.documentElement.clientHeight);
    const x = Math.max(4, Math.min(p.x + 8, document.documentElement.clientWidth - 32));
    const lineTop = Math.min(p.y, rs[rs.length - 1].top);
    const y = p.y + 8 + 28 + 16 <= vh ? p.y + 8 : lineTop - 8 - 28;
    return { x: x + 14, y: Math.max(4, Math.min(y, vh - 28 - 16)) + 14 };
  });
}
async function clickFab() {
  const f = await fabPoint();
  await clickAt(f.x, f.y);
}
async function clickOff() {
  await clickAt(W - 60, 120);
}

// ---------- scenes ----------

const ARTICLE = `${BASE}/demo/article.html`;
pos = { x: W / 2 + 200, y: 170 };
await page.goto(`${ARTICLE}#__demo=${encodeURIComponent(JSON.stringify({ title: 'Polyglot', sub: CAPTIONS.intro }))}`);
await page.mouse.move(pos.x, pos.y);
await wait(2400);
await page.evaluate((c) => window.__cover(c), card(CAPTIONS.chPage, 1));
await wait(2000);
await page.evaluate(() => window.__uncover());
await wait(500);

// 1. select a paragraph, click the button
await caption(CAPTIONS.select);
await dragSelect('#p1');
await wait(800);
await clickFab();
await caption(CAPTIONS.bubble);
await wait(3800);

// 2. a single word
await clickOff();
await caption(CAPTIONS.word);
const w = await page.locator('#word').boundingBox();
await moveTo(w.x + w.width / 2, w.y + w.height / 2);
await wait(250);
await page.mouse.dblclick(w.x + w.width / 2, w.y + w.height / 2);
await wait(700);
await clickFab();
await wait(3800);

// 3. German quote: source hidden
await clickOff();
await caption(CAPTIONS.source);
await dragSelect('#p3');
await wait(700);
await clickFab();
await wait(3800);

// 4. settings
await clickOff();
await section(`chrome-extension://${id}/options.html`, card(CAPTIONS.chSettings, 2), () =>
  page.addStyleTag({ content: 'main { padding-top: 84px; }' }), // room for the caption
);
await caption(CAPTIONS.settings);
await wait(500);
await clickOn(page.locator('.provider').first());
await wait(2600);
await clickOn(page.locator('.provider').nth(3));
await wait(1500);
await clickOn(page.locator('#test'));
await wait(2600);

await caption(CAPTIONS.langs);
await scrollBy(480, 900);
await wait(600);
await page.selectOption('#langAdd', 'es');
await clickOn(page.locator('#langAddBtn'));
await wait(1200);
await clickOn(page.locator('#langList li', { hasText: 'en' }).locator('button').nth(2));
await wait(2000);

// 5. back to the article: three languages now
await section(ARTICLE, card(CAPTIONS.chAgain, 3));
await caption(CAPTIONS.again);
await dragSelect('#p1');
await wait(700);
await clickFab();
await wait(4000);

// 6. popup
await clickOff();
await section(`chrome-extension://${id}/popup.html`, card(CAPTIONS.chPopup, 4), () =>
  page.addStyleTag({
    content: 'html{background:#e9ecef;min-height:100%} body{margin:96px auto 0;border-radius:12px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.18)}',
  }),
);
await caption(CAPTIONS.popup);
const input = await page.locator('#input').boundingBox();
await clickAt(input.x + 60, input.y + 30);
await page.keyboard.type('See you at the station at nine.', { delay: 55 });
await wait(300);
await clickOn(page.locator('#go'));
await wait(3500);

await caption('');
await page.evaluate((c) => window.__cover(c), { title: 'Polyglot', sub: CAPTIONS.outro });
await wait(3400);

await cdp.send('Page.stopScreencast');
const end = Date.now() / 1000;
await ctx.close();

// Each frame lasts until the next one; ffmpeg's concat demuxer takes those durations.
const list = frames.map((f, i) => {
  const next = frames[i + 1]?.t ?? end;
  return `file '${f.file}'\nduration ${Math.max(0.001, next - f.t).toFixed(3)}`;
});
list.push(`file '${frames[frames.length - 1].file}'`);
const concat = path.join(OUT, 'frames.txt');
fs.writeFileSync(concat, list.join('\n') + '\n');
const mp4 = path.join(OUT, 'polyglot-demo.mp4');
execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', concat,
  '-vf', `fps=60,scale=${W}:${H}:flags=lanczos,format=yuv420p`,
  '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', mp4,
]);
fs.rmSync(FRAMES, { recursive: true });
fs.rmSync(concat);
fs.rmSync(EXT, { recursive: true });
console.log(`${frames.length} frames`);
console.log(mp4);
