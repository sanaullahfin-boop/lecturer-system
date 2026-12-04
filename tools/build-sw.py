#!/usr/bin/env python3
"""Refreshes the offline file list in sw.js and its cache version (from APP_VERSION in js/core.js).
Big, rarely-used files (PDF reader, Word reader) are NOT pre-downloaded: they are cached the
first time they are used, so a student's first visit stays light."""
import os, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
LAZY = {'js/vendor/pdf.min.js', 'js/vendor/pdf.worker.min.js', 'js/vendor/jszip.min.js'}
# v5.0 lecturer-only tools: stored on the lecturer's device the first time each is opened
# (students never download them, so their first visit stays under 1 MB).
for _p in ['outcomes', 'course-file', 'feedback', 'timetable', 'classroom-tools', 'question-bank', 'merit']:
    LAZY |= {_p + '.html', 'js/' + _p + '.js'}
ver = re.search(r"APP_VERSION = '([^']+)'", open(os.path.join(ROOT, 'js', 'core.js')).read()).group(1)
files = ['./'] + sorted(f for f in os.listdir(ROOT) if f.endswith('.html') and f not in LAZY)
files += ['css/style.css', 'manifest.json'] + sorted('icons/' + f for f in os.listdir(os.path.join(ROOT, 'icons')) if f.endswith('.png'))
files += sorted('js/' + f for f in os.listdir(os.path.join(ROOT, 'js')) if f.endswith('.js') and 'js/' + f not in LAZY)
files += sorted(f for f in ('js/vendor/' + x for x in os.listdir(os.path.join(ROOT, 'js', 'vendor')) if x.endswith('.js')) if f not in LAZY)
p = os.path.join(ROOT, 'sw.js')
s = open(p).read()
s = re.sub(r"const APP_FILES = \[.*?\];", "const APP_FILES = [\n" + ",\n".join(f"  '{x}'" for x in files) + "\n];", s, flags=re.S)
s = re.sub(r"const VERSION = '[^']*';", f"const VERSION = 'sc-v{ver}';", s)
open(p, 'w').write(s)
size = sum(os.path.getsize(os.path.join(ROOT, f)) for f in files if f != './')
print(f'sw.js: {len(files)} files pre-cached ({size/1024/1024:.2f} MB), version sc-v{ver}')
