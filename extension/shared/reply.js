// The model's answer: the shape that is asked for, and what is made of what comes back.
import { ReplyError } from './providers.js';

const t = (key) => chrome.i18n.getMessage(key);

// For providers that can hold a model to a schema. Strict modes want every key listed and required,
// so it is made for the languages of the request.
export function replySchema(targets) {
  const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
  const string = { type: 'string' };
  const entry = object({ text: string, alts: { type: 'array', items: string }, roman: string });
  return object({
    source: string,
    source_roman: string,
    translations: object(Object.fromEntries(targets.map((code) => [code, entry]))),
  });
}

// After a quote that ends a string, JSON can only go on like this.
const CLOSES = /\s*(?:[,:}\]]|$)/y;

function parse(json) {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// Reads the object that starts at s[start], mending on the way what models get wrong: quotes and
// line breaks left bare inside a string, stray backslashes, commas before a closing bracket, the
// last brace forgotten. Null when it still does not parse.
function readObject(s, start) {
  let out = '';
  let depth = 0;
  let inString = false;
  for (let i = start; i < s.length; i++) {
    let c = s[i];
    if (inString) {
      if (c === '\\') {
        const next = s[i + 1] || '';
        if (next && '"\\/bfnrtu'.includes(next)) {
          out += c + next;
          i++;
        } else if (next !== "'") {
          out += '\\\\'; // a backslash of the text itself
        }
        continue;
      }
      if (c === '"') {
        CLOSES.lastIndex = i + 1;
        if (CLOSES.test(s)) inString = false;
        else c = '\\"';
      } else if (c < ' ') {
        c = JSON.stringify(c).slice(1, -1);
      }
    } else if (c === '"') {
      inString = true;
    } else if (c === '{' || c === '[') {
      depth++;
    } else if (c === '}' || c === ']') {
      out = out.replace(/,\s*$/, '') + c;
      if (--depth) continue;
      return parse(out);
    }
    out += c;
  }
  // Only the last brace is missing: everything inside the object is whole.
  return depth === 1 && !inString && /\}\s*$/.test(out) ? parse(`${out}}`) : null;
}

const hasTranslations = (value) =>
  typeof value?.translations === 'object' &&
  Object.values(value.translations || {}).some((entry) => (typeof entry === 'string' ? entry : entry?.text));

export function parseReply(raw) {
  // Reasoning models behind OpenAI-compatible servers put their thinking, braces and all, first.
  const s = String(raw)
    .replace(/^\s*<think(ing)?>[\s\S]*?<\/think(ing)?>/i, '')
    .replace(/\s*```\s*$/, '');
  if (!s.includes('{')) throw new ReplyError(t('errNotJson'), { reason: 'not-json', hint: t('hintOtherModel'), raw });
  let reason = 'bad-json';
  for (let start = s.indexOf('{'); start !== -1; start = s.indexOf('{', start + 1)) {
    const value = readObject(s, start);
    if (hasTranslations(value)) return value;
    if (value) reason = 'no-translations';
  }
  throw new ReplyError(t('errBadJson'), { reason, hint: t('hintRetry'), raw });
}
