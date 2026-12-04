#!/usr/bin/env python3
"""Browser tests for every page, using a fake in-memory Firebase."""
import json, os, sys, datetime, random, threading, http.server, socketserver, functools, re, traceback
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))   # the app folder
OUT = os.environ.get('SHOTS_DIR') or os.path.join(HERE, 'shots')
os.makedirs(OUT, exist_ok=True)
PORT = 8765
BASE = f'http://localhost:{PORT}'
FAKE_FB = open(os.path.join(HERE, 'fake-firebase.js')).read()
XLSX_STUB = open(os.path.join(HERE, '..', 'vendor', 'pako.min.js')).read() + '\n' + open(os.path.join(HERE, 'xlsx-stub.js')).read()

random.seed(7)
today = datetime.date.today()
iso = lambda d: d.isoformat()

# ---------------- seed data ----------------
def seed():
    db = {}
    users = {'admin@x.com': {'uid': 'uid_admin', 'password': 'pass123'}}
    db['admins'] = {'uid_admin': {'name': 'Dr. Sanaullah', 'email': 'admin@x.com'}}
    db['courses'] = {
        'FIN301': {'title': 'Financial Management', 'className': 'BS Finance', 'creditHours': 3, 'semester': 5, 'section': 'A', 'teacher': 'Dr. Sanaullah', 'term': 'Fall 2026', 'referenceBooks': ['Brigham'], 'outline': ''},
        'FIN405': {'title': 'Investment Analysis', 'className': 'BS Finance', 'creditHours': 3, 'semester': 7, 'section': 'A', 'teacher': 'Dr. Sanaullah', 'term': 'Fall 2026', 'referenceBooks': [], 'outline': '',
                   'gradeWeights': {'attendance': 10, 'quiz': 20, 'assignment': 20, 'presentation': 0, 'task': 0, 'exam': 50}},
        'ACC101': {'title': 'Principles of Accounting', 'className': 'BBA', 'creditHours': 3, 'semester': 1, 'section': 'B', 'teacher': 'Dr. Sanaullah', 'term': 'Spring 2026', 'referenceBooks': [], 'outline': ''},
    }
    names = ['Ali Khan', 'Sara Ahmed', 'Usman Tariq', 'Ayesha Noor', 'Bilal Shah', 'Hina Gul']
    db['students'], db['studentLogins'] = {}, {}
    for i, n in enumerate(names, 1):
        roll = f'BSF-23-00{i}'
        email = f'bsf2300{i}.abc{i}@students.sanaullah-classroom.local'
        uid = f'uid_s{i}'
        users[email] = {'uid': uid, 'password': f'pw{i}pw{i}'}
        db['studentLogins'][roll] = {'authEmail': email}
        db['students'][roll] = {'authUid': uid, 'name': n, 'fatherName': 'Father ' + n.split()[1], 'email': '', 'phone': f'0300 12345{60+i}',
                                'program': 'BS Finance', 'semester': 5, 'section': 'A', 'session': 'Fall 2023-2027',
                                'status': 'inactive' if i == 6 else 'active', 'notes': '',
                                'course': ['FIN301'] if i == 5 else ['FIN301', 'FIN405'], 'loginPassword': f'pw{i}pw{i}'}
    # legacy attendance (v1) for FIN301 & FIN405: Mon/Wed/Fri of the last 6 weeks
    db['attendance'] = {}
    d = today - datetime.timedelta(days=42)
    while d < today:
        if d.weekday() in (0, 2, 4):
            for i in range(1, 6):
                roll = f'BSF-23-00{i}'
                for code in (['FIN301'] if i == 5 else ['FIN301', 'FIN405']):
                    r = random.random()
                    st = 'absent' if (i == 3 and r < 0.5) or r < 0.08 else 'late' if r < 0.15 else 'leave' if r < 0.18 else 'present'
                    db['attendance'][f'{code}__{iso(d)}__{roll}'] = {'rollNumber': roll, 'courseCode': code, 'date': iso(d), 'status': st, 'markedBy': 'uid_admin'}
        d += datetime.timedelta(days=1)
    # grade items + marks
    items = {
        'q1': ('quiz', 'FIN301', 'Quiz 1', -20, 10), 'q2': ('quiz', 'FIN301', 'Quiz 2', -10, 10),
        'a1': ('assignment', 'FIN301', 'Assignment 1', -5, 20), 'a2': ('assignment', 'FIN301', 'Assignment 2', 5, 20),
        'e1': ('exam', 'FIN301', 'Midterm', -3, 30), 'p1': ('presentation', 'FIN301', 'Presentation Round 1', -7, 10),
        't1': ('task', 'FIN301', 'Class activity', -2, None), 'q3': ('quiz', 'FIN405', 'Quiz 1', -8, 15),
    }
    db['gradeItems'], db['gradeMarks'] = {}, {}
    for iid, (t, c, title, off, total) in items.items():
        db['gradeItems'][iid] = {'type': t, 'courseCode': c, 'title': title, 'dueDate': iso(today + datetime.timedelta(days=off)), 'totalMarks': total, 'assignTo': 'all', 'description': '', 'createdAt': ''}
        if total and off < 0:
            for i in range(1, 6):
                roll = f'BSF-23-00{i}'
                if c == 'FIN405' and i == 5: continue
                if iid == 'a1' and i == 4: continue  # blank mark
                m = {'itemId': iid, 'type': t, 'courseCode': c, 'rollNumber': roll, 'marksObtained': round(total * (0.95 - 0.12 * (i - 1)), 1), 'totalMarks': total, 'remarks': ''}
                if t == 'presentation': m.update({'topic': f'Topic {i}', 'status': 'completed'})
                db['gradeMarks'][f'{iid}__{roll}'] = m
    db['gradebookAdjustments'] = {'FIN301__BSF-23-002': {'courseCode': 'FIN301', 'rollNumber': 'BSF-23-002', 'bonusMarks': 2, 'negativeMarks': 0}}
    db['announcements'] = {
        'n1': {'title': 'Welcome', 'body': 'Welcome to Fall 2026', 'target': 'all', 'postedAt': (datetime.datetime.now() - datetime.timedelta(days=3)).isoformat(), 'postedBy': 'uid_admin'},
        'n2': {'title': 'FIN301 quiz', 'body': 'Quiz on Monday', 'target': 'FIN301', 'postedAt': datetime.datetime.now().isoformat(), 'postedBy': 'uid_admin'},
    }
    db['courseContent'] = {'f1': {'courseCode': 'FIN301', 'category': 'Lecture Notes', 'fileName': 'Week 1 notes', 'url': 'https://drive.google.com/x', 'addedAt': datetime.datetime.now().isoformat()}}
    db['ebooks'] = {'b1': {'title': 'Corporate Finance', 'author': 'Ross', 'subject': 'Finance', 'url': 'https://drive.google.com/y', 'addedAt': ''}}
    # FIN301 plan: started 8 weeks ago (Monday), Mon/Wed/Fri
    start = today - datetime.timedelta(days=today.weekday()) - datetime.timedelta(weeks=7)
    sessions = []
    lec = 0
    for w in range(1, 17):
        for si, dow in enumerate((0, 2, 4)):
            date = start + datetime.timedelta(weeks=w - 1, days=dow)
            typ = 'midterm' if w == 8 else 'final' if w == 16 else 'lecture'
            if typ == 'lecture': lec += 1
            covered = typ == 'lecture' and date < today - datetime.timedelta(days=4)
            sessions.append({'id': f's{w}_{si}', 'week': w, 'session': si + 1, 'plannedDate': iso(date), 'type': typ,
                             'topic': f'Topic for lecture {lec}' if typ == 'lecture' else ('Mid-Semester Examination' if typ == 'midterm' else 'Final-Semester Examination'),
                             'details': 'Ch. ' + str(w) if typ == 'lecture' else '', 'covered': covered, 'coveredOn': iso(date) if covered else None})
    db['coursePlans'] = {'FIN301': {'courseCode': 'FIN301', 'term': 'Fall 2026', 'startDate': iso(start), 'weeks': 16, 'midtermWeek': 8, 'finalWeek': 16, 'meetingDays': [1, 3, 5], 'sessions': sessions, 'updatedAt': ''}}
    return db, users

