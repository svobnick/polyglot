import { PROVIDERS, loadSettings, saveSettings, loadKeys, saveKeys } from './shared/settings.js';
import { isConfigured, loadSession, signIn, signOut } from './shared/google-auth.js';
import { SENTRY_DSN } from './shared/report.js';

const UI = globalThis.PolyUI;
const t = UI.t;
UI.localize();
document.documentElement.lang = t('locale');
const $ = (id) => document.getElementById(id);

const PROVIDER_INFO = {
  gemini: { tag: t('tagFree'), hint: t('hintGemini') },
  openai: { tag: t('tagPaid'), hint: t('hintOpenai') },
  anthropic: { tag: t('tagPaid'), hint: t('hintAnthropic') },
  custom: { label: t('providerCustom'), tag: t('tagCustom'), hint: t('hintCustom') },
};

const PRESETS = [
  { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1' },
  { label: 'Groq', url: 'https://api.groq.com/openai/v1' },
  { label: 'Ollama', url: 'http://localhost:11434/v1' },
  { label: 'LM Studio', url: 'http://localhost:1234/v1' },
];

const BUILTIN_ORIGINS = chrome.runtime.getManifest().host_permissions.map((p) => p.replace(/\/\*$/, ''));

let settings = await loadSettings();
let keys = await loadKeys();

// ---------- status ----------

let statusTimer;
function status(text, kind = '') {
  clearTimeout(statusTimer);
  const s = $('status');
  s.textContent = text;
  s.className = `status ${kind}`;
  if (kind === 'saved') statusTimer = setTimeout(() => (s.textContent = ''), 1500);
}

async function update(patch) {
  settings = await saveSettings(patch);
  status(t('saved'), 'saved');
}

// ---------- provider ----------

function renderProviders() {
  const box = $('providers');
  box.replaceChildren();
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'provider';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(settings.provider === id));
    const title = document.createElement('b');
    title.textContent = PROVIDER_INFO[id].label || p.label;
    const tag = document.createElement('span');
    tag.textContent = PROVIDER_INFO[id].tag;
    b.append(title, tag);
    b.addEventListener('click', async () => {
      await update({ provider: id });
      renderProviders();
      renderProviderFields();
    });
    box.append(b);
  }
}

function renderProviderFields() {
  const id = settings.provider;
  const p = PROVIDERS[id];
  $('providerHint').textContent = PROVIDER_INFO[id].hint;
  $('customBlock').hidden = id !== 'custom';
  $('baseUrl').value = settings.customBaseUrl || '';
  $('keyLink').href = id === 'custom' ? keyUrlForCustom() : p.keyUrl;
  $('keyLink').hidden = id === 'custom' && !/openrouter|groq/.test(settings.customBaseUrl || '');
  $('apiKey').value = keys[id] || '';
  $('apiKey').placeholder = p.needsKey ? t('keyPlaceholder') : t('keyNotNeeded');
  $('model').value = settings.models[id] || '';
  $('model').placeholder = id === 'custom' ? t('modelExample') : p.defaultModel;
  showModelInput();
  status('');
  renderGoogle();
}

// ---------- Google sign-in (Gemini only) ----------

async function renderGoogle() {
  const gemini = settings.provider === 'gemini';
  const session = gemini ? await loadSession() : null;
  // Without an OAuth client in this build there is nothing to sign in with: no block at all.
  $('googleBlock').hidden = !gemini || (!isConfigured() && !session);
  $('googleOut').hidden = !!session;
  $('googleIn').hidden = !session;
  $('keyField').hidden = !!session;
  if (session) {
    const who = $('googleWho');
    who.replaceChildren();
    const [before, after] = t('googleSignedIn', '{email}').split('{email}');
    const b = document.createElement('b');
    b.textContent = session.email || 'Google';
    who.append(before, b, after ?? '');
    return;
  }
  $('googleSignIn').disabled = false;
  $('googleNote').textContent = t('googleOrKey');
  $('googleNote').classList.remove('err');
}

