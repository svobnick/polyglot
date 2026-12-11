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

function renderLangs() {
  const box = $('langs');
  box.replaceChildren();
  for (const code of settings.targetLangs) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = code;
    chip.title = UI.langName(code);
    box.append(chip);
  }
}
renderLangs();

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
$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  const id = ++req;
  const out = $('out');
  out.hidden = false;
  $('go').disabled = true;
  $('src').textContent = t('translating');
  UI.renderLoading(out, settings.targetLangs);
  const res = await chrome.runtime.sendMessage({ type: 'translate', text });
  if (id !== req) return;
  $('go').disabled = false;
  if (res?.ok) {
    $('src').textContent = res.source ? t('sourceLang', UI.langName(res.source)) : '';
    UI.renderResult(out, res);
  } else {
    $('src').textContent = '';
    UI.renderError(out, res || { error: t('errNoResponse') }, () => chrome.runtime.openOptionsPage());
  }
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'sync' && changes.settings) {
    settings = await loadSettings();
    renderLangs();
  }
});
