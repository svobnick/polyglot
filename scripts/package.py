#!/usr/bin/env python3
"""Build the Web Store zip: dist/polyglot-<version>.zip, from extension/ without the dev "key".

The key pins the extension ID for unpacked copies; the store refuses a manifest that has one and
gives the item its own ID.
"""
import json
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'extension')

manifest = json.load(open(os.path.join(SRC, 'manifest.json'), encoding='utf-8'))
manifest.pop('key', None)
out = os.path.join(ROOT, 'dist', f"polyglot-{manifest['version']}.zip")
os.makedirs(os.path.dirname(out), exist_ok=True)

with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    for base, dirs, files in os.walk(SRC):
        dirs.sort()
        for name in sorted(files):
            path = os.path.join(base, name)
            rel = os.path.relpath(path, SRC)
            if rel == 'manifest.json' or name.startswith('.'):
                continue
            z.write(path, rel)
print(out)
