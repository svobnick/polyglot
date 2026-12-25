import { chromium } from 'playwright-core';
import fs from 'node:fs';

import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, '..', 'extension');
// LOCALE=ru runs the extension in Russian (any locale folder works; en and ru also check a few labels): Chromium on macOS ignores --lang, so the test loads a
// copy whose only locale is the one asked for.
const LOCALE = process.env.LOCALE || 'en';
const EXT = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-ext-'));
fs.cpSync(SRC, EXT, { recursive: true });
for (const l of fs.readdirSync(path.join(EXT, '_locales'))) {
  if (l !== LOCALE) fs.rmSync(path.join(EXT, '_locales', l), { recursive: true });
}
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
// Error reports go to the mock, as to a Sentry project.
const reportFile = path.join(EXT, 'shared', 'report.js');
fs.writeFileSync(
  reportFile,
  fs.readFileSync(reportFile, 'utf8').replace("SENTRY_DSN = ''", "SENTRY_DSN = 'http://testkey@127.0.0.1:8765/42'"),
);
// A fake OAuth client and the permission it needs, so the Google sign-in block shows.
fs.writeFileSync(
  path.join(EXT, 'manifest.json'),
  JSON.stringify({ ...manifest, default_locale: LOCALE, permissions: [...manifest.permissions, 'identity'] }),
);
// A 1.5 s timeout instead of 45 s, so the timeout error can be tested.
const providersFile = path.join(EXT, 'shared', 'providers.js');
fs.writeFileSync(providersFile, fs.readFileSync(providersFile, 'utf8').replace('const TIMEOUT_MS = 45_000;', 'const TIMEOUT_MS = 1_500;'));
const authFile = path.join(EXT, 'shared', 'google-auth.js');
fs.writeFileSync(
  authFile,
  fs.readFileSync(authFile, 'utf8').replace("clientId: ''", "clientId: 'test.apps.googleusercontent.com'").replace("projectId: ''", "projectId: 'polyglot-test'"),
);
const EXPECT = {
  en: { check: 'Check', placeholder: 'Type or paste text…' },
  ru: { check: 'Проверить', placeholder: 'Введите или вставьте текст…' },
}[LOCALE] || {};
const OUT = path.join(HERE, 'shots', LOCALE) + '/';
const PORT = 8765;
const BASE = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-e2e-')), {
  executablePath: process.env.CHROME_PATH || `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1217/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: 900, height: 700 },
});
const errors = [];
ctx.on('weberror', (e) => errors.push(String(e.error())));

let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
console.log('extension id', id);
sw.on('console', (m) => console.log('[sw]', m.text()));

const setSettings = (s, keys = {}) =>
  sw.evaluate(async ([s, keys]) => {
    await chrome.storage.sync.set({ settings: s });
    await chrome.storage.local.set({ keys });
  }, [s, keys]);

const base = {
  provider: 'custom',
  customBaseUrl: `${BASE}/v1`,
  models: { gemini: 'gemini-2.5-flash-lite', openai: 'gpt-4.1-mini', anthropic: 'claude-haiku-5-5', custom: 'mock-1' },
  targetLangs: ['ru', 'de', 'en'],
  hideSourceLang: true,
  dictionary: true,
  trigger: 'icon',
};
await setSettings(base);

// close the auto-opened options tab
for (const p of ctx.pages()) if (p.url().includes('options.html')) await p.close();

const page = await ctx.newPage();
page.on('console', (m) => m.type() === 'error' && errors.push('[page] ' + m.text()));
await page.addInitScript(() => addEventListener('mouseup', (e) => (window.__up = { x: e.clientX, y: e.clientY }), true));
await page.goto(BASE + '/');
await page.waitForTimeout(500);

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

// 1) sentence -> fab -> bubble
await page.click('#p1', { clickCount: 3 });
await page.waitForTimeout(200);
await page.screenshot({ path: OUT + '1-fab.png' });
let f = await fabPoint();
await page.mouse.click(f.x, f.y);
await page.waitForTimeout(800);
await page.screenshot({ path: OUT + '2-bubble-sentence.png' });

// 1b) a selection at the bottom edge of the window keeps the button on screen, above the line
await page.mouse.click(10, 10);
const vp = page.viewportSize();
const p1 = await page.locator('#p1').boundingBox();
await page.setViewportSize({ width: vp.width, height: Math.round(p1.y + p1.height + 6) });
await page.click('#p1', { clickCount: 3 });
await page.waitForTimeout(200);
f = await fabPoint();
const onFab = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, f);
if (onFab !== 'POLYGLOT-TRANSLATE') errors.push(`no button at the bottom edge (found ${onFab} at ${f.x},${f.y})`);
await page.screenshot({ path: OUT + '1b-fab-edge.png' });
await page.setViewportSize(vp);

// 2) single word -> alternatives
await page.mouse.click(10, 10);
await page.dblclick('#w');
await page.waitForTimeout(200);
f = await fabPoint();
await page.mouse.click(f.x, f.y);
await page.waitForTimeout(800);
await page.screenshot({ path: OUT + '3-bubble-word.png' });

// 3) instant mode + error state (gemini without key)
await page.keyboard.press('Escape');
await setSettings({ ...base, provider: 'gemini', trigger: 'instant' });
await page.waitForTimeout(200);
await page.mouse.click(10, 10);
await page.click('#p1', { clickCount: 3 });
await page.waitForTimeout(800);
await page.screenshot({ path: OUT + '4-error-instant.png' });
await setSettings(base);

// 4) dark mode bubble
await page.emulateMedia({ colorScheme: 'dark' });
await page.mouse.click(10, 10);
await page.click('#p1', { clickCount: 3 });
await page.waitForTimeout(200);
f = await fabPoint();
await page.mouse.click(f.x, f.y);
await page.waitForTimeout(800);
await page.screenshot({ path: OUT + '5-dark.png' });
await page.emulateMedia({ colorScheme: 'light' });

// 5) popup as a tab: Japanese gets a romanization, the input folds into the source row, and the
// source language can be set by hand
await setSettings({ ...base, targetLangs: ['ru', 'ja', 'en'] });
const popup = await ctx.newPage();
popup.on('console', (m) => m.type() === 'error' && errors.push('[popup] ' + m.text()));
await popup.setViewportSize({ width: 380, height: 520 });
await popup.goto(`chrome-extension://${id}/popup.html`);
await popup.fill('#input', 'The quick brown fox jumps over the lazy dog.');
await popup.keyboard.press('Meta+Enter');
await popup.waitForTimeout(800);
await popup.screenshot({ path: OUT + '6-popup.png' });
if (!(await popup.isHidden('#form'))) errors.push('popup input did not fold after translating');
if ((await popup.textContent('[lang=ja] .pg-roman').catch(() => '')) === '') errors.push('no romanization for Japanese');
await popup.selectOption('.pg-pick select', 'de');
await popup.waitForTimeout(500);
const lastRequest = fs.readFileSync(path.join(HERE, 'requests.log'), 'utf8').trim().split('\n').pop();
if (!lastRequest.includes('The source language is de')) errors.push('picking the source language did not reach the prompt');
const shownCodes = await popup.$$eval('.pg-row:not(.pg-orig) .pg-code', (ns) => ns.map((n) => n.textContent));
if (!shownCodes.includes('en')) errors.push(`after picking German, rows are ${shownCodes}`);
await popup.click('.pg-orig button[aria-label]:last-child');
if (await popup.isHidden('#form')) errors.push('the pencil did not bring the input back');