$('googleSignIn').addEventListener('click', async () => {
  $('googleSignIn').disabled = true;
  let failure = '';
  try {
    await signIn();
  } catch (e) {
    // Closing Google's window is not an error worth showing.
    if (!/cancel|closed|did not approve/i.test(e.message)) failure = t('googleSignInFailed', e.message);
  }
  await renderGoogle();
  if (failure) {
    $('googleNote').textContent = failure;
    $('googleNote').classList.add('err');
  }
});

$('googleSignOut').addEventListener('click', async () => {
  await signOut();
  renderGoogle();
});

function keyUrlForCustom() {
  const u = settings.customBaseUrl || '';
  if (u.includes('groq')) return 'https://console.groq.com/keys';
  return 'https://openrouter.ai/keys';
}

for (const preset of PRESETS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = preset.label;
  b.addEventListener('click', async () => {
    $('baseUrl').value = preset.url;
    await update({ customBaseUrl: preset.url });
    renderProviderFields();
  });
  $('presets').append(b);
}

$('baseUrl').addEventListener('change', async () => {
  await update({ customBaseUrl: $('baseUrl').value.trim() });
  renderProviderFields();
});

$('apiKey').addEventListener('change', async () => {
  keys = await saveKeys({ [settings.provider]: $('apiKey').value.trim() });
  status(t('saved'), 'saved');
});

$('toggleKey').addEventListener('click', () => {
  const input = $('apiKey');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  $('toggleKey').textContent = show ? t('hide') : t('show');
});

// ---------- model ----------

// Typed by hand until the provider's list is loaded, then picked from a select: a datalist would
// filter its options by the name already in the field and show only that one.
const OTHER_MODEL = '\u0000other';

function showModelInput() {
  $('modelSelect').hidden = true;
  $('modelSelect').replaceChildren();
  $('model').hidden = false;
}

function showModelSelect(models) {
  if (!models.length) return showModelInput();
  const current = $('model').value.trim();
  const select = $('modelSelect');
  const names = current && !models.includes(current) ? [current, ...models] : models;
  select.replaceChildren(...names.map((m) => new Option(m, m, false, m === current)));
  select.append(new Option(t('modelOther'), OTHER_MODEL));
  if (!current) select.selectedIndex = 0;
  select.hidden = false;
  $('model').hidden = true;
  if (!current) select.dispatchEvent(new Event('change'));
}

$('modelSelect').addEventListener('change', () => {
  const value = $('modelSelect').value;
  if (value === OTHER_MODEL) {
    showModelInput();
    $('model').focus();
    return;
  }
  $('model').value = value;
  $('model').dispatchEvent(new Event('change'));
});

$('model').addEventListener('change', async () => {
  await update({ models: { ...settings.models, [settings.provider]: $('model').value.trim() } });
});

// A custom server needs host permission so the background worker can reach it.
// Must be called synchronously inside a click handler (user gesture).
function ensureCustomPermission() {
  if (settings.provider !== 'custom') return Promise.resolve(true);
  let url;
  try {
    url = new URL($('baseUrl').value.trim());
  } catch {
    return Promise.resolve(false);
  }
  // Built-in patterns have no port, so they cover every port of that host.
  const covered = BUILTIN_ORIGINS.some((o) => {
    const b = new URL(o);
    return b.protocol === url.protocol && b.hostname === url.hostname;
  });
  if (covered) return Promise.resolve(true);
  return chrome.permissions.request({ origins: [`${url.origin}/*`] });
}

async function flushFields() {
  keys = await saveKeys({ [settings.provider]: $('apiKey').value.trim() });
  const patch = { models: { ...settings.models, [settings.provider]: $('model').value.trim() } };
  if (settings.provider === 'custom') patch.customBaseUrl = $('baseUrl').value.trim();
  settings = await saveSettings(patch);
}

