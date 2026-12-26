#!/usr/bin/env python3
"""Build the client install zip (MuscleHouse-GymOS-v<version>.zip) from the committed code.

Leaves out everything the gym doesn't need: the demo data seeder, tests,
the Android project, release files and developer-only npm scripts. Run from the
repository root:  python3 release-pc/make-client-zip.py 1.0
"""
import io, json, re, subprocess, sys, zipfile

version = sys.argv[1] if len(sys.argv) > 1 else '1.0'
out = f'release-pc/MuscleHouse-GymOS-v{version}.zip'
prefix = 'GymOS-app/'

EXCLUDE = ('kiosk-android/', 'release-pc/', 'tests/', 'plans-showcase/', '.claude/')
EXCLUDE_FILES = {'scripts/seed-demo.ts', 'vitest.config.mts', 'docs/TESTING.md', '.gitattributes'}
DEV_SCRIPTS = {'dev', 'db:seed-demo', 'test', 'test:e2e', 'typecheck', 'lint'}


def patch(name, data):
    if name == 'package.json':
        pkg = json.loads(data)
        for k in DEV_SCRIPTS:
            pkg['scripts'].pop(k, None)
        return (json.dumps(pkg, indent=2) + '\n').encode()
    text = data.decode()
    if name == '.env.example':
        # Data lives next to the app folder (C:\\GymOS\\gym-os-data), so replacing the app never touches it.
        assert 'GYM_OS_DATA_DIR=./gym-os-data' in text
        text = text.replace('GYM_OS_DATA_DIR=./gym-os-data', 'GYM_OS_DATA_DIR=../gym-os-data')
    if name == 'README.md':
        text = '\n'.join(l for l in text.split('\n')
                         if not re.search(r'npm (run )?(dev|test|db:seed-demo|test:e2e)\b', l))
    if name == 'docs/DEPLOYMENT.md':
        text = re.sub(r'## 10\. Demo installation vs production\n.*?(?=\n## 11\.)',
                      '## 10. Starting fresh\n\nThis package contains no demo or sample data. A new installation starts '
                      'empty: enter the gym\'s real settings, plans and terms in the admin panel.\n'
                      'To wipe all records later, run **`init-production.bat`** with the server stopped (it backs up '
                      'first; add `--keep-config` to keep settings, plans, terms and accounts).\n',
                      text, flags=re.S)
    return text.encode()


raw = subprocess.run(['git', 'archive', '--format=zip', 'HEAD'], check=True, capture_output=True).stdout
src = zipfile.ZipFile(io.BytesIO(raw))
kept = 0
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as dst:
    for info in src.infolist():
        n = info.filename
        if n.startswith(EXCLUDE) or n in EXCLUDE_FILES or n.endswith('/'):
            continue
        data = src.read(n)
        if n in ('package.json', '.env.example', 'README.md', 'docs/DEPLOYMENT.md'):
            data = patch(n, data)
        dst.writestr(zipfile.ZipInfo(prefix + n, info.date_time), data, zipfile.ZIP_DEFLATED)
        kept += 1
print(f'{out}: {kept} files')