// 5a) the popup opened over a page with a selection translates it once, without reloading
const selPopup = await ctx.newPage();
selPopup.on('console', (m) => m.type() === 'error' && errors.push('[popup] ' + m.text()));
await selPopup.addInitScript(() => {
  chrome.tabs.query = async () => [{ id: 1 }];
  chrome.scripting.executeScript = async () => [{ result: 'Hello' }];
});
let loads = 0;
selPopup.on('load', () => loads++);
await selPopup.setViewportSize({ width: 380, height: 520 });
await selPopup.goto(`chrome-extension://${id}/popup.html`);
await selPopup.waitForTimeout(800);
if (loads !== 1) errors.push(`popup with a selection loaded ${loads} times`);
if (await selPopup.isHidden('#out')) errors.push('popup did not translate the page selection');
await selPopup.close();

// 5c) a model that does not answer in time: the error says what to do and offers the settings
const slow = await ctx.newPage();
await slow.setViewportSize({ width: 380, height: 520 });
await slow.goto(`chrome-extension://${id}/popup.html`);
await slow.fill('#input', 'Take your time.');
await slow.keyboard.press('Meta+Enter');
await slow.waitForTimeout(2500);
await slow.screenshot({ path: OUT + '6e-timeout.png' });
if (!(await slow.isVisible('.pg-error-hint')) || !(await slow.isVisible('.pg-error .pg-link-btn'))) errors.push('timeout error has no hint or settings button');
await slow.close();