$('loadModels').addEventListener('click', async () => {
  const granted = ensureCustomPermission();
  const btn = $('loadModels');
  btn.disabled = true;
  status(t('loadingModels'));
  try {
    if (!(await granted)) return status(t('noServerAccess'), 'err');
    await flushFields();
    const res = await chrome.runtime.sendMessage({
      type: 'list-models',
      provider: settings.provider,
      key: keys[settings.provider],
      baseUrl: settings.customBaseUrl,
    });
    if (!res?.ok) return status([res?.error, res?.hint].filter(Boolean).join('\n'), 'err');
    showModelSelect(res.models);
    status(t('modelsFound', res.models.length), 'ok');
  } finally {
    btn.disabled = false;
  }
});

$('test').addEventListener('click', async () => {
  const granted = ensureCustomPermission();
  const btn = $('test');
  btn.disabled = true;
  status(t('checking'));
  try {
    if (!(await granted)) return status(t('noServerAccess'), 'err');
    await flushFields();
    const t0 = performance.now();
    const res = await chrome.runtime.sendMessage({ type: 'translate', text: 'The quick brown fox jumps over the lazy dog.', noHistory: true });
    const ms = Math.round(performance.now() - t0);
    if (!res?.ok) return status([res?.error, res?.hint].filter(Boolean).join('\n'), 'err');
    const sample = res.items.map((i) => `${i.code}: ${i.text}`).join('\n');
    status(`${t('works', (ms / 1000).toFixed(1))}\n${sample}`, 'ok');
  } finally {
    btn.disabled = false;
  }
});

// ---------- languages ----------

function renderLangs() {
  const list = $('langList');
  list.replaceChildren();
  const codes = settings.targetLangs;
  if (!codes.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = t('langsEmpty');
    list.append(li);
  }
  codes.forEach((code, i) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = UI.langName(code);
    const c = document.createElement('code');
    c.textContent = code;
    c.title = UI.langName(code);
    const up = smallButton('up', t('moveUp'), i === 0, () => move(i, -1));
    const down = smallButton('down', t('moveDown'), i === codes.length - 1, () => move(i, 1));
    const del = smallButton('close', t('remove'), false, () => update({ targetLangs: codes.filter((x) => x !== code) }).then(renderLangs));
    li.append(c, name, up, down, del);
    list.append(li);
  });

  const select = $('langAdd');
  select.replaceChildren();
  const options = UI.LANGUAGE_CODES.filter((c) => !codes.includes(c))
    .map((c) => ({ c, n: UI.langName(c) }))
    .sort((a, b) => a.n.localeCompare(b.n));
  for (const { c, n } of options) select.append(new Option(`${n} (${c})`, c));
}

function smallButton(icon, title, disabled, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pg-icon-btn';
  b.innerHTML = UI.ICONS[icon];
  b.setAttribute('aria-label', title);
  b.title = title;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

async function move(i, delta) {
  const codes = [...settings.targetLangs];
  [codes[i], codes[i + delta]] = [codes[i + delta], codes[i]];
  await update({ targetLangs: codes });
  renderLangs();
}

$('langAddBtn').addEventListener('click', async () => {
  const code = $('langAdd').value;
  if (!code || settings.targetLangs.includes(code)) return;
  await update({ targetLangs: [...settings.targetLangs, code] });
  renderLangs();
});

// ---------- behaviour ----------

$('hideSource').checked = settings.hideSourceLang;
$('hideSource').addEventListener('change', (e) => update({ hideSourceLang: e.target.checked }));
$('dictionary').checked = settings.dictionary;
$('dictionary').addEventListener('change', (e) => update({ dictionary: e.target.checked }));
$('keepHistory').checked = settings.history;
$('keepHistory').addEventListener('change', (e) => update({ history: e.target.checked }));
$('reportsSection').hidden = !SENTRY_DSN;
$('errorReports').checked = settings.errorReports;
$('errorReports').addEventListener('change', (e) => update({ errorReports: e.target.checked }));
for (const r of document.querySelectorAll('input[name=trigger]')) {
  r.checked = r.value === settings.trigger;
  r.addEventListener('change', () => update({ trigger: r.value }));
}
$('shortcuts').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});

renderProviders();
renderProviderFields();
renderLangs();
