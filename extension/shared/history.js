// History of translations, newest first, in storage.local only. Each entry keeps the whole
// result, so opening it again shows the translation without asking the model.

const STORE_KEY = 'history';
export const HISTORY_LIMIT = 200;

export async function loadHistory() {
  const { [STORE_KEY]: list } = await chrome.storage.local.get(STORE_KEY);
  return Array.isArray(list) ? list : [];
}

async function save(list) {
  await chrome.storage.local.set({ [STORE_KEY]: list });
}

// Writes one at a time: two translations finishing together must not drop each other.
let queue = Promise.resolve();
function serial(fn) {
  queue = queue.then(fn, fn);
  return queue;
}

// The same text again moves to the top with its newest result.
export function addEntry(result) {
  return serial(async () => {
    const text = result.original?.text || '';
    if (!text) return;
    const { provider, ...kept } = result;
    const entry = { id: crypto.randomUUID(), at: Date.now(), text, result: kept };
    const list = (await loadHistory()).filter((e) => e.text !== text);
    await save([entry, ...list].slice(0, HISTORY_LIMIT));
  });
}

export function removeEntry(id) {
  return serial(async () => save((await loadHistory()).filter((e) => e.id !== id)));
}

export function clearHistory() {
  return serial(() => chrome.storage.local.remove(STORE_KEY));
}