// 5b) history: a fresh popup lists the recent translations and opens one without a new request;
// the history page shows them all and searches through the translations too
const requestsSoFar = () => fs.readFileSync(path.join(HERE, 'requests.log'), 'utf8').trim().split('\n').length;
const recentPopup = await ctx.newPage();
await recentPopup.setViewportSize({ width: 380, height: 520 });
await recentPopup.goto(`chrome-extension://${id}/popup.html`);
await recentPopup.waitForTimeout(300);
await recentPopup.screenshot({ path: OUT + '6b-recent.png' });
const recentCount = await recentPopup.locator('#recentList li').count();
if (recentCount < 3) errors.push(`popup lists ${recentCount} recent translations`);
const before = requestsSoFar();
await recentPopup.click('#recentList button >> nth=0');
await recentPopup.waitForTimeout(200);
if (await recentPopup.isHidden('#out')) errors.push('a recent translation did not open');
if (requestsSoFar() !== before) errors.push('opening a recent translation asked the model again');
await recentPopup.close();
const hist = await ctx.newPage();
hist.on('console', (m) => m.type() === 'error' && errors.push('[history] ' + m.text()));
await hist.setViewportSize({ width: 800, height: 900 });
await hist.goto(`chrome-extension://${id}/history.html`);
await hist.waitForTimeout(300);
await hist.screenshot({ path: OUT + '6c-history.png' });
if ((await hist.locator('.entry').count()) !== recentCount) errors.push('history page and popup disagree');
await hist.fill('#search', 'привет');
await hist.waitForTimeout(200);
if ((await hist.locator('.entry').count()) !== 1) errors.push('history search does not look at translations');
await hist.close();
// the cross on a recent row removes it at once, without asking
const delPopup = await ctx.newPage();
await delPopup.setViewportSize({ width: 380, height: 520 });
await delPopup.goto(`chrome-extension://${id}/popup.html`);
await delPopup.waitForTimeout(300);
const rows = await delPopup.locator('#recentList li').count();
await delPopup.hover('#recentList li >> nth=0');
await delPopup.screenshot({ path: OUT + '6d-recent-delete.png' });
delPopup.on('dialog', (d) => (errors.push('deleting a recent entry asked to confirm'), d.dismiss()));
await delPopup.click('#recentList .recent-del >> nth=0');
await delPopup.waitForTimeout(200);
if ((await delPopup.locator('#recentList li').count()) !== rows - 1) errors.push('the cross did not remove the recent entry');
await delPopup.close();
await setSettings(base);

// 6) options page: list models + test
const opt = await ctx.newPage();
opt.on('console', (m) => m.type() === 'error' && errors.push('[options] ' + m.text()));
await opt.setViewportSize({ width: 800, height: 1300 });
await opt.goto(`chrome-extension://${id}/options.html`);
await opt.waitForTimeout(300);
await opt.click('#loadModels');
await opt.waitForTimeout(600);
// the loaded list replaces the field with a select that offers every model, not only the current one
const models = await opt.$$eval('#modelSelect option', (os) => os.map((o) => o.value).filter((v) => !v.startsWith('\u0000')));
if ((await opt.inputValue('#modelSelect')) !== 'mock-1' || (await opt.isHidden('#modelSelect'))) errors.push('model select does not show the current model');
await opt.click('#test');
await opt.waitForTimeout(800);
await opt.screenshot({ path: OUT + '7-options.png', fullPage: true });
const statusText = await opt.textContent('#status');
// add a language through the UI
await opt.selectOption('#langAdd', 'es');
await opt.click('#langAddBtn');
await opt.waitForTimeout(200);
const langs = await sw.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.targetLangs);

// 7) Gemini: the Google sign-in block (the copy has a fake OAuth client); signed in it replaces the
// key field
await opt.click('.provider >> nth=0');
await opt.waitForTimeout(200);
await opt.screenshot({ path: OUT + '8-google.png' });
if (await opt.isHidden('#googleSignIn')) errors.push('no Google sign-in button for Gemini');
await sw.evaluate(() =>
  chrome.storage.local.set({ googleAuth: { accessToken: 'test', expiresAt: Date.now() + 3600e3, email: 'reader@example.com' } }),
);
await opt.reload();
await opt.waitForTimeout(300);
if (!(await opt.textContent('#googleWho')).includes('reader@example.com')) errors.push('signed-in email not shown');
if (!(await opt.isHidden('#keyField'))) errors.push('key field shown while signed in with Google');
await opt.screenshot({ path: OUT + '9-google-signed-in.png' });
await opt.route('https://oauth2.googleapis.com/**', (r) => r.fulfill({ status: 200, body: '' })); // the fake token's revoke
await opt.click('#googleSignOut');
await opt.waitForTimeout(200);
if (await sw.evaluate(async () => (await chrome.storage.local.get('googleAuth')).googleAuth)) errors.push('sign out kept the session');

