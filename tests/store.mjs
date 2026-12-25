// Renders the Chrome Web Store images against the mock model:
//   npm run store   →   ../store/screenshots/*.png (1280×800) and ../store/promo-small.png (440×280)
// The extension runs in English with ru, de and ja as its languages; canned translations are in
// store/fixtures.json.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockSentry } from './mock-sentry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(ROOT, 'store', 'screenshots');
const BASE = 'http://127.0.0.1:8765';
const W = 1280;
const H = 800;

const EXT = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-store-ext-'));
fs.cpSync(path.join(ROOT, 'extension'), EXT, { recursive: true });
for (const l of fs.readdirSync(path.join(EXT, '_locales'))) if (l !== 'en') fs.rmSync(path.join(EXT, '_locales', l), { recursive: true });
mockSentry(EXT, 8765);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-store-')), {
  executablePath:
    process.env.CHROME_PATH ||
    `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1217/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
});
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
await sw.evaluate(async () => {
  await chrome.storage.sync.set({
    settings: {
      provider: 'custom',
      customBaseUrl: 'http://127.0.0.1:8765/v1',
      models: { gemini: 'gemini-2.5-flash-lite', openai: 'gpt-4.1-mini', anthropic: 'claude-haiku-5-5', custom: 'llama-3.3-70b-instruct' },
      targetLangs: ['ru', 'de', 'ja'],
      hideSourceLang: true,
      dictionary: true,
      trigger: 'icon',
    },
  });
});
for (const p of ctx.pages()) if (p.url().includes('options.html')) await p.close();
const page = ctx.pages()[0] || (await ctx.newPage());
for (const p of ctx.pages()) if (p !== page) await p.close();
await page.addInitScript(() => addEventListener('mouseup', (e) => (window.__up = { x: e.clientX, y: e.clientY }), true));

const wait = (ms) => page.waitForTimeout(ms);
// The button sits 8px right and below where the mouse let go (see showFab in content.js).
async function clickFab() {
  const p = await page.evaluate(() => window.__up);
  await page.mouse.click(p.x + 8 + 14, p.y + 8 + 14);
  await wait(900);
  await page.mouse.move(W - 40, H - 40);
  await wait(200);
}
async function selectText(selector, from, to) {
  await page.evaluate(
    ([sel, from, to]) => {
      const node = document.querySelector(sel).firstChild;
      const point = (i) => {
        const r = document.createRange();
        r.setStart(node, i);
        r.setEnd(node, i + 1);
        return r.getBoundingClientRect();
      };
      window.__a = point(from);
      window.__b = point(to - 1);
    },
    [selector, from, to],
  );
  const a = await page.evaluate(() => ({ x: window.__a.left + 1, y: window.__a.top + window.__a.height / 2 }));
  const b = await page.evaluate(() => ({ x: window.__b.right - 1, y: window.__b.top + window.__b.height / 2 }));
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
  await wait(200);
}

// 1. a paragraph in three languages
await page.goto(`${BASE}/demo/article.html`);
await wait(400);
const p1 = await page.evaluate(() => document.querySelector('#p1').firstChild.length);
await selectText('#p1', 0, p1);
await clickFab();
await page.screenshot({ path: path.join(OUT, '1-paragraph.png') });

// 2. a word, with dictionary alternatives and romaji
await page.mouse.click(W - 60, 120);
await selectText('#word', 0, 'serendipity'.length);
await clickFab();
await page.screenshot({ path: path.join(OUT, '2-word.png') });

// 3. a German quote: the source is detected and its own translation hidden
await page.mouse.click(W - 60, 120);
const p3 = await page.evaluate(() => document.querySelector('#p3').firstChild.length);
await selectText('#p3', 0, p3);
await clickFab();
await page.screenshot({ path: path.join(OUT, '3-source.png') });

// 4. the toolbar window over the page, as the browser shows it
await page.mouse.click(W - 60, 120);
await wait(200);
const backdrop = await page.screenshot();
const popup = await ctx.newPage();
await popup.setViewportSize({ width: 380, height: 600 });
await popup.goto(`chrome-extension://${id}/popup.html`);
await popup.fill('#input', 'See you at the station at nine.');
await popup.keyboard.press('Meta+Enter');
await popup.waitForTimeout(900);
const popupHeight = await popup.evaluate(() => Math.ceil(document.documentElement.getBoundingClientRect().height));
const popupShot = await popup.screenshot({ clip: { x: 0, y: 0, width: 380, height: Math.min(popupHeight, 600) } });
await popup.close();
await page.setContent(`<body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;position:relative">
  <img src="data:image/png;base64,${backdrop.toString('base64')}" style="position:absolute;inset:0">
  <img src="data:image/png;base64,${popupShot.toString('base64')}" style="position:absolute;top:8px;right:16px;border-radius:8px;
    box-shadow:0 12px 32px rgba(0,0,0,.18),0 0 0 1px rgba(0,0,0,.08)">
</body>`);
await wait(200);
await page.screenshot({ path: path.join(OUT, '4-popup.png') });

// 5. settings, as a new user sees them with a Gemini key pasted, and 6. history
await sw.evaluate(async () => {
  const { settings } = await chrome.storage.sync.get('settings');
  await chrome.storage.sync.set({ settings: { ...settings, provider: 'gemini' } });
  await chrome.storage.local.set({ keys: { gemini: 'AIzaSyD-example-key-for-the-screenshot', openai: '', anthropic: '', custom: '' } });
});
await page.goto(`chrome-extension://${id}/options.html`);
await wait(500);
await page.screenshot({ path: path.join(OUT, '5-settings.png') });
await page.goto(`chrome-extension://${id}/history.html`);
await wait(500);
await page.screenshot({ path: path.join(OUT, '6-history.png') });

// Small promo tile
const icon = fs.readFileSync(path.join(ROOT, 'extension', 'icons', 'icon128.png')).toString('base64');
await page.setViewportSize({ width: 440, height: 280 });
await page.setContent(`<body style="margin:0;width:440px;height:280px;background:#fbfaf7;display:flex;align-items:center;gap:24px;padding:0 40px;box-sizing:border-box;
  font-family:'Iowan Old Style',Charter,Georgia,serif;color:#1b1b1a">
  <img src="data:image/png;base64,${icon}" width="96" height="96">
  <div><div style="font:500 32px/1.1 -apple-system,BlinkMacSystemFont,sans-serif;letter-spacing:-.01em">Polyglot</div>
  <div style="margin-top:12px;font-size:19px;line-height:1.35;color:#4a4945">Every language you keep,<br>in one answer</div></div>
</body>`);
await wait(200);
await page.screenshot({ path: path.join(ROOT, 'store', 'promo-small.png') });

await ctx.close();
console.log('store images in', path.relative(ROOT, path.join(ROOT, 'store')));
