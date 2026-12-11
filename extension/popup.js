import { loadSettings } from './shared/settings.js';

const UI = globalThis.PolyUI;
const t = UI.t;
UI.localize();
document.documentElement.lang = t('locale');
const $ = (id) => document.getElementById(id);

const style = document.createElement('style');
style.textContent = UI.CSS;
document.head.prepend(style);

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

// Pre-fill with the page selection, if any.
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
      $('form').requestSubmit();
    }
  }
} catch {
  /* restricted page (chrome://, Web Store) */
}

let req = 0;

// After a translation the input folds into the source row above the results, as in a
// dictionary; the pencil there brings it back.
async function run(text, source = '') {
  const id = ++req;
  const out = $('out');
  out.hidden = false;
  $('go').disabled = true;
  $('src').textContent = t('translating');
  UI.renderLoading(out, settings.targetLangs);
  const res = await chrome.runtime.sendMessage({ type: 'translate', text, source });
  if (id !== req) return;
  $('go').disabled = false;
  $('src').textContent = '';
  if (res?.ok) {
    $('form').hidden = true;
    UI.renderResult(out, res, {
      onSource: (code) => run(text, code),
      onEdit: () => {
        $('form').hidden = false;
        input.focus();
        input.select();
      },
    });
  } else {
    $('form').hidden = false;
    UI.renderError(out, res || { error: t('errNoResponse') }, () => chrome.runtime.openOptionsPage());
  }
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (text) run(text);
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'sync' && changes.settings) {
    settings = await loadSettings();
  }
});
