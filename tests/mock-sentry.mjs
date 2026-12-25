// Every copy of the extension that the scripts here load reports to the mock server, never to the
// real Sentry project.
import fs from 'node:fs';
import path from 'node:path';

export function mockSentry(ext, port) {
  const file = path.join(ext, 'shared', 'report.js');
  const source = fs.readFileSync(file, 'utf8');
  const mocked = source.replace(/SENTRY_DSN = '[^']*'/, `SENTRY_DSN = 'http://testkey@127.0.0.1:${port}/42'`);
  if (mocked === source) throw new Error('no SENTRY_DSN to replace in shared/report.js');
  fs.writeFileSync(file, mocked);
}
