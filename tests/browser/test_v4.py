#!/usr/bin/env python3
"""v4 browser tests: PDF upload + viewer, plan import from real files, QR check-in,
leave requests, calendar export, change history."""
import os, sys, json, datetime, re, traceback, base64
sys.argv = sys.argv[:1]
import run as R
from playwright.sync_api import sync_playwright

FX = os.path.join(R.HERE, '..', 'fixtures')
check, iso, today, BASE, OUT = R.check, R.iso, R.today, R.BASE, R.OUT


def seed_v4():
    db, users = R.seed()
    # already on v2 attendance storage
    summ = {}
    for rec in db.pop('attendance').values():
        k = f"{rec['courseCode']}__{rec['rollNumber']}"
        summ.setdefault(k, {'courseCode': rec['courseCode'], 'rollNumber': rec['rollNumber'], 'days': {}})['days'][rec['date']] = rec['status']
    db['attendanceSummary'] = summ
    db['settings'] = {'app': {'migration': {'attendanceV2': True}}}
    return db, users


def main():
    db, users = seed_v4()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, timezone_id='Asia/Karachi', service_workers='block', accept_downloads=True)
        page = ctx.new_page()
        R.route(page)
        errors = []
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        page.on('dialog', lambda d: d.accept())

        def setup(user):
            page.goto(BASE + '/manifest.json')
            page.evaluate("""([db, users, user]) => { localStorage.clear(); sessionStorage.clear();
                localStorage.setItem('__fakedb', JSON.stringify(db)); localStorage.setItem('__fakeusers', JSON.stringify(users));
                if (user) localStorage.setItem('__fakeauth', JSON.stringify(user)); }""", [db, users, user])

        def login(user):
            page.evaluate("u => localStorage.setItem('__fakeauth', JSON.stringify(u))", user)

        def visit(path, settle=1000, shot=None):
            errors.clear()
            page.goto(BASE + '/' + path)
            page.wait_for_timeout(settle)
            if shot: page.screenshot(path=os.path.join(OUT, shot), full_page=True)
            return [e for e in errors if 'favicon' not in e and 'net::ERR' not in e]

        def dbget():
            return page.evaluate("JSON.parse(localStorage.getItem('__fakedb'))")

        ADMIN = {'uid': 'uid_admin', 'email': 'admin@x.com'}
        S1 = {'uid': 'uid_s1', 'email': 'bsf23001.abc1@students.sanaullah-classroom.local'}
        setup(ADMIN)

        # ================= 1. PDF upload =================
        errs = visit('course-content.html')
        check('content page loads', not errs, errs)
        page.select_option('#upload-course', 'FIN301')
        page.set_input_files('#upload-file', os.path.join(FX, 'lecture-notes-week1.pdf'))
        check('picked file shows name + size', 'lecture-notes-week1.pdf' in page.inner_text('#drop-name') and 'MB' in page.inner_text('#drop-name'), page.inner_text('#drop-name'))
        check('display name auto-filled', page.input_value('#upload-filename') == 'lecture-notes-week1', page.input_value('#upload-filename'))
        page.fill('#upload-filename', 'Lecture 1 — Time value of money')
        page.click('#btn-upload'); page.wait_for_timeout(2500)
        d = dbget()
        rec = [x for x in d['courseContent'].values() if x.get('storage') == 'app']
        check('PDF record saved', len(rec) == 1 and rec[0]['chunkCount'] == 2 and rec[0]['size'] == os.path.getsize(os.path.join(FX, 'lecture-notes-week1.pdf')), rec)
        chunks = {k: v for k, v in d.get('fileChunks', {}).items()}
        check('file stored in 2 pieces', len(chunks) == 2, list(chunks))
        joined = b''.join(base64.b64decode(chunks[f"{rec[0]['fileId']}__{i}"]['data']['__blob']) for i in range(2))
        check('stored bytes identical to the original PDF', joined == open(os.path.join(FX, 'lecture-notes-week1.pdf'), 'rb').read())
        check('storage meter shows usage', '1.4 MB' in page.inner_text('#storage-used'), page.inner_text('#storage-used'))
        check('list shows PDF badge', 'PDF · 1.4 MB' in page.inner_text('#files-body'), page.inner_text('#files-body'))
        check('audit: upload logged', any(e['action'] == 'Course content added' for e in dbget().get('auditLog', {}).values()))
        # admin opens it
        page.click('#files-body a:has-text("Lecture 1")'); page.wait_for_timeout(3000)
        n = len(page.query_selector_all('#fv-body canvas.viewer-page'))
        check('admin viewer renders 3 pages', page.is_visible('#file-viewer') and n == 3, n)
        page.screenshot(path=os.path.join(OUT, 'v4-pdf-viewer-admin.png'))
        page.click('#fv-close')
        # too big file rejected
        page.set_input_files('#upload-file', {'name': 'huge.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF' + b'0' * (11 * 1024 * 1024)})
        page.click('#btn-upload'); page.wait_for_timeout(600)
        check('>10 MB file rejected with advice', 'limit' in page.inner_text('#upload-msg') and 'Compress' in page.inner_text('#upload-msg'), page.inner_text('#upload-msg'))
        # ebook pdf
        page.click('.tabs .tab-btn[data-tab=ebooks]')
        page.fill('#ebook-title', 'Notes Book'); page.fill('#ebook-subject', 'Finance')
        page.set_input_files('#ebook-file', os.path.join(FX, 'plan-table.pdf'))
        page.click('#btn-ebook-upload'); page.wait_for_timeout(1200)
        check('ebook PDF uploaded', any(x.get('storage') == 'app' and x['title'] == 'Notes Book' for x in dbget()['ebooks'].values()), page.inner_text('#ebook-msg'))

        # ---- student opens the PDF ----
        login(S1)
        errs = visit('student-course-content.html', settle=1300, shot='v4-student-content.png')
        check('student content page loads', not errs, errs)
        check('student sees uploaded PDF', 'Lecture 1' in page.inner_text('body'))
        page.click('a:has-text("Lecture 1")'); page.wait_for_timeout(3000)
        n = len(page.query_selector_all('#fv-body canvas.viewer-page'))
        check('student viewer renders 3 pages', n == 3, (n, errors[-3:]))
        # canvas actually painted (not blank)
        painted = page.evaluate("""() => { const c = document.querySelector('#fv-body canvas'); const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let dark = 0; for (let i = 0; i < x.length; i += 4) if (x[i] < 100) dark++; return dark; }""")
        check('PDF page is drawn (not blank)', painted > 1000, painted)
        page.click('#fv-zoom-in'); page.wait_for_timeout(1500)
        w2 = page.evaluate("document.querySelector('#fv-body canvas').style.width")
        check('zoom works', w2 and float(w2[:-2]) > 900, w2)
        with page.expect_download() as dl:
            page.click('#fv-download')
        check('student can download the PDF', dl.value.suggested_filename.endswith('.pdf') or 'Lecture' in dl.value.suggested_filename, dl.value.suggested_filename)
        page.screenshot(path=os.path.join(OUT, 'v4-pdf-viewer-student.png'))
        page.click('#fv-close')
        page.set_viewport_size({'width': 390, 'height': 800})
        page.click('a:has-text("Lecture 1")'); page.wait_for_timeout(2500)
        page.screenshot(path=os.path.join(OUT, 'v4-pdf-viewer-phone.png'))
        ov = page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 2")
        check('viewer fits a phone screen', not ov)
        page.click('#fv-close')
        page.set_viewport_size({'width': 1366, 'height': 900})
        # student can't write file pieces
        denied = page.evaluate("db.collection('fileChunks').doc('x__0').set({a:1}).then(() => false, () => true)")
        check('student cannot upload/overwrite file pieces', denied)

        # ================= 2. Plan import from real files =================
        login(ADMIN)
        cases = [
            ('plan-long.xlsx', dict(lect=28, first='Introduction to Financial Management', date0='2026-09-07')),
            ('plan-wide.xlsx', dict(lect=42, first='Introduction to Financial Management')),
            ('plan-multiline.xlsx', dict(lect=28)),
            ('plan-table.pdf', dict(lect=28, first='Introduction to Investments')),
            ('plan-narrative.pdf', dict(lect=28, first='Introduction to Investments')),
            ('plan.docx', dict(lect=28, first='Accounting equation')),
        ]
        for fname, exp in cases:
            errs = visit('course-plan.html?course=FIN405')
            page.set_input_files('#plan-import-file', os.path.join(FX, fname))
            page.wait_for_timeout(2500)
            vis = page.is_visible('#plan-import-modal')
            check(f'{fname}: preview opens', vis, (page.inner_text('#plan-msg') if page.query_selector('#plan-msg') else '', errors[-3:]))
            if not vis: continue
            page.screenshot(path=os.path.join(OUT, f'v4-import-{fname}.png'))
            rows = page.evaluate("""() => [...document.querySelectorAll('#pi-body tr')].map(tr => {
                const v = s => { const e = tr.querySelector(s); return e ? (e.value !== undefined ? e.value : e.textContent) : ''; };
                return { week: v('.pi-week'), date: v('.pi-date'), type: v('.pi-type'), topic: v('.pi-topic') }; })""")
            lect = [r for r in rows if r['type'] not in ('midterm', 'final', 'holiday')]
            print('   non-lecture rows:', [(r['type'], r['topic'][:25]) for r in lect if r['type'] != 'lecture'])
            mids = [r for r in rows if r['type'] == 'midterm']; fins = [r for r in rows if r['type'] == 'final']
            info = (len(rows), len(lect), [ (r['week'], r['type'], r['topic'][:30]) for r in rows[:4]], page.inner_text('#pi-summary'))
            check(f'{fname}: {exp["lect"]} lecture topics found', len(lect) == exp['lect'], info)
            check(f'{fname}: mid-term in week 8 and final in week 16', mids and fins and all(str(r['week']) == '8' for r in mids) and all(str(r['week']) == '16' for r in fins), [(r['week'], r['type']) for r in mids + fins])
            if 'first' in exp: check(f'{fname}: first topic read correctly', lect and lect[0]['topic'] == exp['first'], lect[:1])
            if 'date0' in exp: check(f'{fname}: dates from the file kept', rows[0]['date'] == exp['date0'], rows[0])
            check(f'{fname}: every row has a date', all(r['date'] for r in rows), [r for r in rows if not r['date']][:3])
            page.click('#pi-save'); page.wait_for_timeout(1200)
            pl = dbget()['coursePlans'].get('FIN405')
            check(f'{fname}: checklist saved', pl and len([s for s in pl['sessions'] if s['type'] not in ('midterm', 'final', 'holiday')]) == exp['lect'], pl and len(pl['sessions']))
        # tick a topic in the imported checklist
        visit('course-plan.html?course=FIN405', shot='v4-checklist.png')
        page.click('.session-row .tick >> nth=0'); page.wait_for_timeout(600)
        pl = dbget()['coursePlans']['FIN405']
        check('tick a topic on the imported checklist', sum(1 for s in pl['sessions'] if s['covered']) == 1)
        # re-import same file keeps the tick
        tk = [s for s in pl['sessions'] if s['covered']]
        print('   ticked:', [(s['week'], s['topic']) for s in tk])
        page.set_input_files('#plan-import-file', os.path.join(FX, 'plan.docx')); page.wait_for_timeout(2000)
        print('   modal open:', page.is_visible('#plan-import-modal'), page.evaluate("document.querySelector('input[name=pi-mode]:checked') && document.querySelector('input[name=pi-mode]:checked').value"))
        page.click('#pi-save'); page.wait_for_timeout(1200)
        pl = dbget()['coursePlans']['FIN405']
        check('re-import keeps ticks of matching topics', sum(1 for s in pl['sessions'] if s['covered']) == 1)
        # edit inside preview: delete a row, change a topic
        page.set_input_files('#plan-import-file', os.path.join(FX, 'plan.docx')); page.wait_for_timeout(2000)
        before = len(page.query_selector_all('#pi-body tr'))
        page.click('#pi-body tr:nth-child(2) .pi-del'); page.wait_for_timeout(200)
        page.fill('#pi-body tr:nth-child(1) .pi-topic', 'Edited first topic')
        page.click('#pi-save'); page.wait_for_timeout(1200)
        pl = dbget()['coursePlans']['FIN405']
        check('preview edits are saved (row removed, topic changed)', len(pl['sessions']) == before - 1 and any(s['topic'] == 'Edited first topic' for s in pl['sessions']), (len(pl['sessions']), before))
        # paste a list
        visit('course-plan.html?course=FIN301')
        page.click('#btn-plan-paste')
        page.fill('#paste-text', open(os.path.join(FX, 'paste.txt')).read())
        page.click('#paste-go'); page.wait_for_timeout(800)
        prow = page.evaluate("[...document.querySelectorAll('#pi-body tr')].map(tr => [tr.querySelector('.pi-week').value, tr.querySelector('.pi-type').value, tr.querySelector('.pi-topic').value])")
        lec = [r for r in prow if r[1] == 'lecture']
        check('pasted list read (5 topics in 3 weeks)', len(lec) == 5 and [r[0] for r in lec] == ['1', '1', '2', '3', '3'], prow)
        page.check('input[name=pi-mode][value=append]')
        page.click('#pi-save'); page.wait_for_timeout(1000)
        pl = dbget()['coursePlans']['FIN301']
        check('append mode adds no second mid/final', sum(1 for s in pl['sessions'] if s['type'] == 'midterm') == 3 and sum(1 for s in pl['sessions'] if s['type'] == 'final') == 3, [s['type'] for s in pl['sessions'] if s['type'] in ('midterm', 'final')])
        check('append mode keeps the old plan', len(pl['sessions']) > 48 and sum(1 for s in pl['sessions'] if s['covered']) > 5, len(pl['sessions']))

        # ================= 3. Calendar export =================
        visit('course-plan.html?course=FIN301')
        with page.expect_download() as dl:
            page.click('#btn-plan-ics')
        ics = open(dl.value.path(), encoding='utf-8', newline='').read()
        check('calendar file downloaded', dl.value.suggested_filename == 'FIN301-calendar.ics' and ics.startswith('BEGIN:VCALENDAR'), dl.value.suggested_filename)
        nev = ics.count('BEGIN:VEVENT')
        check('calendar has classes + deadlines', nev >= 50 and 'Assignment 2' in ics.replace('\r\n ', ''), nev)
        check('calendar lines are valid (<=75 bytes, CRLF)', all(len(l.encode()) <= 75 for l in ics.split('\r\n')) and '\r\n' in ics)
        open(os.path.join(OUT, 'FIN301.ics'), 'w', newline='').write(ics)

        # ================= 4. QR check-in =================
        errs = visit('attendance.html?course=FIN301&date=' + iso(today))
        check('attendance page loads (v4)', not errs, errs)
        page.click('#btn-checkin'); page.wait_for_timeout(500)
        page.click('#ci-start'); page.wait_for_timeout(800)
        pin = page.inner_text('#ci-code').strip()
        svg = page.inner_html('#ci-qr')
        check('QR code shown with the PIN', svg.startswith('<svg') and len(svg) > 2000, svg[:80])
        page.screenshot(path=os.path.join(OUT, 'v4-qr-checkin.png'))
        # decode the QR from the screenshot with OpenCV
        page.locator('#ci-qr svg').screenshot(path=os.path.join(OUT, 'qr-only.png'))
        import cv2
        img = cv2.imread(os.path.join(OUT, 'qr-only.png'))
        img = cv2.copyMakeBorder(img, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=(255, 255, 255))
        txt, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
        check('QR decodes to the student check-in link', txt.endswith(f'student-dashboard.html?ci=FIN301&code={pin}'), txt)
        page.click('#ci-close')
        # student "scans" it: not signed in yet → login → auto check-in
        page.evaluate("localStorage.removeItem('__fakeauth')")
        page.goto(txt.replace('http://localhost:8765', BASE)); page.wait_for_timeout(1200)
        check('scanning while signed out goes to sign-in', page.url.endswith('index.html'), page.url)
        login(S1)
        visit('student-dashboard.html', settle=1800, shot='v4-student-qr-checkin.png')
        check('after sign-in the check-in completes by itself', 'Checked in for FIN301' in page.inner_text('#ci-result'), page.inner_text('#ci-result'))
        check('check-in stored', f'FIN301__{iso(today)}__BSF-23-001' in dbget().get('checkinResponses', {}))

        # ================= 5. Leave requests =================
        # pick a past class day where Ali was absent... make one: set absent 2 class days ago
        past = [k for k in sorted(dbget()['attendanceSummary']['FIN301__BSF-23-001']['days'])][-3:]
        d = dbget(); d['attendanceSummary']['FIN301__BSF-23-001']['days'][past[0]] = 'absent'; d['attendanceSummary']['FIN301__BSF-23-001']['days'][past[1]] = 'present'
        page.evaluate("d => localStorage.setItem('__fakedb', JSON.stringify(d))", d)
        errs = visit('student-attendance.html', settle=1300)
        check('student attendance page loads (v4)', not errs, errs)
        page.select_option('#lv-course', 'FIN301')
        page.fill('#lv-from', past[0]); page.fill('#lv-to', past[1])
        page.click('#lv-send'); page.wait_for_timeout(600)
        check('empty reason rejected', 'reason' in page.inner_text('#lv-msg'))
        page.fill('#lv-reason', 'Fever — medical certificate available')
        page.click('#lv-send'); page.wait_for_timeout(900)
        lr = list(dbget().get('leaveRequests', {}).values())
        check('leave request saved as pending', len(lr) == 1 and lr[0]['status'] == 'pending' and lr[0]['authUid'] == 'uid_s1', lr)
        check('student sees it waiting', 'Waiting' in page.inner_text('#lv-list'))
        page.screenshot(path=os.path.join(OUT, 'v4-student-leave.png'), full_page=True)
        # tomorrow request for "all courses"
        tmr = iso(today + datetime.timedelta(days=1))
        page.select_option('#lv-course', ''); page.fill('#lv-from', tmr); page.fill('#lv-to', tmr); page.fill('#lv-reason', 'Family wedding'); page.click('#lv-send'); page.wait_for_timeout(900)
        # a forged approved request is refused
        forged = page.evaluate("""() => db.collection('leaveRequests').add({ rollNumber: 'BSF-23-002', studentName: 'x', authUid: 'uid_s1', courseCode: '', from: '2026-01-01', to: '2026-01-02', reason: 'abc', status: 'approved', createdAt: 1 }).then(() => false, () => true)""")
        check('student cannot create approved / other-student requests', forged)
        # admin side
        login(ADMIN)
        visit('admin-dashboard.html', settle=1500)
        check('dashboard shows pending leave banner', '2 leave requests waiting' in page.inner_text('#banners'), page.inner_text('#banners'))
        visit('attendance.html?tab=leave', settle=1300, shot='v4-admin-leave.png')
        check('leave tab lists 2 pending', len(page.query_selector_all('#leave-body tr')) == 2 and page.inner_text('#leave-count') == '2', page.inner_text('#leave-body')[:200])
        page.fill('#leave-note', 'Get well soon')
        page.click('#leave-body tr:has-text("Fever") button:has-text("Approve")'); page.wait_for_timeout(1200)
        days = dbget()['attendanceSummary']['FIN301__BSF-23-001']['days']
        check('approving turned the absent day into leave', days[past[0]] == 'leave' and days[past[1]] == 'present', (days[past[0]], days[past[1]]))
        lr = [x for x in dbget()['leaveRequests'].values() if 'Fever' in x['reason']][0]
        check('decision + note saved', lr['status'] == 'approved' and lr['note'] == 'Get well soon' and lr['applied'] == 1, lr)
        page.click('#leave-body tr:has-text("Family") button:has-text("Approve")'); page.wait_for_timeout(1000)
        # marking tomorrow pre-selects leave for Ali in both courses
        visit(f'attendance.html?course=FIN405&date={tmr}', settle=1300)
        sel = page.inner_text('#mark-body tr:has-text("BSF-23-001") .status-btn.selected')
        check('approved leave pre-selected on marking screen', sel == 'Leave' and 'Approved leave' in page.inner_text('#mark-body'), sel)
        check('marking screen tells you who is on leave', 'Approved leave today' in page.inner_text('#mark-msg'), page.inner_text('#mark-msg'))
        page.screenshot(path=os.path.join(OUT, 'v4-mark-with-leave.png'))
        login(S1)
        visit('student-attendance.html', settle=1200)
        check('student sees approval + note', 'Approved' in page.inner_text('#lv-list') and 'Get well soon' in page.inner_text('#lv-list'))

        # ================= 6. Change history =================
        login(ADMIN)
        errs = visit('history.html', settle=1300, shot='v4-history.png')
        check('history page loads', not errs, errs)
        body = page.inner_text('#hs-body')
        check('history lists uploads, imports and leave decisions', 'Course content added' in body and 'Course plan imported' in body and 'Leave approved' in body, body[:400])
        page.fill('#hs-search', 'BSF-23-001'); page.wait_for_timeout(200)
        check('history search filters', 'Leave approved' in page.inner_text('#hs-body') and 'Course plan imported' not in page.inner_text('#hs-body'))
        page.fill('#hs-search', '')
        page.click('#hs-export'); page.wait_for_timeout(300)
        check('history export', page.evaluate('window.__downloads')[-1]['filename'].startswith('change-history'))
        # attendance change creates a diff entry
        visit('attendance.html?course=FIN301&date=' + past[1], settle=1200)
        page.click("#mark-body tr:has-text('BSF-23-001') .status-btn[data-status=late]")
        page.click('#btn-save-attendance'); page.wait_for_timeout(900)
        ent = [e for e in dbget()['auditLog'].values() if e['action'] == 'Attendance changed']
        check('attendance change recorded with before → after', ent and any('BSF-23-001: Present → Late' in c for c in ent[-1].get('changes', [])), ent[-1:] if ent else None)
        login(S1)
        denied = page.evaluate("db.collection('auditLog').add({a:1}).then(() => false, () => true)")
        check('students cannot write history', denied)

        # ================= 7. Backup with files =================
        login(ADMIN)
        visit('backup.html')
        page.check('#backup-files')
        with page.expect_download() as dl:
            page.click('#btn-backup')
        bk = json.load(open(dl.value.path()))
        cols = bk.get('collections', bk)
        check('JSON backup includes uploaded file pieces', 'fileChunks' in json.dumps(list(cols.keys()) if isinstance(cols, dict) else cols)[:5000], list(cols.keys())[:30] if isinstance(cols, dict) else type(cols))
        bkpath = os.path.join(OUT, 'backup-with-files.json'); open(bkpath, 'w').write(json.dumps(bk))
        # delete the file then restore
        visit('course-content.html', settle=1200)
        page.click('#files-body tr:has-text("Lecture 1") .icon-btn.danger'); page.wait_for_timeout(1000)
        check('removing content deletes its pieces', not [k for k in dbget().get('fileChunks', {}) if k.startswith(rec[0]['fileId'])], list(dbget().get('fileChunks', {}))[:5])
        visit('backup.html')
        page.set_input_files('#restore-file', bkpath); page.wait_for_timeout(500)
        btn = page.query_selector('#btn-restore')
        if btn and btn.is_visible(): btn.click()
        page.wait_for_timeout(3000)
        login(S1)
        visit('student-course-content.html', settle=1300)
        page.click('a:has-text("Lecture 1")'); page.wait_for_timeout(3000)
        check('after restore the PDF opens again', len(page.query_selector_all('#fv-body canvas.viewer-page')) == 3, page.inner_text('body')[:300])

        browser.close()
    R.httpd.shutdown()
    fails = [r for r in R.results if not r[1]]
    print(f'\n{len(R.results) - len(fails)} passed, {len(fails)} failed')
    return 1 if fails else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        traceback.print_exc()
        R.httpd.shutdown()
        sys.exit(2)
