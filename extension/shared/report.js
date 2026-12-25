// Error reports to the developer's Sentry project. Sent by hand rather than through the SDK, which
// would need a build step: everything that leaves the browser is put together in this file.
// Never the text, the translations, the keys or the address of a page.
import { loadSettings } from './settings.js';

// From Sentry → project settings → Client Keys. Empty: nothing is sent, and the settings page
// offers no switch.
export const SENTRY_DSN = 'https://d1282d091c69898d03e975b45233042f@o4511356274671616.ingest.de.sentry.io/4512661550465104';

const MAX_REPORTS = 10; // in the life of the worker: one broken thing must not flood the project
const sent = new Set();

// Chrome's stack, our own frames only, the oldest first as Sentry wants them.
function frames(stack) {
  const own = chrome.runtime.getURL('');
  return String(stack || '')
    .split('\n')
    .reverse()
    .flatMap((line) => {
      const [, name, url, lineno, colno] = line.match(/^\s*at (?:async )?(?:(.*?) \()?(.+?):(\d+):(\d+)\)?$/) || [];
      if (!url?.startsWith(own)) return [];
      return [{ function: name || '?', filename: `app:///${url.slice(own.length)}`, lineno: +lineno, colno: +colno, in_app: true }];
    });
}

// Never throws: a report must not break what it reports on.
export async function report({ type, value, stack, level = 'error', tags = {}, extra, fingerprint }) {
  try {
    if (!SENTRY_DSN || !(await loadSettings()).errorReports) return;
    const kind = JSON.stringify([type, value, level, tags]);
    if (sent.has(kind) || sent.size >= MAX_REPORTS) return;
    sent.add(kind);

    const manifest = chrome.runtime.getManifest();
    const trace = frames(stack);
    const event = {
      event_id: crypto.randomUUID().replaceAll('-', ''),
      timestamp: new Date().toISOString(),
      platform: 'javascript',
      level,
      release: `polyglot@${manifest.version}`,
      // Only a copy installed from a store has an update_url.
      environment: manifest.update_url ? 'production' : 'development',
      tags: { ...tags, locale: chrome.i18n.getUILanguage() },
      extra,
      fingerprint,
      request: { headers: { 'User-Agent': navigator.userAgent } },
      // Without an address of its own an event gets the sender's, and the city that goes with it.
      user: { ip_address: '0.0.0.0' },
      exception: { values: [{ type, value, stacktrace: trace.length ? { frames: trace } : undefined }] },
    };
    const dsn = new URL(SENTRY_DSN);
    const url = `${dsn.origin}/api${dsn.pathname}/envelope/?sentry_version=7&sentry_key=${dsn.username}`;
    const envelope = [{ event_id: event.event_id, sent_at: event.timestamp }, { type: 'event' }, event];
    // text/plain keeps the request simple, and Sentry answers any origin: no host permission needed.
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      body: envelope.map((part) => JSON.stringify(part)).join('\n'),
    });
  } catch {
    /* nothing to do about it */
  }
}

// A bug: something threw that was not meant to.
export function reportError(error, tags) {
  // A SyntaxError quotes what it could not parse, which may be the person's text.
  const value = error?.name === 'SyntaxError' ? '' : String(error?.message || error).slice(0, 300);
  return report({ type: error?.name || 'Error', value, stack: error?.stack, tags });
}

const KEPT = new Set(['source', 'source_roman', 'translations', 'text', 'alts', 'roman']);

// The shape of a reply that could not be read, without its words: brackets, quotes, commas and the
// keys the prompt asks for stay, anything else turns into "a".
export function shapeOf(reply) {
  const shape = String(reply).replace(/\\["\\/bfnrtu']|[^\s{}[\]":,\\`<>/]+/g, (part) =>
    part[0] === '\\' || KEPT.has(part) ? part : 'a',
  );
  return shape.length > 600 ? `${shape.slice(0, 300)} … ${shape.slice(-300)}` : shape;
}