# ---------------- server ----------------
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
handler = functools.partial(Quiet, directory=ROOT)
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(('127.0.0.1', PORT), handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

results = []
def check(name, cond, info=''):
    results.append((name, bool(cond), info))
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  -> ' + str(info)[:400]))

def route(page):
    def handle(r):
        u = r.request.url
        if 'firebase-app-compat' in u: return r.fulfill(status=200, content_type='application/javascript', body=FAKE_FB)
        if 'firebasejs' in u: return r.fulfill(status=200, content_type='application/javascript', body='/* stub */')
        if 'xlsx' in u and ('jsdelivr' in u or 'sheetjs' in u): return r.fulfill(status=200, content_type='application/javascript', body=XLSX_STUB)
        if 'fonts.googleapis' in u or 'fonts.gstatic' in u: return r.fulfill(status=200, content_type='text/css', body='')
        if u.startswith(BASE): return r.continue_()
        return r.abort()
    page.route('**/*', handle)

def main():
    db, users = seed()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, timezone_id='Asia/Karachi', service_workers='block', accept_downloads=True)
        page = ctx.new_page()
        route(page)
        errors = []
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        dlg_mode = {'dismiss_next': False}
        def on_dialog(d):
            if dlg_mode['dismiss_next']:
                dlg_mode['dismiss_next'] = False; return d.dismiss()
            if d.type == 'prompt': return d.accept('DELETE ALL DATA')
            return d.accept()
        page.on('dialog', on_dialog)

        def setup(user=None):
            page.goto(BASE + '/manifest.json')
            page.evaluate("""([db, users, user]) => { localStorage.clear(); sessionStorage.clear();
                localStorage.setItem('__fakedb', JSON.stringify(db)); localStorage.setItem('__fakeusers', JSON.stringify(users));
                if (user) localStorage.setItem('__fakeauth', JSON.stringify(user)); }""", [db, users, user])

        def visit(path, wait_text=None, shot=None, settle=900):
            errors.clear()
            page.goto(BASE + '/' + path)
            page.wait_for_timeout(settle)
            if shot: page.screenshot(path=os.path.join(OUT, shot), full_page=True)
            errs = [e for e in errors if 'favicon' not in e and 'net::ERR' not in e]
            return errs

        def dbget():
            return page.evaluate("JSON.parse(localStorage.getItem('__fakedb'))")

        # ================= ADMIN =================
        setup({'uid': 'uid_admin', 'email': 'admin@x.com'})
        admin_pages = ['admin-dashboard.html', 'course-plan.html', 'attendance.html', 'students.html', 'courses.html',
                       'assignments.html', 'quizzes-tasks.html', 'presentations.html', 'marks.html', 'announcements.html',
                       'course-content.html', 'reports.html', 'settings.html', 'backup.html', 'student-profile.html?roll=BSF-23-001']
        for pth in admin_pages:
            errs = visit(pth, shot='admin-' + pth.split('.')[0] + '.png')
            check(f'admin page loads clean: {pth}', not errs, errs)
            check(f'admin chip filled: {pth}', page.inner_text('#admin-name') == 'Dr. Sanaullah', page.inner_text('#admin-name'))

        # dashboard shows migration banner before upgrade
        visit('admin-dashboard.html')
        check('dashboard: upgrade banner shown', 'One-time upgrade needed' in page.inner_text('#banners'), page.inner_text('#banners'))
        check('dashboard: course progress card for FIN301', 'FIN301' in page.inner_text('#progress-list'))

        # ---- migration ----
        visit('settings.html')
        page.click('#btn-migrate')
        page.wait_for_timeout(1500)
        d = dbget()
        nsum = len(d.get('attendanceSummary', {}))
        check('migration created summary docs (5 FIN301 + 4 FIN405 = 9)', nsum == 9, nsum)
        legacy_n = len(d['attendance'])
        days_total = sum(len(v['days']) for v in d['attendanceSummary'].values())
        check('migration kept every daily record', days_total == legacy_n, (days_total, legacy_n))
        check('migration flag saved', d['settings']['app']['migration']['attendanceV2'] is True)
        page.click('#btn-delete-legacy')
        page.wait_for_timeout(1200)
        check('legacy records deleted', len(dbget().get('attendance', {})) == 0)
        visit('admin-dashboard.html', shot='admin-dashboard-after.png')
        check('dashboard: no upgrade banner after migration', 'One-time upgrade' not in page.inner_text('#banners'))
        check('dashboard: warnings counted (Usman low attendance)', page.inner_text('#stat-warnings').strip() not in ('—', '0'), page.inner_text('#stat-warnings'))
        check('dashboard: trend chart drawn', page.query_selector('#trend-chart svg') is not None)
        check('dashboard: upcoming deadline listed', 'Assignment 2' in page.inner_text('#deadlines-list'), page.inner_text('#deadlines-list'))

        # ---- attendance marking + topics ----
        errs = visit('attendance.html?course=FIN301&date=' + iso(today), shot='admin-attendance-mark.png')
        check('attendance page with params loads', not errs, errs)
        rows = page.query_selector_all('#mark-body tr')
        check('attendance roster = 5 active students', len(rows) == 5, len(rows))
        page.click('#btn-all-present')
        page.click("#mark-body tr:nth-child(3) .status-btn[data-status=absent]")
        cbs = page.query_selector_all('#topics-body input[type=checkbox]')
        check('topic picker shows plan topics', len(cbs) >= 1, len(cbs))
        if cbs: cbs[0].check()
        page.click('#btn-save-attendance')
        page.wait_for_timeout(900)
        d = dbget()
        rec = d['attendanceSummary'].get('FIN301__BSF-23-001', {}).get('days', {})
        check('attendance saved for today', rec.get(iso(today)) == 'present', rec.get(iso(today)))
        sid = cbs[0].get_attribute('data-sid') if cbs else None
        sess = [s for s in d['coursePlans']['FIN301']['sessions'] if s['id'] == sid]
        check('ticked topic marked covered on today', sess and sess[0]['covered'] and sess[0]['coveredOn'] == iso(today), sess)
        check('mark message ok', 'Saved attendance' in page.inner_text('#mark-msg'), page.inner_text('#mark-msg'))
        # clear day
        page.click('#btn-clear-day'); page.wait_for_timeout(900)
        rec = dbget()['attendanceSummary']['FIN301__BSF-23-001']['days']
        check('clear day removes the date', iso(today) not in rec, list(rec)[-3:])
        # report tab
        page.click('.tab-btn[data-tab=report]')
        page.click('#btn-run-report'); page.wait_for_timeout(800)
        txt = page.inner_text('#report-body')
        check('attendance report lists students', 'BSF-23-003' in txt and 'FIN405' in txt, txt[:200])
        check('attendance report has WhatsApp for warning', page.query_selector('#report-body a.wa-btn') is not None)
        page.click('#btn-export-report'); page.wait_for_timeout(200)
        dl = page.evaluate('window.__downloads')
        check('attendance report export', dl and dl[-1]['filename'].startswith('attendance-report'), dl[-1:] if dl else dl)
        # bulk template + upload
        page.click('.tab-btn[data-tab=bulk]')
        page.select_option('#bulk-course', 'FIN405')
        page.fill('#bulk-month', iso(today)[:7])
        page.click('#btn-download-template'); page.wait_for_timeout(500)
        dl = page.evaluate('window.__downloads')[-1]
        hdr = dl['sheets'][0]['aoa'][0]
        check('bulk template has roster rows and date columns', len(dl['sheets'][0]['aoa']) == 5 and len(hdr) > 2, (len(dl['sheets'][0]['aoa']), hdr[:4]))
        target_date = iso(today - datetime.timedelta(days=1))
        page.evaluate("""([d]) => { window.__xlsxInput = { SheetNames: ['Attendance'], Sheets: { Attendance: { __aoa: [
            ['Roll Number','Name', d], ['BSF-23-001','Ali','A'], ['BSF-23-002','Sara','lt'], ['BSF-23-099','Ghost','P'], ['BSF-23-003','Usman','x'] ] } } }; }""", [target_date])
        page.set_input_files('#bulk-file', {'name': 'a.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'x'})
        page.wait_for_timeout(900)
        d = dbget()
        check('bulk import wrote A for 001', d['attendanceSummary']['FIN405__BSF-23-001']['days'].get(target_date) == 'absent', d['attendanceSummary']['FIN405__BSF-23-001']['days'].get(target_date))
        check('bulk import wrote late for 002', d['attendanceSummary']['FIN405__BSF-23-002']['days'].get(target_date) == 'late')
        msg = page.inner_text('#bulk-msg')
        check('bulk import reports unknown roll and bad code', 'BSF-23-099' in msg and '1 cell' in msg, msg)

        # ---- course plan: create for FIN405 ----
        errs = visit('course-plan.html?course=FIN405')
        check('plan setup visible for course without plan', page.is_visible('#plan-setup'), errs)
        page.fill('#setup-start', iso(today - datetime.timedelta(days=14)))
        page.click('#btn-setup-template'); page.wait_for_timeout(300)
        dl = page.evaluate('window.__downloads')[-1]
        check('plan template download has 48 rows', len(dl['sheets'][0]['aoa']) == 49, len(dl['sheets'][0]['aoa']))
        page.click('#btn-setup-create'); page.wait_for_timeout(800)
        d = dbget()
        p405 = d['coursePlans'].get('FIN405')
        check('plan created with 48 sessions', p405 and len(p405['sessions']) == 48, p405 and len(p405['sessions']))
        check('plan has midterm in week 8', p405 and all(s['type'] == 'midterm' for s in p405['sessions'] if s['week'] == 8))
        page.screenshot(path=os.path.join(OUT, 'plan-405-new.png'), full_page=True)
        # tick first session
        page.click('.session-row .tick >> nth=0'); page.wait_for_timeout(500)
        p405 = dbget()['coursePlans']['FIN405']
        first = sorted(p405['sessions'], key=lambda s: (s['week'], s['plannedDate']))[0]
        check('tick marks covered', first['covered'] is True and first['coveredOn'] == iso(today), first)
        # edit session topic via modal
        page.click('.session-row .row-actions .icon-btn >> nth=1')
        page.fill('#s-topic', 'Risk and Return'); page.fill('#s-details', 'CAPM')
        page.click('#session-form button[type=submit]'); page.wait_for_timeout(600)
        check('edited topic saved', any(s['topic'] == 'Risk and Return' for s in dbget()['coursePlans']['FIN405']['sessions']))
        # Excel import replacing plan
        page.evaluate("""([d1,d2]) => { window.__xlsxInput = { SheetNames: ['Course Plan'], Sheets: { 'Course Plan': { __aoa: [
            ['Week','Session','Date','Type','Topic','Details','Covered'],
            [1,1,d1,'Lecture','Intro to investments','Ch1',''],
            [1,2,46000,'Lecture','Risk and Return','','Yes'],
            [2,1,d2,'Revision','Review','',''],
            [8,1,'25/12/2026','Mid Term','Mid exams','',''],
            ['', '', '', '', '', '', '']
          ] } } }; }""", [iso(today - datetime.timedelta(days=14)), iso(today - datetime.timedelta(days=7))])
        page.set_input_files('#plan-import-file', {'name': 'p.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'x'})
        page.wait_for_timeout(1000)
        check('plan import opens preview', page.is_visible('#plan-import-modal'))
        page.uncheck('#pi-exams'); page.wait_for_timeout(200)
        page.click('#pi-save'); page.wait_for_timeout(1000)
        page.evaluate('window.__xlsxInput = null')
        p405 = dbget()['coursePlans']['FIN405']
        check('plan import: 4 sessions', len(p405['sessions']) == 4, len(p405['sessions']))
        types = [s['type'] for s in p405['sessions']]
        check('plan import parsed types', types.count('midterm') == 1 and 'revision' in types, types)
        dates = [s['plannedDate'] for s in p405['sessions']]
        check('plan import parsed serial & DD/MM dates', '2025-12-09' in dates and '2026-12-25' in dates, dates)
        check('plan import kept Yes covered', any(s['covered'] for s in p405['sessions'] if s['topic'] == 'Risk and Return'))
        # FIN301 plan view & chart
        errs = visit('course-plan.html?course=FIN301', shot='plan-301.png')
        check('FIN301 plan renders weeks', len(page.query_selector_all('.week-card')) == 16, len(page.query_selector_all('.week-card')))
        check('FIN301 plan burn-up chart', page.query_selector('#plan-chart svg polyline') is not None)
        check('FIN301 pace badge', page.inner_text('#plan-pace').strip() != '', page.inner_text('#plan-pace'))
        page.click('#plan-filter [data-f=pending]'); page.wait_for_timeout(200)
        check('pending filter shows uncovered only', len(page.query_selector_all('.session-row.covered')) == 0)
        # plan settings redate
        page.click('#plan-filter [data-f=all]')
        page.click('#btn-plan-settings')
        page.click('#ps-days .chip-btn[data-day="5"]')  # remove Fri
        page.check('#ps-redate'); page.click('#ps-save'); page.wait_for_timeout(600)
        p301 = dbget()['coursePlans']['FIN301']
        check('redate keeps sessions and uses Mon/Wed', len(p301['sessions']) == 48 and p301['meetingDays'] == [1, 3], p301['meetingDays'])

        # ---- students ----
        visit('students.html')
        check('students table rows (6)', len(page.query_selector_all('#table-body tr')) == 6)
        page.select_option('#filter-status', 'inactive'); page.wait_for_timeout(100)
        check('status filter', len(page.query_selector_all('#table-body tr')) == 1)
        page.select_option('#filter-status', '')
        page.click('#btn-add')
        page.fill('#f-roll', 'BSF-23-010'); page.fill('#f-name', 'New Student'); page.fill('#f-program', 'BS Finance'); page.fill('#f-semester', '5')
        page.click('#course-chips .chip-btn[data-code=FIN301]')
        page.fill('#f-password', 'secret1')
        page.click('#btn-save'); page.wait_for_timeout(900)
        d = dbget()
        ns = d['students'].get('BSF-23-010')
        check('student added with course chip (password not stored, must change)', ns and ns['course'] == ['FIN301'] and 'loginPassword' not in ns and ns.get('mustChangePassword') is True, ns)
        check('student login mapping created', 'BSF-23-010' in d['studentLogins'])
        check('login slip shows the temporary password once', page.is_visible('#slip-modal') and page.inner_text('#slip-pw') == 'secret1')
        page.click('#slip-close')
        # forgotten password -> new temporary password (new login)
        old_uid = ns['authUid']
        page.click("#table-body tr:has-text('BSF-23-010') button:has-text('Edit')")
        page.click('#btn-reset-login'); page.wait_for_timeout(1200)
        ns = dbget()['students']['BSF-23-010']
        check('admin reset gives a new login + temporary password', ns['authUid'] != old_uid and ns.get('mustChangePassword') is True and len(page.inner_text('#slip-pw')) >= 6, ns)
        page.click('#slip-close')
        # import students
        page.evaluate("""() => { window.__xlsxInput = { SheetNames: ['Students'], Sheets: { Students: { __rows: [
            {'Roll Number':'BSF-23-011','Name':'Imported One','Program':'BS Finance','Semester':5,'Courses':'FIN301, FIN405','Password':''},
            {'Roll Number':'BSF-23-001','Name':'Dup','Program':'x','Semester':1,'Courses':'','Password':''} ] } } }; }""")
        page.set_input_files('#import-file', {'name': 's.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'x'})
        page.wait_for_timeout(1200)
        check('student import created 1 skipped 1', '1 created, 1 skipped' in page.inner_text('#import-progress'), page.inner_text('#import-progress'))
        check('import offers one-time login slips', page.is_visible('#btn-slips') and 'loginPassword' not in dbget()['students']['BSF-23-011'])
        page.click('#btn-slips'); page.wait_for_timeout(300)
        slip = page.evaluate("window.__downloads[window.__downloads.length - 1]")
        check('login slips file has the temporary password', slip['filename'].startswith('login-slips') and 'Temporary Password' in slip['sheets'][0]['aoa'][0] and len(slip['sheets'][0]['aoa']) == 2, slip['sheets'][0]['aoa'][:2])

        # ---- courses ----
        visit('courses.html', shot='admin-courses.png')
        check('courses filtered to active term? (none set → all 3)', len(page.query_selector_all('#table-body tr')) == 3, len(page.query_selector_all('#table-body tr')))
        page.click('#btn-add')
        page.fill('#f-code', 'fin999'); page.fill('#f-term', 'Fall 2026'); page.fill('#f-title', 'Test Course'); page.fill('#f-class', 'BBA'); page.fill('#f-credits', '3'); page.fill('#f-semester', '2')
        page.click('#btn-save'); page.wait_for_timeout(700)
        check('course added uppercase', 'FIN999' in dbget()['courses'])
        page.click("#table-body tr:has-text('FIN999') button:has-text('Delete')")
        page.click('#delete-confirm'); page.wait_for_timeout(900)
        check('course deleted', 'FIN999' not in dbget()['courses'])

        # ---- grade items ----
        visit('assignments.html', shot='admin-assignments.png')
        check('assignments list (2)', len(page.query_selector_all('#gi-body tr')) == 2, len(page.query_selector_all('#gi-body tr')))
        page.click('#gi-add')
        page.fill('#gi-title', 'Assignment 3'); page.select_option('#gi-course', 'FIN301'); page.fill('#gi-due', iso(today + datetime.timedelta(days=9))); page.fill('#gi-total', '25')
        page.uncheck('#gi-count')
        page.click('#gi-save'); page.wait_for_timeout(700)
        new = [v for v in dbget()['gradeItems'].values() if v['title'] == 'Assignment 3']
        check('assignment created not-counted', new and new[0]['countInGrade'] is False and new[0]['totalMarks'] == 25, new)
        page.click("#gi-body tr:has-text('Assignment 1') button:has-text('Marks')"); page.wait_for_timeout(600)
        check('marks grid rows (5 enrolled incl. inactive? 5 FIN301 active + Hina inactive + new)', len(page.query_selector_all('#gi-marks-body tr')) >= 5, len(page.query_selector_all('#gi-marks-body tr')))
        page.fill("#gi-marks-body tr[data-roll='BSF-23-004'] .m-marks", '15')
        page.fill("#gi-marks-body tr[data-roll='BSF-23-001'] .m-marks", '99')
        page.click('#gi-marks-save'); page.wait_for_timeout(300)
        check('over-max marks blocked', 'fix the red boxes' in page.inner_text('#gi-marks-msg'), page.inner_text('#gi-marks-msg'))
        page.fill("#gi-marks-body tr[data-roll='BSF-23-001'] .m-marks", '19')
        page.click('#gi-marks-save'); page.wait_for_timeout(700)
        check('marks saved', dbget()['gradeMarks']['a1__BSF-23-004']['marksObtained'] == 15)
        page.click('#gi-marks-close')
        visit('quizzes-tasks.html')
        check('quizzes tab (2 FIN301 + 1 FIN405)', len(page.query_selector_all('#gi-body tr')) == 3, len(page.query_selector_all('#gi-body tr')))
        page.click('#gi-tabs .tab-btn[data-type=task]'); page.wait_for_timeout(500)
        check('tasks tab (1)', len(page.query_selector_all('#gi-body tr')) == 1)
        visit('presentations.html')
        page.click("#gi-body tr:has-text('Presentation Round 1') button:has-text('Topics')"); page.wait_for_timeout(600)
        check('presentation grid has topic inputs', page.query_selector('#gi-marks-body .m-topic') is not None)

        # ---- gradebook ----
        errs = visit('marks.html?course=FIN301', settle=1400, shot='admin-gradebook.png')
        check('gradebook loads', not errs, errs)
        gb_rows = page.query_selector_all('#gb-body tr')
        check('gradebook rows = active FIN301 students', len(gb_rows) >= 5, len(gb_rows))
        check('gradebook summary + distribution chart', page.is_visible('#gb-summary') and page.query_selector('#gb-dist svg') is not None)
        txt = page.inner_text('#gb-body')
        check('gradebook shows grades', re.search(r'\b[ABCDF][+-]?\b', txt) is not None, txt[:300])
        page.fill(".adj-input[data-roll='BSF-23-001'][data-field=bonus]", '3')
        page.dispatch_event(".adj-input[data-roll='BSF-23-001'][data-field=bonus]", 'change'); page.wait_for_timeout(700)
        check('bonus saved', dbget()['gradebookAdjustments'].get('FIN301__BSF-23-001', {}).get('bonusMarks') == 3)
        page.click('#btn-export-gb'); page.wait_for_timeout(200)
        check('gradebook export', page.evaluate('window.__downloads')[-1]['filename'].startswith('gradebook-FIN301'))
        page.click('.tabs > .tab-btn[data-tab=exams]')
        check('exams tab lists midterm', 'Midterm' in page.inner_text('#gi-body'))

        # ---- reports: every type ----
        visit('reports.html', shot='admin-reports.png')
        for rid, course, extra in [('attendance', '', None), ('attlog', 'FIN301', None), ('gradebook', 'FIN301', None), ('marks', 'FIN301', None),
                                   ('coverage', '', None), ('coverage', 'FIN301', None), ('atrisk', '', None), ('transcript', '', 'BSF-23-002'),
                                   ('presentations', '', None), ('students', '', None), ('courses', '', None)]:
            errors.clear()
            page.click(f'.report-type[data-id={rid}]')
            if course: page.select_option('#r-course', course)
            elif page.is_visible('#r-course'): page.select_option('#r-course', '')
            if extra: page.fill('#r-student', extra)
            page.click('#btn-generate'); page.wait_for_timeout(900)
            msg = page.inner_text('#report-msg')
            ok = page.is_visible('#report-output') and 'Could not' not in msg and not [e for e in errors if 'net::' not in e]
            check(f'report {rid} {course}', ok, (msg, errors))
            page.click('#btn-out-excel'); page.wait_for_timeout(100)
            page.screenshot(path=os.path.join(OUT, f'report-{rid}{course}.png'), full_page=True)
        dl = page.evaluate('window.__downloads')
        check('report excel downloads', len(dl) >= 11, len(dl))
        txt = page.inner_text('#out-body')
        # transcript last? check gradebook values separately
        # ---- settings: change rules and verify effect ----
        visit('settings.html')
        page.select_option("#status-body tr:nth-child(3) .st-rule", 'absent')
        page.fill('#s-threshold', '80')
        page.fill('#s-term', 'Fall 2026')
        page.fill('#s-teacher', 'Dr. Sanaullah Khan')
        page.select_option('#s-show-standing', 'true')
        page.click('#btn-save-settings'); page.wait_for_timeout(700)
        s = dbget()['settings']['app']
        leave = [x for x in s['attendance']['statuses'] if x['key'] == 'leave'][0]
        check('settings saved', leave['rule'] == 'absent' and 'statusRules' not in s['attendance'] and s['attendance']['warningThreshold'] == 80 and s['activeTerm'] == 'Fall 2026', s.get('attendance'))
        visit('courses.html')
        check('active term filters course list', len(page.query_selector_all('#table-body tr')) == 2, len(page.query_selector_all('#table-body tr')))
        page.fill('#s-weeks' if False else '#search-input', '')
        # v5.1: weights are marks — any total is fine, but at least one category needs marks
        visit('settings.html')
        page.eval_on_selector_all('#cat-body .ct-w', 'xs => xs.forEach(x => { x.value = 0; x.dispatchEvent(new Event("input")); })')
        page.click('#btn-save-settings'); page.wait_for_timeout(300)
        check('settings reject a total of 0 marks', 'needs marks above 0' in page.inner_text('#settings-msg'), page.inner_text('#settings-msg'))

        # ================= V3: custom attendance options =================
        # v2-shaped settings (statusRules) must still be honoured
        page.evaluate("""() => { const d = JSON.parse(localStorage.getItem('__fakedb')); const a = d.settings.app.attendance;
            delete a.statuses; a.statusRules = {present:'present', late:'half', absent:'absent', leave:'excluded', excused:'excluded'};
            localStorage.setItem('__fakedb', JSON.stringify(d)); sessionStorage.clear(); }""")
        visit('settings.html')
        check('v2 statusRules migrated into options (late = half)', page.eval_on_selector('#status-body tr:nth-child(4) .st-rule', 'e => e.value') == 'half')
        page.click('#btn-add-status')
        page.fill('#status-body tr:last-child .st-label', 'Medical')
        page.fill('#status-body tr:last-child .st-code', 'M')
        page.select_option('#status-body tr:last-child .st-color', 'info')
        page.uncheck('#status-body tr:nth-child(5) .st-on')   # switch off Excused
        page.click('#btn-save-settings'); page.wait_for_timeout(600)
        st = dbget()['settings']['app']['attendance']['statuses']
        med = [x for x in st if x['label'] == 'Medical']
        check('custom option saved', len(med) == 1 and med[0]['code'] == 'M' and med[0]['key'].startswith('c_'), st)
        check('excused switched off', [x for x in st if x['key'] == 'excused'][0]['enabled'] is False)
        # duplicate code is rejected
        page.fill('#status-body tr:last-child .st-code', 'a')
        page.click('#btn-save-settings'); page.wait_for_timeout(300)
        check('duplicate code rejected', 'share the code' in page.inner_text('#settings-msg'), page.inner_text('#settings-msg'))
        # lists
        visit('settings.html')
        page.fill('#l-exams', 'Mid Exam\nQuiz Test\nFinal Internal')
        page.fill('#l-cats', 'Notes\nVideos')
        page.click('#btn-save-settings'); page.wait_for_timeout(600)
        check('lists saved', dbget()['settings']['app']['lists']['examNames'][0] == 'Mid Exam')
        # attendance page uses the new options
        visit('attendance.html?course=FIN301&date=' + iso(today - datetime.timedelta(days=2)))
        labels = [b.inner_text() for b in page.query_selector_all('#mark-body tr:first-child .status-btn')]
        check('marking buttons follow settings (Excused hidden, Medical shown)', 'Medical' in labels and 'Excused' not in labels, labels)
        page.click("#mark-body tr:nth-child(1) .status-btn:has-text('Medical')")
        page.click('#btn-save-attendance'); page.wait_for_timeout(800)
        mk = med[0]['key']
        rec = dbget()['attendanceSummary']['FIN301__BSF-23-001']['days']
        check('custom option saved on record', rec.get(iso(today - datetime.timedelta(days=2))) == mk, rec.get(iso(today - datetime.timedelta(days=2))))
        page.click('.tab-btn[data-tab=report]'); page.click('#btn-run-report'); page.wait_for_timeout(700)
        check('report header shows custom code', '>M<' in page.inner_html('#report-head'), page.inner_html('#report-head'))
        page.click('.tab-btn[data-tab=bulk]')
        page.select_option('#bulk-course', 'FIN301')
        d3 = iso(today - datetime.timedelta(days=3))
        page.evaluate("""([d]) => { window.__xlsxInput = { SheetNames: ['Attendance'], Sheets: { Attendance: { __aoa: [['Roll Number','Name', d], ['BSF-23-002','Sara','m'], ['BSF-23-004','Ayesha','Medical']] } } }; }""", [d3])
        page.set_input_files('#bulk-file', {'name': 'a.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'x'})
        page.wait_for_timeout(800)
        d = dbget()['attendanceSummary']
        check('excel import accepts custom code and label', d['FIN301__BSF-23-002']['days'].get(d3) == mk and d['FIN301__BSF-23-004']['days'].get(d3) == mk)
        visit('marks.html')
        page.click('.tabs > .tab-btn[data-tab=exams]'); page.click('#gi-add')
        opts = [o.inner_text() for o in page.query_selector_all('#gi-exam-title option')]
        check('exam names come from Settings list', opts[:2] == ['Mid Exam', 'Quiz Test'], opts)
        page.click('#gi-cancel')
        visit('course-content.html')
        check('file categories from Settings list', [o.inner_text() for o in page.query_selector_all('#upload-category option')] == ['Notes', 'Videos'])
        visit('reports.html')
        page.click('.report-type[data-id=attlog]'); page.select_option('#r-course', 'FIN301'); page.click('#btn-generate'); page.wait_for_timeout(800)
        check('daily log shows custom code M', '>M<' in page.inner_html('#out-body'))

        # ================= V3: online quizzes =================
        errs = visit('quiz-builder.html', shot='quiz-list.png')
        check('quiz list loads', not errs and len(page.query_selector_all('#ql-body tr')) >= 2, errs)
        page.click('#btn-new-quiz')
        page.fill('#nq-title', 'Online Quiz A'); page.select_option('#nq-course', 'FIN301'); page.click('#nq-create')
        page.wait_for_url('**/quiz-builder.html?item=*'); page.wait_for_timeout(900)
        qid = page.url.split('item=')[1]
        check('new online quiz created as draft', dbget()['gradeItems'][qid]['online']['status'] == 'draft')
        # one question by hand
        page.select_option('#q-new-type', 'mcq'); page.click('#btn-q-add')
        page.fill('#q-list .q-card:last-child .q-text-in', 'Capital of Pakistan?')
        for k, txt in enumerate(['Lahore', 'Islamabad', 'Karachi', 'Peshawar']):
            page.fill(f'#q-list .q-card:last-child .q-edit-opt[data-k="{k}"] .q-opt-in', txt)
        page.click('#btn-q-save'); page.wait_for_timeout(300)
        check('save blocked until correct option ticked', 'tick the correct option' in page.inner_text('#q-save-msg'), page.inner_text('#q-save-msg'))
        page.check('#q-list .q-card:last-child .q-edit-opt[data-k="1"] .q-corr')
        page.click('#btn-q-save'); page.wait_for_timeout(700)
        d = dbget()
        q1 = d['quizPapers'][qid]['questions'][0]
        check('question saved without answer in paper', q1['text'] == 'Capital of Pakistan?' and 'key' not in q1 and d['quizKeys'][qid]['answers'][q1['id']] == 1, (q1, d['quizKeys'].get(qid)))
        # Excel import (append)
        page.evaluate("""() => { window.__xlsxInput = { SheetNames: ['Questions'], Sheets: { Questions: { __aoa: [
            ['Type','Question','Option A','Option B','Option C','Option D','Option E','Option F','Correct','Marks'],
            ['MCQ','Which ratio measures liquidity?','Debt ratio','Current ratio','ROE','P/E','','','B',1],
            ['Multiple','Capital budgeting methods?','NPV','IRR','Current ratio','Payback','','','A,B,D',2],
            ['TrueFalse','A rupee today is worth more than tomorrow.','','','','','','','True',1],
            ['Short','NPV stands for?','','','','','','','Net Present Value|NPV',1] ] } } }; }""")
        dlg_mode['dismiss_next'] = True  # Cancel = append
        page.set_input_files('#q-import-file', {'name': 'q.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'x'})
        page.wait_for_timeout(700)
        check('excel questions appended (5 total)', page.inner_text('#q-count') == '5', page.inner_text('#q-count'))
        page.click('#btn-q-save'); page.wait_for_timeout(700)
        d = dbget()
        check('total marks = 6', d['gradeItems'][qid]['totalMarks'] == 6, d['gradeItems'][qid]['totalMarks'])
        page.click('#btn-q-preview'); page.wait_for_timeout(200)
        check('student preview renders 5 questions', len(page.query_selector_all('#pv-body .q-card')) == 5)
        page.click('#pv-close')
        page.screenshot(path=os.path.join(OUT, 'quiz-builder.png'), full_page=True)
        # settings: 1-minute limit, negative marking
        page.click('.tabs .tab-btn[data-tab=qsettings]')
        page.fill('#qs-duration', '1'); page.select_option('#qs-negative', '0.25'); page.select_option('#qs-shuffle-q', 'false'); page.select_option('#qs-shuffle-o', 'false')
        page.click('#btn-qs-save'); page.wait_for_timeout(500)
        on = dbget()['gradeItems'][qid]['online']
        check('quiz settings saved', on['durationMin'] == 1 and on['negativeMark'] == 0.25 and on['shuffleQuestions'] is False, on)

        # student cannot see the paper while draft
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_s1', email:'s1'}))")
        visit('student-quizzes.html')
        check('draft quiz hidden from student', 'Online Quiz A' not in page.inner_text('#sq-area'))
        denied = page.evaluate(f"db.collection('quizPapers').doc('{qid}').get().then(()=>false).catch(()=>true)")
        check('draft questions not readable by student', denied is True)
        keyDenied = page.evaluate(f"db.collection('quizKeys').doc('{qid}').get().then(()=>false).catch(()=>true)")
        check('answer key never readable by student', keyDenied is True)

        # admin opens the quiz
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_admin', email:'admin@x.com'}))")
        visit('quiz-builder.html?item=' + qid)
        page.click('#btn-qz-open'); page.wait_for_timeout(600)
        check('quiz opened', dbget()['gradeItems'][qid]['online']['status'] == 'open')

        # student 1 takes it: answers Q1 right (Islamabad), Q2 wrong, multi right, TF right, short right
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_s1', email:'s1'}))")
        visit('student-dashboard.html', settle=1100)
        check('student dashboard shows open quiz banner', 'Online Quiz A' in page.inner_text('#quiz-banner'), page.inner_text('#quiz-banner'))
        visit('student-quizzes.html', shot='student-quiz-list.png')
        check('student sees Start quiz', 'Start quiz' in page.inner_text('#sq-area'))
        page.click("text=Start quiz"); page.wait_for_timeout(600)
        page.click('#btn-start'); page.wait_for_timeout(1000)
        check('attempt created with server time', dbget()['quizAttempts'].get(qid + '__BSF-23-001', {}).get('status') == 'started')
        cards = page.query_selector_all('#q-area .q-card')
        check('student sees 5 questions + timer', len(cards) == 5 and page.inner_text('#time-left') != '--:--', (len(cards), page.inner_text('#time-left')))
        page.screenshot(path=os.path.join(OUT, 'student-quiz-taking.png'), full_page=True)
        page.click("#qc-0 label:has-text('Islamabad')")
        page.click("#qc-1 label:has-text('Debt ratio')")
        for t in ['NPV', 'IRR', 'Payback']: page.click(f"#qc-2 label:has-text('{t}')")
        page.click("#qc-3 label:has-text('True')")
        page.fill('#qc-4 .q-short-ans', '  net present VALUE ')
        page.wait_for_timeout(1900)
        saved = dbget()['quizAttempts'][qid + '__BSF-23-001']['answers']
        check('answers autosaved', len(saved) == 5, saved)
        page.click('#btn-submit'); page.wait_for_timeout(900)
        check('student submitted', dbget()['quizAttempts'][qid + '__BSF-23-001']['status'] == 'submitted' and 'submitted' in page.inner_text('#sq-area'))
        visit('student-quizzes.html?take=' + qid)
        check('cannot retake', 'already completed' in page.inner_text('#sq-area'))
        # student 2 runs out of time (simulate clock +5 min)
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_s2', email:'s2'}))")
        visit('student-quizzes.html?take=' + qid)
        page.click('#btn-start'); page.wait_for_timeout(900)
        page.click("#qc-0 label:has-text('Lahore')"); page.wait_for_timeout(1900)
        page.evaluate("(() => { const real = Date.now; Date.now = () => real() + 5 * 60000; })()")
        page.wait_for_timeout(1600)
        check('time-over auto handled', 'Time is up' in page.inner_text('#sq-area'), page.inner_text('#sq-area')[:200])

        # admin results, marks, publish
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_admin', email:'admin@x.com'}))")
        visit('quiz-builder.html?item=' + qid)
        page.click('.tabs .tab-btn[data-tab=results]'); page.wait_for_timeout(900)
        txt = page.inner_text('#r-body')
        # s1: Q1 1 + Q2 wrong -0.25 + multi 2 + tf 1 + short 1 = 4.75 ; s2: Q1 wrong -0.25 -> 0 (floored)
        check('auto-marking with negative marking (4.75 / 6)', '4.75' in txt, txt[:400])
        check('second attempt listed', 'Sara Ahmed' in txt and ('Time over' in txt or 'In progress' in txt), txt[:600])
        page.click('#btn-r-publish'); page.wait_for_timeout(1000)
        d = dbget()
        gm = d['gradeMarks'].get(qid + '__BSF-23-001', {})
        check('marks saved to gradebook', gm.get('marksObtained') == 4.75 and gm.get('totalMarks') == 6, gm)
        check('results published with key', d['gradeItems'][qid]['online']['published'] is True and 'answerKey' in d['quizPapers'][qid])
        page.screenshot(path=os.path.join(OUT, 'quiz-results.png'), full_page=True)
        # student review
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_s1', email:'s1'}))")
        visit('student-quizzes.html')
        check('student sees score', 'Score 4.75 / 6' in page.inner_text('#sq-area'), page.inner_text('#sq-area')[:300])
        visit('student-quizzes.html?review=' + qid, shot='student-quiz-review.png')
        check('review marks right & wrong', len(page.query_selector_all('.q-opt.right')) >= 4 and len(page.query_selector_all('.q-opt.wrong')) == 1)
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_admin', email:'admin@x.com'}))")
        # gradebook includes the online quiz
        visit('marks.html?course=FIN301', settle=1400)
        check('gradebook still runs with quiz marks', len(page.query_selector_all('#gb-body tr')) >= 5)
        # ================= V3: live check-in =================
        visit('attendance.html?course=FIN301&date=' + iso(today))
        page.click('#btn-checkin'); page.wait_for_timeout(400)
        page.click('#ci-start'); page.wait_for_timeout(800)
        pin = page.inner_text('#ci-code').strip()
        check('check-in code shown (6 digits)', re.fullmatch(r'\d{6}', pin) is not None, pin)
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_s1', email:'s1'}))")
        visit('student-dashboard.html', settle=1100)
        page.select_option('#ci-course-sel', 'FIN301')
        page.fill('#ci-code-in', '000000' if pin != '000000' else '111111'); page.click('#ci-submit'); page.wait_for_timeout(500)
        check('wrong code rejected', 'wrong' in page.inner_text('#ci-result'), page.inner_text('#ci-result'))
        page.fill('#ci-code-in', pin); page.click('#ci-submit'); page.wait_for_timeout(500)
        check('student checked in', 'Checked in' in page.inner_text('#ci-result'), page.inner_text('#ci-result'))
        page.fill('#ci-code-in', pin); page.click('#ci-submit'); page.wait_for_timeout(500)
        check('second check-in blocked', 'already checked in' in page.inner_text('#ci-result'))
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_admin', email:'admin@x.com'}))")
        visit('attendance.html?course=FIN301&date=' + iso(today))
        page.click('#btn-checkin'); page.wait_for_timeout(900)
        check('running check-in resumes with count 1', page.inner_text('#ci-code').strip() == pin and page.inner_text('#ci-count') == '1', (page.inner_text('#ci-code'), page.inner_text('#ci-count')))
        page.screenshot(path=os.path.join(OUT, 'checkin.png'))
        page.click('#ci-apply'); page.wait_for_timeout(400)
        sel = page.inner_text("#mark-body tr:has-text('BSF-23-001') .status-btn.selected")
        sel2 = page.inner_text("#mark-body tr:has-text('BSF-23-002') .status-btn.selected")
        check('apply marks checked-in present, others absent', sel == 'Present' and sel2 == 'Absent', (sel, sel2))
        page.click('#btn-save-attendance'); page.wait_for_timeout(700)
        check('check-in attendance saved', dbget()['attendanceSummary']['FIN301__BSF-23-002']['days'].get(iso(today)) == 'absent')

        # ================= V3: online assignment submission =================
        visit('assignments.html')
        page.click("#gi-body tr:has-text('Assignment 2') button:has-text('Edit')")
        page.check('#gi-allow-sub'); page.click('#gi-save'); page.wait_for_timeout(600)
        check('assignment allows submission', dbget()['gradeItems']['a2'].get('allowSubmission') is True)
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_s1', email:'s1'}))")
        visit('student-assignments.html', settle=1000)
        form = "form.sub-form[data-item=a2]"
        page.fill(form + ' .sub-url', 'https://drive.google.com/file/d/abc/view')
        page.fill(form + ' .sub-note', 'Final version')
        page.click(form + ' button'); page.wait_for_timeout(600)
        sub = dbget().get('submissions', {}).get('a2__BSF-23-001', {})
        check('student submitted a link', sub.get('url', '').startswith('https://drive') and sub.get('note') == 'Final version', sub)
        page.screenshot(path=os.path.join(OUT, 'student-submission.png'), full_page=True)
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_admin', email:'admin@x.com'}))")
        visit('assignments.html')
        page.click("#gi-body tr:has-text('Assignment 2') button:has-text('Marks')"); page.wait_for_timeout(700)
        txt = page.inner_text('#gi-marks-body')
        check('teacher sees submission + on-time flag', 'On time' in txt and 'Not submitted' in txt, txt[:300])
        page.click('#gi-marks-close')

        # help page
        errs = visit('help.html', shot='help.png')
        check('help page loads', not errs, errs)

        # ---- announcements & content ----
        visit('announcements.html')
        page.fill('#f-title', 'Test'); page.fill('#f-body', 'Hello class'); page.click('#btn-save'); page.wait_for_timeout(600)
        check('announcement posted', any(a['title'] == 'Test' for a in dbget()['announcements'].values()))
        visit('course-content.html')
        page.click('#file-mode button[data-mode=link]')
        page.fill('#upload-filename', 'Slides 2'); page.fill('#upload-link', 'javascript:alert(1)'); page.click('#btn-upload'); page.wait_for_timeout(200)
        check('unsafe link rejected', 'https://' in page.inner_text('#upload-msg'))
        page.fill('#upload-link', 'https://drive.google.com/z'); page.click('#btn-upload'); page.wait_for_timeout(500)
        check('file added', any(f['fileName'] == 'Slides 2' for f in dbget()['courseContent'].values()))

        # ---- backup ----
        visit('backup.html')
        page.click('#btn-backup-excel'); page.wait_for_timeout(800)
        dl = page.evaluate('window.__downloads')[-1]
        names = [s['name'] for s in dl['sheets']]
        check('excel backup has new collections', 'attendanceSummary' in names and 'coursePlans' in names and 'settings' in names, names)
        check('last backup recorded', 'lastBackupAt' in dbget()['settings']['app'])

        # ---- dark mode + mobile screenshots ----
        visit('admin-dashboard.html')
        page.click('#theme-toggle'); page.click('#theme-toggle')
        page.wait_for_timeout(200)
        check('dark mode applied', page.evaluate("document.documentElement.dataset.theme") == 'dark')
        page.screenshot(path=os.path.join(OUT, 'dark-dashboard.png'), full_page=True)
        visit('course-plan.html?course=FIN301', shot='dark-plan.png')
        page.click('#theme-toggle')  # back to auto
        page.set_viewport_size({'width': 390, 'height': 844})
        visit('attendance.html?course=FIN301', shot='mobile-attendance.png')
        visit('course-plan.html?course=FIN301', shot='mobile-plan.png')
        overflow = page.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')
        check('mobile plan has no horizontal page scroll', not overflow)
        page.set_viewport_size({'width': 1366, 'height': 900})

        # ================= STUDENT =================
        snapshot = dbget()
        page.evaluate("localStorage.removeItem('__fakeauth')")
        # login flow via UI
        errors.clear()
        page.goto(BASE + '/index.html'); page.wait_for_timeout(500)
        page.click('#tab-student')
        page.fill('#student-roll', 'BSF-23-002'); page.fill('#student-password', 'pw2pw2')
        page.click('#student-submit'); page.wait_for_timeout(1500)
        check('student login redirects to dashboard', page.url.endswith('student-dashboard.html'), page.url)
        student_pages = ['student-dashboard.html', 'student-course-plan.html', 'student-attendance.html', 'student-marks.html',
                         'student-assignments.html', 'student-presentations.html', 'student-course-content.html',
                         'student-announcements.html', 'student-account.html', 'student-quizzes.html', 'student-help.html']
        for pth in student_pages:
            errs = visit(pth, shot='student-' + pth.split('.')[0] + '.png', settle=1100)
            check(f'student page loads clean: {pth}', not errs, errs)
            check(f'student chip: {pth}', page.inner_text('#student-name') == 'Sara Ahmed', page.inner_text('#student-name'))
        visit('student-dashboard.html', settle=1100)
        check('student dashboard course cards (2)', len(page.query_selector_all('#courses-list .progress-card')) == 2)
        check('student sees FIN301 announcement', 'FIN301 quiz' in page.inner_text('#announcements-list'))
        visit('student-marks.html', settle=1100)
        check('student standing visible (setting on)', page.is_visible('#standing'), page.inner_text('body')[:300])
        visit('student-course-plan.html?course=FIN301', settle=1000)
        check('student plan shows weeks', len(page.query_selector_all('.week-card')) == 16)
        # change own password
        visit('student-account.html')
        page.fill('#pw-current', 'pw2pw2'); page.fill('#pw-new', 'newpass9'); page.fill('#pw-new2', 'newpass9')
        page.click('#pw-save'); page.wait_for_timeout(700)
        st = dbget()['students']['BSF-23-002']
        check('student password changed; no copy kept in the database', 'loginPassword' not in st and st.get('passwordChangedAt') and page.evaluate("JSON.parse(localStorage.getItem('__fakeusers'))")[st and 'bsf23002' and [k for k, v in page.evaluate("JSON.parse(localStorage.getItem('__fakeusers'))").items() if v['uid'] == 'uid_s2'][0]]['password'] == 'newpass9', page.inner_text('#pw-msg'))
        page.fill('#pw-current', 'wrong'); page.fill('#pw-new', 'abcdef1'); page.fill('#pw-new2', 'abcdef1'); page.click('#pw-save'); page.wait_for_timeout(500)
        check('wrong current password rejected', 'not correct' in page.inner_text('#pw-msg'))
        # student cannot reach admin pages
        page.goto(BASE + '/admin-dashboard.html'); page.wait_for_timeout(900)
        check('student bounced from admin page', page.url.endswith('index.html') or 'student-dashboard' in page.url, page.url)

        # ---- permission errors degrade gracefully ----
        page.evaluate("localStorage.setItem('__fakeauth', JSON.stringify({uid:'uid_s2', email:'x'}))")
        errs = None
        page.add_init_script("window.__failCollections = ['coursePlans']")
        errs = visit('student-dashboard.html', settle=1100)
        check('student dashboard survives plan permission error', not [e for e in errs if 'pageerror' in e], errs)

        browser.close()
    httpd.shutdown()
    fails = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(fails)} passed, {len(fails)} failed')
    return 0 if not fails else 1

if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        traceback.print_exc()
        httpd.shutdown()
        sys.exit(2)
