// Every locale has the keys of the default one, the same placeholders, and a "locale" code that
// Intl understands.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'extension', '_locales');
const read = (l) => JSON.parse(fs.readFileSync(path.join(DIR, l, 'messages.json'), 'utf8'));
const args = (m) => [...new Set(m.match(/\$ARG\d\$/g) || [])].sort().join(',');

const en = read('en');
const errors = [];
const locales = fs.readdirSync(DIR).sort();
for (const l of locales) {
  const m = read(l);
  const keys = Object.keys(m);
  for (const k of Object.keys(en)) {
    if (!m[k]?.message) errors.push(`${l}: missing ${k}`);
    else if (args(m[k].message) !== args(en[k].message)) errors.push(`${l}: placeholders differ in ${k}`);
  }
  for (const k of keys) if (!en[k]) errors.push(`${l}: extra key ${k}`);
  try {
    new Intl.DisplayNames([m.locale.message], { type: 'language' });
  } catch {
    errors.push(`${l}: bad locale code ${m.locale?.message}`);
  }
}
console.log(`locales: ${locales.join(' ')}`);
if (errors.length) {
  console.log(errors.join('\n'));
  process.exitCode = 1;
}