// 8) replies a model gets wrong: mended where they can be, asked again where not
// The same cases are reported to Sentry, without the text, and not at all when switched off.
const reportLog = path.join(HERE, 'reports.log');
const reports = () => (fs.existsSync(reportLog) ? fs.readFileSync(reportLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
const reportedBefore = reports().length;
await setSettings({ ...base, targetLangs: ['ru'], errorReports: false });
const sent = () => fs.readFileSync(path.join(HERE, 'requests.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
if (sent()[0].response_format?.type !== 'json_schema') errors.push('the reply was not asked for by a schema');
async function popupTranslate(text) {
  const p = await ctx.newPage();
  await p.setViewportSize({ width: 380, height: 520 });
  await p.goto(`chrome-extension://${id}/popup.html`);
  const before = sent().length;
  await p.fill('#input', text);
  await p.keyboard.press('Meta+Enter');
  await p.waitForTimeout(800);
  return { page: p, requests: sent().slice(before), error: await p.locator('.pg-error-title').count() };
}
await (await popupTranslate('Never readable.')).page.close();
if (reports().length !== reportedBefore) errors.push('an error was reported with reports switched off');
await setSettings({ ...base, targetLangs: ['ru'] });
const mangled = await popupTranslate('Mangle the reply.');
if (mangled.error || mangled.requests.length !== 1) errors.push('a mangled reply was not mended');
else if (!(await mangled.page.textContent('.pg-row:not(.pg-orig) .pg-text')).includes('"привет"')) errors.push('the mended reply lost its quotes');
const once = await popupTranslate('Fail only once.');
if (once.error || once.requests.length !== 2) errors.push(`an unreadable reply was not asked for again (${once.requests.length} requests)`);
const never = await popupTranslate('Never readable.');
if (!never.error || never.requests.length !== 2) errors.push(`a reply that stays unreadable: ${never.error} errors, ${never.requests.length} requests`);
await never.page.screenshot({ path: OUT + '10-unreadable.png' });
const plain = await popupTranslate('No schema here.');
if (plain.error || plain.requests.length !== 2 || plain.requests[1].response_format) errors.push('a server refusing the schema was not asked without it');
// an uncaught error in one of the extension's own scripts
await plain.page.evaluate(() =>
  dispatchEvent(new ErrorEvent('error', { filename: chrome.runtime.getURL('popup.js'), error: new TypeError('probe') })),
);
await plain.page.waitForTimeout(500);
const reported = reports().slice(reportedBefore);
const seen = reported.map((r) => `${r.level} ${r.exception.values[0].type} ${r.exception.values[0].value}`);
for (const want of ['warning BadReply bad-json', 'error BadReply bad-json', 'warning SchemaRefused 400', 'error TypeError probe']) {
  if (!seen.includes(want)) errors.push(`no report "${want}" among ${JSON.stringify(seen)}`);
}
if (/readable|привет|once|schema here|chrome-extension:/i.test(JSON.stringify(reported.map((r) => ({ ...r, exception: 0 }))))) {
  errors.push('a report carries the text or an address');
}
for (const x of [mangled, once, never, plain]) await x.page.close();
await opt.reload();
await opt.waitForTimeout(300);
if (await opt.isHidden('#errorReports')) errors.push('no switch for error reports');
await opt.locator('#reportsSection').screenshot({ path: OUT + '11-reports-switch.png' });

console.log('models:', models);
console.log('test status:', JSON.stringify(statusText));
console.log('langs after add:', langs);
console.log('requests to mock:', fs.readFileSync(path.join(HERE, 'requests.log'), 'utf8').trim().split('\n').length);
const popupPlaceholder = await popup.getAttribute('#input', 'placeholder');
const checkLabel = await opt.textContent('#test');
if (EXPECT.check && checkLabel !== EXPECT.check) errors.push(`options "Check" button reads ${JSON.stringify(checkLabel)}`);
if (EXPECT.placeholder && popupPlaceholder !== EXPECT.placeholder) errors.push(`popup placeholder reads ${JSON.stringify(popupPlaceholder)}`);
if (models.length !== 2) errors.push('model list did not load');
if (!langs.includes('es')) errors.push('adding a language did not save');
console.log('locale:', LOCALE);
console.log('errors:', errors);
await ctx.close();
fs.rmSync(EXT, { recursive: true });
process.exitCode = errors.length ? 1 : 0;
