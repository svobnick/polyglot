import { loadSettings } from './shared/settings.js';
import { loadHistory, removeEntry } from './shared/history.js';

const UI = globalThis.PolyUI;
const t = UI.t;
UI.localize();
document.documentElement.lang = t('locale');
const $ = (id) => document.getElementById(id);

$('settings').innerHTML = UI.ICONS.gear;
$('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());

const isMac = /Mac/i.test(navigator.platform);
$('go').querySelector('kbd').textContent = isMac ? '⌘↵' : 'Ctrl+↵';

let settings = await loadSettings();


const input = $('input');
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    $('form').requestSubmit();
  }
});

let req = 0;
const RECENT = 5;

// After a translation the input folds into the source row above the results, as in a
// dictionary; the pencil there brings it back, with the recent translations under it.
function show(text, result) {
  $('form').hidden = true;
  $('out').hidden = false;
  $('recent').hidden = true;
  UI.renderResult($('out'), result, {
    onSource: (code) => run(text, code),
    onEdit: () => {
      $('form').hidden = false;
      $('out').hidden = true;
      renderRecent();
      input.focus();
      input.select();
    },
  });
}

async function run(text, source = '') {
  const id = ++req;
  const out = $('out');
  out.hidden = false;
  $('recent').hidden = true;
  $('go').disabled = true;
  $('src').textContent = t('translating');
  UI.renderLoading(out, settings.targetLangs);
  const res = await chrome.runtime.sendMessage({ type: 'translate', text, source });
  if (id !== req) return;
  $('go').disabled = false;
  $('src').textContent = '';
  if (res?.ok) {
    show(text, res);
  } else {
    $('form').hidden = false;
    UI.renderError(out, res || { error: t('errNoResponse') }, () => chrome.runtime.openOptionsPage());
  }
}

// The last few translations, one click to open again without asking the model.
async function renderRecent() {
  const entries = (await loadHistory()).slice(0, RECENT);
  const list = $('recentList');
  list.replaceChildren();
  for (const entry of entries) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'recent-open';
    const code = document.createElement('span');
    code.className = 'pg-code';
    code.textContent = entry.result.source || '?';
    const text = document.createElement('span');
    text.className = 'recent-text';
    text.textContent = entry.text.replace(/\s+/g, ' ');
    b.title = entry.text;
    b.append(code, text);
    b.addEventListener('click', () => {
      req++;
      input.value = entry.text;
      show(entry.text, entry.result);
    });
    // Removes the entry at once, no confirmation: for something that landed there by accident.
    const del = UI.iconButton('close', t('historyDelete'), async () => {
      await removeEntry(entry.id);
      renderRecent();
    });
    del.classList.add('recent-del');
    li.append(b, del);
    list.append(li);
  }
  $('recent').hidden = !entries.length || !$('out').hidden;
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (text) run(text);
});

// Pre-fill with the page selection, if any, and translate it. This runs last: with the form's
// submit handler not yet attached, a submit would reload the popup, again and again.
try {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id != null) {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.getSelection()?.toString() || '',
    });
    const text = (res?.result || '').trim();
    if (text) {
      input.value = text.slice(0, 5000);
      run(input.value);
    }
  }
} catch {
  /* restricted page (chrome://, Web Store) */
}

renderRecent();

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'sync' && changes.settings) {
    settings = await loadSettings();
  }
});
