// Settings shared by the background worker, popup and options page.
// Non-secret settings live in storage.sync (follow the user across browsers);
// API keys live in storage.local only and never leave this machine except to the chosen provider.

export const PROVIDERS = {
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash-lite',
    keyUrl: 'https://aistudio.google.com/apikey',
    needsKey: true,
  },
  openai: {
    label: 'OpenAI (ChatGPT)',
    defaultModel: 'gpt-4.1-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    needsKey: true,
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    defaultModel: 'claude-haiku-5-5',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    needsKey: true,
  },
  custom: {
    label: 'OpenAI-compatible', // shown localized by the options page
    defaultModel: '',
    keyUrl: 'https://openrouter.ai/keys',
    needsKey: false,
  },
};

export const DEFAULT_SETTINGS = {
  provider: 'gemini',
  models: Object.fromEntries(Object.entries(PROVIDERS).map(([id, p]) => [id, p.defaultModel])),
  customBaseUrl: 'https://openrouter.ai/api/v1',
  targetLangs: ['ru', 'en'],
  hideSourceLang: true,
  dictionary: true,
  trigger: 'icon', // 'icon' | 'instant' | 'off'
};

export const DEFAULT_KEYS = { gemini: '', openai: '', anthropic: '', custom: '' };

export const LANGUAGE_CODES = [
  'en', 'ru', 'uk', 'be', 'de', 'fr', 'es', 'it', 'pt', 'pt-BR', 'pl', 'cs', 'sk', 'nl', 'sv', 'nb',
  'da', 'fi', 'is', 'et', 'lv', 'lt', 'hu', 'ro', 'bg', 'sr', 'hr', 'bs', 'sl', 'mk', 'sq', 'el',
  'tr', 'az', 'ka', 'hy', 'kk', 'uz', 'ky', 'tg', 'tk', 'mn', 'he', 'ar', 'fa', 'ur', 'hi', 'bn',
  'pa', 'gu', 'mr', 'ta', 'te', 'kn', 'ml', 'si', 'ne', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'vi',
  'th', 'lo', 'km', 'my', 'id', 'ms', 'tl', 'sw', 'am', 'af', 'zu', 'ca', 'eu', 'gl', 'ga', 'cy',
  'la', 'eo', 'yi',
];

export async function loadSettings() {
  const stored = await chrome.storage.sync.get('settings');
  const s = stored.settings || {};
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    models: { ...DEFAULT_SETTINGS.models, ...(s.models || {}) },
  };
}

export async function saveSettings(patch) {
  const current = await loadSettings();
  const next = { ...current, ...patch };
  await chrome.storage.sync.set({ settings: next });
  return next;
}

export async function loadKeys() {
  const stored = await chrome.storage.local.get('keys');
  return { ...DEFAULT_KEYS, ...(stored.keys || {}) };
}

export async function saveKeys(patch) {
  const keys = { ...(await loadKeys()), ...patch };
  await chrome.storage.local.set({ keys });
  return keys;
}

export function langName(code, locale, fallback = code) {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) || fallback;
  } catch {
    return fallback;
  }
}
