#!/usr/bin/env python3
"""v4.3 browser tests: members only, forgot password, password-free export, App Check."""
import os, sys, re, traceback
sys.argv = sys.argv[:1]
import run as R
import test_v4 as T
from playwright.sync_api import sync_playwright

check, BASE, OUT = R.check, R.BASE, R.OUT


def main():
    db, users = T.seed_v4()
    n_logins = sum(1 for s in db['students'].values() if s.get('authUid'))
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, timezone_id='Asia/Karachi', service_workers='block', accept_downloads=True)
        page = ctx.new_page()
        R.route(page)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        answer = {'confirm': True}
        page.on('dialog', lambda d: d.accept() if answer['confirm'] else d.dismiss())
        ADMIN = {'uid': 'uid_admin', 'email': 'admin@x.com'}
        S1 = {'uid': 'uid_s1', 'email': 'bsf23001.abc1@students.sanaullah-classroom.local'}
        STRANGER = {'uid': 'uid_stranger', 'email': 'someone@evil.com'}

        page.goto(BASE + '/manifest.json')
        page.evaluate("""([db, users]) => { localStorage.clear(); localStorage.setItem('__fakedb', JSON.stringify(db));
            localStorage.setItem('__fakeusers', JSON.stringify(users)); }""", [db, users])
        dbget = lambda: page.evaluate("JSON.parse(localStorage.getItem('__fakedb'))")
        login = lambda u: page.evaluate("u => u ? localStorage.setItem('__fakeauth', JSON.stringify(u)) : localStorage.removeItem('__fakeauth')", u)
        can_read = lambda col: page.evaluate(f"db.collection('{col}').get().then(() => true, () => false)")

        def visit(path, settle=1400):
            errors.clear()
            page.goto(BASE + '/' + path)
            page.wait_for_timeout(settle)
            return list(errors)

        # ---- before activation: behaves like v4.2 (no downtime) ----
        login(STRANGER)
        visit('manifest.json', 200); page.goto(BASE + '/index.html'); page.wait_for_timeout(600)
        check('before activation: nothing changes yet (stranger still reads courses)', can_read('courses'))
        login(ADMIN)
        errs = visit('admin-dashboard.html', 1800)
        check('dashboard loads (v4.3)', not errs, errs)
        check('dashboard asks you to activate the members list', 'Security step needed' in page.inner_text('#banners'), page.inner_text('#banners')[:200])
        check('menu shows a version number', re.search(r'Version \d+\.\d', page.inner_text('aside.sidebar')) is not None)
        errs = visit('settings.html#maintenance', 1600)
        check('settings loads (v4.3)', not errs, errs)
        check('members box shows OFF', 'Members list is off' in page.inner_text('#members-box'), page.inner_text('#members-box')[:200])
        page.click('#btn-members'); page.wait_for_timeout(1500)
        d = dbget()
        mem = d.get('members') or {}
        check(f'activation adds every student login ({n_logins}) + you', len([m for m in mem.values() if m['role'] == 'student']) == n_logins and mem.get('uid_admin', {}).get('role') == 'admin', len(mem))
        check('member entries carry the right roll number', mem.get('uid_s1', {}).get('rollNumber') == 'BSF-23-001', mem.get('uid_s1'))
        check('switch is on', 'membersActive' in (d.get('settings') or {}))
        check('settings shows ON + message', 'Members list is on' in page.inner_text('#members-box') and 'Strangers are now blocked' in page.inner_text('#members-msg'), page.inner_text('#members-box')[:300])
        check('activation recorded in Change History', any(e['action'] == 'Members list activated' for e in (d.get('auditLog') or {}).values()))
        page.screenshot(path=os.path.join(OUT, 'v43-members.png'), full_page=True)
        visit('admin-dashboard.html', 1600)
        check('dashboard banner gone after activation', 'Security step needed' not in page.inner_text('#banners'))

        # ---- after activation ----
        login(STRANGER)
        page.goto(BASE + '/index.html'); page.wait_for_timeout(600)
        blocked = all(not can_read(c) for c in ['courses', 'coursePlans', 'settings', 'gradeItems', 'announcements', 'courseContent', 'ebooks'])
        check('stranger account now reads nothing', blocked)
        check('stranger cannot add themselves to the members list', page.evaluate("db.collection('members').doc('uid_stranger').set({role:'student', rollNumber:'BSF-23-001'}).then(() => false, () => true)"))
        check('stranger cannot switch the protection off', page.evaluate("db.collection('settings').doc('membersActive').delete().then(() => false, () => true)"))
        login(S1)
        for path in ['student-dashboard.html', 'student-course-content.html', 'student-quizzes.html', 'student-marks.html', 'student-course-plan.html', 'student-announcements.html']:
            errs = visit(path, 1500)
            body = page.inner_text('main') if page.query_selector('main') else page.inner_text('body')
            check(f'student page works with members on: {path}', not errs and 'insufficient permissions' not in body and 'Could not load' not in body, (errs, body[:200]))
        check('student sees announcements', 'Welcome' in (visit('student-announcements.html', 1300) or page.inner_text('body')))
        check('student can read own member entry only', page.evaluate("db.collection('members').doc('uid_s1').get().then(d => d.exists, () => false)")
              and page.evaluate("db.collection('members').doc('uid_s2').get().then(() => false, () => true)"))

        # ---- students added / deleted keep the list right ----
        login(ADMIN)
        visit('students.html', 1500)
        page.click('#btn-add'); page.wait_for_timeout(400)
        page.fill('#f-roll', 'BSF-23-099'); page.fill('#f-name', 'New Student'); page.fill('#f-program', 'BS Finance'); page.fill('#f-semester', '5'); page.click('#course-chips .chip-btn[data-code=FIN301]'); page.fill('#f-password', 'secret1')
        page.click('#btn-save'); page.wait_for_timeout(1800)
        d = dbget()
        uid = (d['students'].get('BSF-23-099') or {}).get('authUid')
        check('new student is added to the members list', uid and (d.get('members') or {}).get(uid, {}).get('rollNumber') == 'BSF-23-099', uid)
        page.evaluate("confirmDelete('BSF-23-099')"); page.wait_for_timeout(1200)
        check('deleted student is removed from the members list (old login blocked)', uid not in (dbget().get('members') or {}))
        # quiet daily re-check repairs a missing entry
        d = dbget(); d['members'].pop('uid_s2', None)
        page.evaluate("d => { localStorage.setItem('__fakedb', JSON.stringify(d)); localStorage.setItem('sc_members_synced', '1'); }", d)
        visit('admin-dashboard.html', 1800)
        check('daily check re-adds a missing member', 'uid_s2' in (dbget().get('members') or {}))

        # ---- password-free export ----
        visit('students.html', 1500)
        answer['confirm'] = False
        page.click('#btn-export'); page.wait_for_timeout(400)
        hdr = page.evaluate("window.__downloads[window.__downloads.length - 1].sheets[0].aoa[0]")
        check('student export never contains passwords', 'Password' not in hdr and 'Roll Number' in hdr, hdr)
        # ---- forgot password ----
        login(None)
        errs = visit('index.html', 900)
        check('login page loads (v4.3)', not errs, errs)
        page.click('#admin-forgot'); page.wait_for_timeout(300)
        check('forgot password asks for your email first', 'Type your administrator email' in page.inner_text('#msg'))
        page.fill('#admin-email', 'admin@x.com'); page.click('#admin-forgot'); page.wait_for_timeout(500)
        check('reset email sent to the admin address', page.evaluate("JSON.parse(localStorage.getItem('__resetEmails') || '[]')") == ['admin@x.com'] and 'password-reset email' in page.inner_text('#msg'), page.inner_text('#msg'))
        page.screenshot(path=os.path.join(OUT, 'v43-forgot.png'))
        page.click('#tab-student'); page.click('#student-forgot'); page.wait_for_timeout(200)
        check('students are told to ask their lecturer', 'Ask your lecturer' in page.inner_text('#msg'))
        check('no reCAPTCHA note while App Check is off', not page.is_visible('.recaptcha-note') and not page.evaluate('window.__appCheck'))

        # ---- App Check switches on with a site key ----
        keys = open(os.path.join(R.ROOT, 'js', 'firebase-keys.js')).read()
        page.route('**/js/firebase-keys.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=keys.replace('const appCheckSiteKey = "";', 'const appCheckSiteKey = "6LeTESTKEY";')))
        errs = visit('index.html', 900)
        check('App Check starts with your site key', page.evaluate('window.__appCheck && window.__appCheck.key') == '6LeTESTKEY' and page.is_visible('.recaptcha-note'), errs)
        login(ADMIN)
        errs = visit('admin-dashboard.html', 1600)
        check('app works normally with App Check on', not errs, errs)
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
