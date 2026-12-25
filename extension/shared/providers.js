// LLM provider adapters. Each one turns (system, user) into the model's text reply.

const TIMEOUT_MS = 45_000;
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String));

export class ProviderError extends Error {
  constructor(message, { status, hint } = {}) {
    super(message);
    this.status = status;
    this.hint = hint;
  }
}

// The model answered, but nothing can be made of it: worth asking once more.
export class ReplyError extends ProviderError {
  constructor(message, { reason, hint, raw = '', finish = '' } = {}) {
    super(message, { hint });
    this.reason = reason;
    this.raw = raw;
    this.finish = finish;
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
    if (e.name === 'AbortError') throw new ProviderError(t('errTimeout'), { hint: t('hintTimeout'), status: 'timeout' });
    throw new ProviderError(t('errConnect', new URL(url).host), { hint: t('hintConnect') });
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
    if (res.status === 401 || res.status === 403) hint = t('hintAuth');
    else if (res.status === 429) hint = t('hintRateLimit');
    else if (res.status === 404) hint = t('hintNotFound');
    throw new ProviderError(`${res.status}: ${apiMsg || res.statusText}`, { status: res.status, hint });
  }
  return data;
}

// ---- chat completions ----

// Gemini takes either an API key or a Google sign-in (an OAuth token billed to the project).
function geminiHeaders(key, google) {
  return google?.token
    ? { authorization: `Bearer ${google.token}`, 'x-goog-user-project': google.projectId }
    : { 'x-goog-api-key': key };
}

async function gemini({ model, key, google, system, user, schema }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const data = await request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...geminiHeaders(key, google) },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature: 0.2,
        ...(schema ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {}),
      },
    }),
  });
  const cand = data?.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text) {
    const reason = cand?.finishReason || data?.promptFeedback?.blockReason || t('reasonEmpty');
    const finish = cand?.finishReason || data?.promptFeedback?.blockReason || '';
    throw new ReplyError(t('errGeminiNoText', reason), { reason: 'empty', finish });
  }
  return { text, finish: cand.finishReason };
}

// jsonObject: what to fall back on where there is no schema, for servers known to take it.
async function openaiLike({ baseUrl, model, key, system, user, schema, jsonObject }) {
  const format = schema
    ? { type: 'json_schema', json_schema: { name: 'translations', strict: true, schema } }
    : jsonObject && { type: 'json_object' };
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
      ...(format ? { response_format: format } : {}),
    }),
  });
  const choice = data?.choices?.[0];
  const text = choice?.message?.content;
  if (!text) throw new ReplyError(t('errEmptyReply'), { reason: 'empty', finish: choice?.finish_reason });
  return { text, finish: choice.finish_reason };
}

// Current Claude models think before answering by default, and Opus 5.5 and Fable cannot turn it
// off: a few words then take tens of seconds. Low effort keeps the reply quick. Older models
// (Sonnet 4.5, Haiku 4.5 and before) reject the field, and they do not think unless asked.
const EFFORT_MODELS = /claude-(opus-4-[5-9]|sonnet-4-[6-9]|(opus|sonnet|haiku)-[5-9]|fable|mythos)/;

async function anthropic({ model, key, system, user, schema }) {
  const output = {
    ...(EFFORT_MODELS.test(model) ? { effort: 'low' } : {}),
    ...(schema ? { format: { type: 'json_schema', schema } } : {}),
  };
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
      max_tokens: 8192, // thinking counts toward it
      ...(Object.keys(output).length ? { output_config: output } : {}),
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });
  const text = (data?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (!text) throw new ReplyError(t('errEmptyReply'), { reason: 'empty', finish: data?.stop_reason });
  return { text, finish: data.stop_reason };
}

// The models that refused a schema, so that they are not asked twice every time.
const noSchema = new Set();

// Returns { text, finish }. schema is the shape the reply should have: a provider that can hold the
// model to it does, so the JSON cannot come out broken.
// google: { token, projectId } when the person signed in with Google instead of pasting a key.
export async function complete(settings, keys, { system, user, schema }, google = null) {
  const provider = settings.provider;
  const model = (settings.models?.[provider] || '').trim();
  const key = (keys[provider] || '').trim();
  if (!model) throw new ProviderError(t('errNoModel'), { hint: t('hintNoModel'), status: 'config' });
  if (provider !== 'custom' && !key && !(provider === 'gemini' && google?.token)) {
    throw new ProviderError(t('errNoKey'), { hint: t('hintNoKey'), status: 'config' });
  }
  const send = (schema) => {
    const request = { model, key, system, user, schema };
    switch (provider) {
      case 'gemini':
        return gemini({ ...request, google });
      case 'openai':
        return openaiLike({ ...request, baseUrl: 'https://api.openai.com/v1', jsonObject: true });
      case 'anthropic':
        return anthropic(request);
      case 'custom':
        if (!settings.customBaseUrl) throw new ProviderError(t('errNoServer'), { status: 'config' });
        return openaiLike({ ...request, baseUrl: settings.customBaseUrl });
      default:
        throw new ProviderError(t('errUnknownProvider', provider));
    }
  };

  const id = JSON.stringify([provider, model, provider === 'custom' ? settings.customBaseUrl : '']);
  if (noSchema.has(id)) return send(null);
  try {
    return await send(schema);
  } catch (e) {
    // An older model or a server that cannot take a schema refuses the whole request: ask again
    // without one, the prompt asks for JSON anyway.
    if (e.status !== 400 && e.status !== 422) throw e;
    const reply = await send(null);
    noSchema.add(id);
    return { ...reply, schemaRefused: e.status };
  }
}

// ---- model listing (for the options page) ----

export async function listModels(provider, key, baseUrl, google = null) {
  key = (key || '').trim();
  switch (provider) {
    case 'gemini': {
      const data = await request('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        headers: geminiHeaders(key, google),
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
