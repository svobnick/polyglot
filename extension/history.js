import { loadHistory, removeEntry, clearHistory } from './shared/history.js';

const UI = globalThis.PolyUI;
const t = UI.t;
UI.localize();
const locale = t('locale');
document.documentElement.lang = locale;
const $ = (id) => document.getElementById(id);

const style = document.createElement('style');
style.textContent = UI.CSS;
document.head.prepend(style);

const dayFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

function dayLabel(ts) {
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date(ts)) - start(new Date())) / 86_400_000);
  if (days === 0 || days === -1) {
    const s = relative.format(days, 'day');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  return dayFormat.format(ts);
}

// Search looks at the original and at every translation.
function matches(entry, q) {
  if (!q) return true;
  const hay = [entry.text, ...(entry.result.items || []).flatMap((i) => [i.text, ...(i.alts || [])])];
  return hay.some((s) => String(s).toLowerCase().includes(q));
}

async function render() {
  const all = await loadHistory();
  const q = $('search').value.trim().toLowerCase();
  const entries = all.filter((e) => matches(e, q));
  $('clear').hidden = !all.length;
  $('empty').hidden = !!entries.length;
  $('empty').textContent = all.length ? t('historyNothingFound') : t('historyEmpty');

  const days = $('days');
  days.replaceChildren();
  let group = null;
  let label = '';
  for (const entry of entries) {
    const l = dayLabel(entry.at);
    if (l !== label) {
      label = l;
      group = document.createElement('section');
      group.className = 'day';
      const h = document.createElement('h2');
      h.textContent = l;
      group.append(h);
      days.append(group);
    }
    const card = document.createElement('article');
    card.className = 'entry';
    const head = document.createElement('div');
    head.className = 'entry-head';
    const time = document.createElement('span');
    time.textContent = timeFormat.format(entry.at);
    head.append(
      time,
      UI.iconButton('close', t('historyDelete'), async () => {
        await removeEntry(entry.id);
        render();
      }),
    );
    const body = document.createElement('div');
    UI.renderResult(body, entry.result);
    card.append(head, body);
    group.append(card);
  }
}

$('search').addEventListener('input', render);
$('clear').addEventListener('click', async () => {
  if (!confirm(t('historyClearConfirm'))) return;
  await clearHistory();
  render();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.history) render();
});

render();
