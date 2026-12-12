// Records a short demo video of the extension against the mock model:
//   npm run demo   →   tests/shots/demo/polyglot-demo.mp4
// Captions are Russian and the extension runs in Russian (LOCALE=en for English).
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOCALE = process.env.LOCALE || 'ru';
const BASE = 'http://127.0.0.1:8765';
const OUT = path.join(HERE, 'shots', 'demo');
const W = 1280;
const H = 800;

const CAPTIONS = {
  ru: {
    intro: 'Polyglot — перевод выделенного текста через LLM, сразу на все ваши языки',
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
    intro: 'Polyglot — translate the selection through an LLM, into all your languages at once',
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

// A visible cursor with a click ripple, and a caption bar: headless video shows neither by itself.
await ctx.addInitScript(() => {
  const install = () => {
    if (document.getElementById('__demo_cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #__demo_cursor { position: fixed; left: 0; top: 0; width: 22px; height: 22px; z-index: 2147483647;
        pointer-events: none; transform: translate(-100px, -100px); transition: none; }
      #__demo_cursor svg { width: 22px; height: 22px; filter: drop-shadow(0 1px 2px rgba(0,0,0,.35)); }
      .__demo_ripple { position: fixed; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
        border: 2px solid rgba(15,118,110,.8); pointer-events: none; z-index: 2147483646;
        animation: __demo_r .45s ease-out forwards; }
      @keyframes __demo_r { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.3); opacity: 0; } }
      #__demo_caption { position: fixed; left: 50%; top: 10px; transform: translateX(-50%);
        max-width: 1000px; padding: 12px 22px; border-radius: 12px; z-index: 2147483645;
        background: rgba(20,24,28,.88); color: #fff; pointer-events: none; text-align: center;
        font: 500 20px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        opacity: 0; transition: opacity .25s ease; }
      #__demo_caption.on { opacity: 1; }`;
    const cursor = document.createElement('div');
    cursor.id = '__demo_cursor';
    cursor.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9 3.9 7.4-2.9 1.5-3.9-7.5L4 20z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    const caption = document.createElement('div');
    caption.id = '__demo_caption';
    document.documentElement.append(style, caption, cursor);
    const last = JSON.parse(sessionStorage.getItem('__demo_pos') || 'null');
    if (last) cursor.style.transform = `translate(${last[0] - 4}px, ${last[1] - 2}px)`;
    addEventListener('mousemove', (e) => {
      cursor.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`;
      sessionStorage.setItem('__demo_pos', JSON.stringify([e.clientX, e.clientY]));
      if (document.documentElement.lastElementChild !== cursor) document.documentElement.append(cursor);
    }, true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.className = '__demo_ripple';
      r.style.left = `${e.clientX}px`;
      r.style.top = `${e.clientY}px`;
      document.documentElement.append(r);
      setTimeout(() => r.remove(), 500);
    }, true);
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
let pos = { x: W / 2, y: H / 2 };
async function moveTo(x, y, steps = 28) {
  await page.mouse.move(x, y, { steps });
  pos = { x, y };
}
async function clickAt(x, y) {
  await moveTo(x, y);
  await wait(150);
  await page.mouse.down();
  await page.mouse.up();
}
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
  await wait(200);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 45 });
  await page.mouse.up();
  pos = b;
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
async function clickOff() {
  await clickAt(W - 60, 120);
}

// ---------- scenes ----------

await page.goto(`${BASE}/demo/article.html`);
await moveTo(W / 2 + 200, 160, 1);
await caption(CAPTIONS.intro);
await wait(2600);

// 1. select a paragraph, click the button
await caption(CAPTIONS.select);
await dragSelect('#p1');
await wait(900);
let f = await fabPoint();
await clickAt(f.x, f.y);
await caption(CAPTIONS.bubble);
await wait(3800);

// 2. a single word
await clickOff();
await caption(CAPTIONS.word);
const w = await page.locator('#word').boundingBox();
await moveTo(w.x + w.width / 2, w.y + w.height / 2);
await wait(200);
await page.mouse.dblclick(w.x + w.width / 2, w.y + w.height / 2);
await wait(700);
f = await fabPoint();
await clickAt(f.x, f.y);
await wait(3800);

// 3. German quote: source hidden
await clickOff();
await caption(CAPTIONS.source);
await dragSelect('#p3');
await wait(700);
f = await fabPoint();
await clickAt(f.x, f.y);
await wait(3800);

// 4. settings
await clickOff();
await caption('');
await page.goto(`chrome-extension://${id}/options.html`);
await page.addStyleTag({ content: 'main { padding-top: 84px; }' }); // room for the caption
await caption(CAPTIONS.settings);
await wait(600);
const gemini = await page.locator('.provider').first().boundingBox();
await clickAt(gemini.x + gemini.width / 2, gemini.y + gemini.height / 2);
await wait(2600);
const custom = await page.locator('.provider').nth(3).boundingBox();
await clickAt(custom.x + custom.width / 2, custom.y + custom.height / 2);
await wait(1500);
const check = await page.locator('#test').boundingBox();
await clickAt(check.x + check.width / 2, check.y + check.height / 2);
await wait(2600);

await caption(CAPTIONS.langs);
for (let i = 0; i < 8; i++) {
  await page.mouse.wheel(0, 60);
  await wait(35);
}
await wait(600);
await page.selectOption('#langAdd', 'es');
const add = await page.locator('#langAddBtn').boundingBox();
await clickAt(add.x + add.width / 2, add.y + add.height / 2);
await wait(1200);
const enRow = page.locator('#langList li', { hasText: 'en' }).locator('button').nth(2);
const del = await enRow.boundingBox();
await clickAt(del.x + del.width / 2, del.y + del.height / 2);
await wait(2000);

// 5. back to the article: three languages now
await caption('');
await page.goto(`${BASE}/demo/article.html`);
await caption(CAPTIONS.again);
await dragSelect('#p1');
await wait(700);
f = await fabPoint();
await clickAt(f.x, f.y);
await wait(4000);

// 6. popup
await clickOff();
await caption('');
await page.goto(`chrome-extension://${id}/popup.html`);
await page.addStyleTag({
  content: 'html{background:#e9ecef;min-height:100%} body{margin:96px auto 0;border-radius:12px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.18)}',
});
await caption(CAPTIONS.popup);
const input = await page.locator('#input').boundingBox();
await clickAt(input.x + 60, input.y + 30);
await page.keyboard.type('See you at the station at nine.', { delay: 55 });
await wait(300);
const go = await page.locator('#go').boundingBox();
await clickAt(go.x + go.width / 2, go.y + go.height / 2);
await wait(3500);

await caption(CAPTIONS.outro);
await wait(3200);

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
  '-vf', `fps=30,scale=${W}:${H}:flags=lanczos,format=yuv420p`,
  '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', mp4,
]);
fs.rmSync(FRAMES, { recursive: true });
fs.rmSync(concat);
fs.rmSync(EXT, { recursive: true });
console.log(`${frames.length} frames`);
console.log(mp4);
