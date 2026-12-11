// LLM provider adapters. Each one turns (system, user) into the model's text reply.

const TIMEOUT_MS = 45_000;

export class ProviderError extends Error {
  constructor(message, { status, hint } = {}) {
    super(message);
    this.status = status;
    this.hint = hint;
  }
}

function trimSlash(url) {
  return (url || '').trim().replace(/\/+$/, '');
}

async function request(url, init) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (e.name === 'AbortError') throw new ProviderError('Модель не ответила за 45 секунд.');
    throw new ProviderError(`Не удалось подключиться к ${new URL(url).host}.`, {
      hint: 'Проверьте адрес сервера и сеть. Для Ollama запустите его с OLLAMA_ORIGINS="chrome-extension://*".',
    });
  } finally {
    clearTimeout(timer);
  }
  const raw = await res.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    const apiMsg =
      data?.error?.message || data?.error?.type || data?.message || (typeof data?.error === 'string' ? data.error : '') || raw.slice(0, 200);
    let hint;
    if (res.status === 401 || res.status === 403) hint = 'Похоже, API-ключ неверный или у него нет доступа к этой модели.';
    else if (res.status === 429) hint = 'Превышен лимит запросов (на бесплатном тарифе он небольшой). Подождите минуту.';
    else if (res.status === 404) hint = 'Модель не найдена. Нажмите «Загрузить список» в настройках и выберите другую.';
    throw new ProviderError(`${res.status}: ${apiMsg || res.statusText}`, { status: res.status, hint });
  }
  return data;
}

// ---- chat completions ----

async function gemini({ model, key, system, user, json }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const data = await request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0.2, ...(json ? { responseMimeType: 'application/json' } : {}) },
    }),
  });
  const cand = data?.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text) {
    const reason = cand?.finishReason || data?.promptFeedback?.blockReason || 'пустой ответ';
    throw new ProviderError(`Gemini не вернул текст (${reason}).`);
  }
  return text;
}

async function openaiLike({ baseUrl, model, key, system, user, json }) {
  const headers = { 'content-type': 'application/json' };
  if (key) headers.authorization = `Bearer ${key}`;
  const data = await request(`${trimSlash(baseUrl)}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new ProviderError('Модель вернула пустой ответ.');
  return text;
}

async function anthropic({ model, key, system, user }) {
  const data = await request('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });
  const text = (data?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (!text) throw new ProviderError('Claude вернул пустой ответ.');
  return text;
}

export async function complete(settings, keys, system, user) {
  const provider = settings.provider;
  const model = (settings.models?.[provider] || '').trim();
  const key = (keys[provider] || '').trim();
  if (!model) throw new ProviderError('Не выбрана модель.', { hint: 'Укажите модель в настройках.', status: 'config' });
  if (provider !== 'custom' && !key) {
    throw new ProviderError('Не указан API-ключ.', { hint: 'Откройте настройки и вставьте ключ.', status: 'config' });
  }
  switch (provider) {
    case 'gemini':
      return gemini({ model, key, system, user, json: true });
    case 'openai':
      return openaiLike({ baseUrl: 'https://api.openai.com/v1', model, key, system, user, json: true });
    case 'anthropic':
      return anthropic({ model, key, system, user });
    case 'custom':
      if (!settings.customBaseUrl) throw new ProviderError('Не указан адрес сервера.', { status: 'config' });
      return openaiLike({ baseUrl: settings.customBaseUrl, model, key, system, user, json: false });
    default:
      throw new ProviderError(`Неизвестный провайдер: ${provider}`);
  }
}

// ---- model listing (for the options page) ----

export async function listModels(provider, key, baseUrl) {
  key = (key || '').trim();
  switch (provider) {
    case 'gemini': {
      const data = await request('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        headers: { 'x-goog-api-key': key },
      });
      return (data?.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((id) => /gemini|gemma/.test(id));
    }
    case 'openai': {
      const data = await request('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${key}` } });
      return (data?.data || []).map((m) => m.id).filter((id) => /^(gpt|o\d|chatgpt)/.test(id) && !/audio|realtime|tts|transcribe|image|search/.test(id));
    }
    case 'anthropic': {
      const data = await request('https://api.anthropic.com/v1/models?limit=100', {
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      });
      return (data?.data || []).map((m) => m.id);
    }
    case 'custom': {
      const headers = key ? { authorization: `Bearer ${key}` } : {};
      const data = await request(`${trimSlash(baseUrl)}/models`, { headers });
      return (data?.data || data?.models || []).map((m) => m.id || m.name).filter(Boolean);
    }
    default:
      return [];
  }
}
