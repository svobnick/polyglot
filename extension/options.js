import { PROVIDERS, LANGUAGE_CODES, loadSettings, saveSettings, loadKeys, saveKeys } from './shared/settings.js';

const UI = globalThis.PolyUI;
const $ = (id) => document.getElementById(id);

const style = document.createElement('style');
style.textContent = UI.CSS;
document.head.prepend(style);

const PROVIDER_INFO = {
  gemini: {
    tag: 'бесплатно',
    free: true,
    hint: 'Бесплатный ключ: войдите в Google AI Studio своим Google-аккаунтом и нажмите «Create API key». Карта не нужна.',
  },
  openai: {
    tag: 'платный API',
    hint: 'Подписка ChatGPT (Free или Plus) не даёт API-ключ: нужен отдельный баланс на platform.openai.com.',
  },
  anthropic: {
    tag: 'платный API',
    hint: 'Подписка Claude (Free или Pro) не даёт API-ключ: нужен отдельный баланс в console.anthropic.com.',
  },
  custom: {
    tag: 'OpenRouter, Groq, Ollama',
    free: true,
    hint: 'Любой сервер с OpenAI-совместимым API. На OpenRouter есть бесплатные модели (с суффиксом :free), у Groq — бесплатный тариф, Ollama и LM Studio работают локально без ключа.',
  },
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
  status('Сохранено', 'saved');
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
    title.textContent = p.label;
    const tag = document.createElement('span');
    tag.textContent = PROVIDER_INFO[id].tag;
    if (PROVIDER_INFO[id].free) tag.className = 'free';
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
  $('apiKey').placeholder = p.needsKey ? 'Вставьте ключ' : 'Не нужен для локальных серверов';
  $('model').value = settings.models[id] || '';
  $('model').placeholder = id === 'custom' ? 'например, meta-llama/llama-3.3-70b-instruct:free' : p.defaultModel;
  $('modelList').replaceChildren();
  status('');
}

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
  status('Сохранено', 'saved');
});

$('toggleKey').addEventListener('click', () => {
  const input = $('apiKey');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  $('toggleKey').textContent = show ? 'Скрыть' : 'Показать';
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
  status('Загружаю список моделей…');
  try {
    if (!(await granted)) return status('Нет доступа к адресу сервера.', 'err');
    await flushFields();
    const res = await chrome.runtime.sendMessage({
      type: 'list-models',
      provider: settings.provider,
      key: keys[settings.provider],
      baseUrl: settings.customBaseUrl,
    });
    if (!res?.ok) return status([res?.error, res?.hint].filter(Boolean).join('\n'), 'err');
    const list = $('modelList');
    list.replaceChildren(...res.models.map((m) => Object.assign(document.createElement('option'), { value: m })));
    status(`Найдено моделей: ${res.models.length}. Кликните в поле «Модель», чтобы выбрать.`, 'ok');
  } finally {
    btn.disabled = false;
  }
});

$('test').addEventListener('click', async () => {
  const granted = ensureCustomPermission();
  const btn = $('test');
  btn.disabled = true;
  status('Проверяю…');
  try {
    if (!(await granted)) return status('Нет доступа к адресу сервера.', 'err');
    await flushFields();
    const t0 = performance.now();
    const res = await chrome.runtime.sendMessage({ type: 'translate', text: 'The quick brown fox jumps over the lazy dog.' });
    const ms = Math.round(performance.now() - t0);
    if (!res?.ok) return status([res?.error, res?.hint].filter(Boolean).join('\n'), 'err');
    const sample = res.items.map((i) => `${i.code}: ${i.text}`).join('\n');
    status(`Работает (${(ms / 1000).toFixed(1)} с)\n${sample}`, 'ok');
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
    li.textContent = 'Добавьте хотя бы один язык';
    list.append(li);
  }
  codes.forEach((code, i) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = UI.langName(code);
    const c = document.createElement('code');
    c.textContent = code;
    const up = smallButton('↑', 'Выше', i === 0, () => move(i, -1));
    const down = smallButton('↓', 'Ниже', i === codes.length - 1, () => move(i, 1));
    const del = smallButton('✕', 'Удалить', false, () => update({ targetLangs: codes.filter((x) => x !== code) }).then(renderLangs));
    li.append(name, c, up, down, del);
    list.append(li);
  });

  const select = $('langAdd');
  select.replaceChildren();
  const options = LANGUAGE_CODES.filter((c) => !codes.includes(c))
    .map((c) => ({ c, n: UI.langName(c) }))
    .sort((a, b) => a.n.localeCompare(b.n));
  for (const { c, n } of options) select.append(new Option(`${n} (${c})`, c));
}

function smallButton(label, title, disabled, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pg-icon-btn';
  b.textContent = label;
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
