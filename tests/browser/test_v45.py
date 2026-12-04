#!/usr/bin/env python3
"""v4.5: lighter first load, Excel on demand, faster fonts, free-plan panel, weekly-backup format."""
import json, os, re, subprocess
from harness import run, check, ADMIN, S1, ROOT, OUT


def body(c, db, users):
    p = c.page
    sw = open(os.path.join(ROOT, 'sw.js')).read()
    files = re.findall(r"^  '([^']+)'", sw, re.M)
    size = sum(os.path.getsize(os.path.join(ROOT, f)) for f in files if f != './')
    check('first visit downloads under 1 MB of app files', size < 1024 * 1024, size)
    check('PDF reader is not pre-downloaded (cached on first use)', not any('pdf' in f for f in files))
    check('every pre-cached file exists', all(os.path.exists(os.path.join(ROOT, f)) for f in files if f != './'))
    css = open(os.path.join(ROOT, 'css', 'style.css')).read()
    check('fonts no longer loaded through a slow CSS @import', '@import' not in css)
    html_files = [f for f in os.listdir(ROOT) if f.endswith('.html')]
    check('every page links fonts with preconnect', all('rel="preconnect" href="https://fonts.gstatic.com"' in open(os.path.join(ROOT, f)).read() for f in html_files))
    check('no page downloads the Excel library up front', not any('sheetjs' in open(os.path.join(ROOT, f)).read() for f in html_files))
    check('the app can still be zoomed on phones (no maximum-scale)', not any('maximum-scale' in open(os.path.join(ROOT, f)).read() for f in html_files))

    # Excel on demand
    c.login(ADMIN)
    errs = c.visit('students.html', 1500)
    check('students page loads without the Excel library', not errs and not p.evaluate('!!window.XLSX'), errs)
    p.click('#btn-export'); p.wait_for_timeout(800)
    dl = c.last_download()
    check('Excel export loads the library when clicked', p.evaluate('!!window.XLSX') and dl and dl['filename'].startswith('students-export'), dl and dl['filename'])
    # library unreachable -> friendly message
    c.visit('reports.html', 1500)
    p.route('**/xlsx.full.min.js', lambda r: r.abort())
    p.evaluate("downloadWorkbook({ A: [{ x: 1 }] }, 'a.xlsx')"); p.wait_for_timeout(800)
    check('clear message when the Excel tool cannot load', 'Excel tool' in p.inner_text('body'), p.inner_text('body')[-300:])
    p.unroute('**/xlsx.full.min.js')

    # free plan & safety panel
    errs = c.visit('admin-dashboard.html', 2000)
    check('dashboard loads (v4.5)', not errs, errs)
    p.wait_for_timeout(800); hb = c.text('#health-body')
    check('free-plan panel shows file space, last backup and usage link', 'uploaded files' in hb.lower() and 'of 900 MB' in hb and 'Never' in hb and p.query_selector('#health-body a[href*="console.firebase.google.com"]') is not None, hb)
    p.set_viewport_size({'width': 390, 'height': 800}); c.visit('admin-dashboard.html', 1500)
    check('dashboard fits a phone', c.no_overflow())
    c.shot('v45-dashboard-phone.png')
    p.set_viewport_size({'width': 1366, 'height': 900})

    # weekly automatic backup -> restore in the app
    seed_path = os.path.join(OUT, 'seed-db.json'); out_path = os.path.join(OUT, 'weekly.json')
    json.dump(db, open(seed_path, 'w'))
    script = f"""
      import {{ buildBackup, backupCollections }} from '{os.path.join(ROOT, 'tools', 'backup', 'weekly-backup.mjs')}';
      import fs from 'node:fs';
      const data = JSON.parse(fs.readFileSync('{seed_path}', 'utf8'));
      const db = {{ collection: n => ({{ get: async () => ({{ docs: Object.entries(data[n] || {{}}).map(([id, v]) => ({{ id, data: () => v }})) }}) }}) }};
      fs.writeFileSync('{out_path}', JSON.stringify(await buildBackup(db, backupCollections())));
    """
    r = subprocess.run(['node', '--input-type=module', '-e', script], capture_output=True, text=True)
    check('weekly backup tool produces a file', r.returncode == 0 and os.path.exists(out_path), r.stderr[-300:])
    d = c.db(); d['students'].pop('BSF-23-004'); d['courses'].pop('ACC101'); c.setdb(d)
    c.visit('backup.html', 1200)
    p.set_input_files('#restore-file', out_path)
    p.click('#btn-restore'); p.wait_for_timeout(2500)
    d = c.db()
    check('the app restores a weekly backup', 'BSF-23-004' in d['students'] and 'ACC101' in d['courses'] and 'Restore complete' in c.text('#restore-msg'), c.text('#restore-msg'))


run(body)
