#!/usr/bin/env python3
"""Publish an in-app update: copies the built APK to updates/Judo.apk and writes updates/latest.json
(versionCode/versionName are read from android/app/build.gradle.kts). Commit + push both files; every installed copy of the
app that has a lower versionCode then offers the update when it is opened.
Usage: python3 tools/publish_update.py [--notes "line 1" "line 2" ...]  (APK: android/app/build/outputs/apk/debug/app-debug.apk)
The APK must be signed with the SAME key as the installed app, otherwise Android refuses to install it as an update."""
import hashlib, json, re, shutil, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
g = (root / 'android/app/build.gradle.kts').read_text()
code = int(re.search(r'versionCode\s*=\s*(\d+)', g).group(1)); name = re.search(r'versionName\s*=\s*"([^"]+)"', g).group(1)
apk = root / 'android/app/build/outputs/apk/debug/app-debug.apk'
notes = sys.argv[sys.argv.index('--notes') + 1:] if '--notes' in sys.argv else []
dst = root / 'updates/Judo.apk'; dst.parent.mkdir(exist_ok=True); shutil.copyfile(apk, dst)
data = dst.read_bytes()
manifest = {'versionCode': code, 'versionName': name, 'notes': notes,
            'apk': 'https://raw.githubusercontent.com/AliHasan122519/JUDO-/HEAD/updates/Judo.apk',
            'sha256': hashlib.sha256(data).hexdigest(), 'size': len(data)}
(root / 'updates/latest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(manifest, ensure_ascii=False, indent=2))
