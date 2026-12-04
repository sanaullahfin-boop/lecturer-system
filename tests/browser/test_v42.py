#!/usr/bin/env python3
"""v4.2 browser tests: version label, What's new, app error log."""
import os, sys, traceback
sys.argv = sys.argv[:1]
import run as R
import test_v4 as T
from playwright.sync_api import sync_playwright

check, BASE, OUT = R.check, R.BASE, R.OUT
import re as _re
V = _re.search(r"APP_VERSION = '([^']+)'", open(os.path.join(R.ROOT, 'js', 'core.js')).read()).group(1)   # current app version


def main():
    db, users = T.seed_v4()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, timezone_id='Asia/Karachi', service_workers='block')
        page = ctx.new_page()
        R.route(page)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('dialog', lambda d: d.accept())
        ADMIN = {'uid': 'uid_admin', 'email': 'admin@x.com'}
        S1 = {'uid': 'uid_s1', 'email': 'bsf23001.abc1@students.sanaullah-classroom.local'}

        page.goto(BASE + '/manifest.json')
        page.evaluate("""([db, users]) => { localStorage.clear(); localStorage.setItem('__fakedb', JSON.stringify(db));
            localStorage.setItem('__fakeusers', JSON.stringify(users)); }""", [db, users])
        dbget = lambda: page.evaluate("JSON.parse(localStorage.getItem('__fakedb'))")
        login = lambda u: page.evaluate("u => u ? localStorage.setItem('__fakeauth', JSON.stringify(u)) : localStorage.removeItem('__fakeauth')", u)

        def visit(path, settle=1300):
            errors.clear()
            page.goto(BASE + '/' + path)
            page.wait_for_timeout(settle)
            return list(errors)

        # ---- version label + What's new ----
        login(ADMIN)
        errs = visit('admin-dashboard.html', 1800)
        check('dashboard loads (v4.2)', not errs, errs)
        check('menu shows the version number', f'Version {V}' in page.inner_text('aside.sidebar'), page.inner_text('aside.sidebar')[-80:])
        check("first visit on a device: no What's new popup", not page.query_selector('#whats-new'))
        page.evaluate("localStorage.setItem('sc_seen_version', '0.1')")
        visit('attendance.html', 1800)
        check("after an upgrade: What's new popup appears once", page.is_visible('#whats-new') and f'version {V}' in page.inner_text('#whats-new'), page.query_selector('#whats-new') and page.inner_text('#whats-new'))
        page.screenshot(path=os.path.join(OUT, 'v42-whats-new.png'))
        page.click('#whats-new-ok')
        check("popup closes and is remembered", not page.query_selector('#whats-new') and page.evaluate("localStorage.getItem('sc_seen_version')") == V)
        visit('attendance.html', 1800)
        check("popup does not come back", not page.query_selector('#whats-new'))

        # ---- error log ----
        login(S1)
        visit('student-dashboard.html', 1500)
        page.evaluate("""() => { for (let i = 0; i < 3; i++) setTimeout(() => { throw new Error('Test boom'); }, 10);
            setTimeout(() => { throw new Error('ResizeObserver loop limit exceeded'); }, 10);
            Promise.reject(new Error('Second problem')); }""")
        page.wait_for_timeout(900)
        logs = list((dbget().get('errorLog') or {}).values())
        msgs = sorted(e['message'] for e in logs)
        check('student page error is recorded once (duplicates skipped)', sum('Test boom' in m for m in msgs) == 1, msgs)
        check('unhandled promise errors are recorded', any('Second problem' in m for m in msgs), msgs)
        check('harmless browser noise is ignored', not any('ResizeObserver' in m for m in msgs), msgs)
        e0 = [e for e in logs if 'Test boom' in e['message']][0]
        check('error note has page, version, role, device and no name', e0['page'] == 'student-dashboard.html' and e0['version'] == V and e0['role'] == 'student'
              and 'Mozilla' in e0['ua'] and not any(k in e0 for k in ('rollNumber', 'name', 'email')), e0)
        page.evaluate("() => { for (let i = 0; i < 9; i++) setTimeout(() => { throw new Error('Flood ' + i); }, 5); }")
        page.wait_for_timeout(800)
        check('at most 5 error notes per page visit', len(dbget().get('errorLog') or {}) == 5, len(dbget().get('errorLog') or {}))
        denied = page.evaluate("db.collection('errorLog').get().then(() => false, () => true)")
        check('students cannot read the error log', denied)
        forged = page.evaluate("db.collection('errorLog').add({ message: 'x', secret: 'y' }).then(() => false, () => true)")
        check('odd-shaped error notes are refused', forged)
        # signed out: nothing recorded
        login(None)
        visit('index.html', 900)
        n0 = len(dbget().get('errorLog') or {})
        page.evaluate("setTimeout(() => { throw new Error('login page boom'); }, 5)")
        page.wait_for_timeout(500)
        check('signed-out visitors cannot add error notes', len(dbget().get('errorLog') or {}) == n0)

        # ---- admin sees them ----
        login(ADMIN)
        visit('admin-dashboard.html', 1800)
        check('dashboard shows "app errors this week" banner', 'app errors recorded this week' in page.inner_text('#banners'), page.inner_text('#banners'))
        errs = visit('history.html?tab=errors', 1500)
        check('history page loads (v4.2)', not errs, errs)
        body = page.inner_text('#err-body')
        check('App Errors tab lists them with page and device', 'Test boom' in body and 'student-dashboard' in body and 'Student' in body, body[:300])
        check('error count shown on the tab', page.inner_text('#err-count') == '5', page.inner_text('#err-count'))
        page.screenshot(path=os.path.join(OUT, 'v42-errors.png'), full_page=True)
        page.click('.tab-btn[data-tab=changes]')
        check('Changes tab still works', page.is_visible('#hs-body') and not page.is_visible('#err-body'))
        page.click('.tab-btn[data-tab=errors]')
        page.click('#err-clear'); page.wait_for_timeout(900)
        check('Clear all error notes', not dbget().get('errorLog') and 'No app errors' in page.inner_text('#err-body'))
        # admin's own errors are logged as admin
        page.evaluate("setTimeout(() => { throw new Error('admin boom'); }, 5)")
        page.wait_for_timeout(600)
        check("admin's own errors are recorded too", any(e['role'] == 'admin' for e in (dbget().get('errorLog') or {}).values()))

        # phone layout of the new footer
        page.set_viewport_size({'width': 390, 'height': 800})
        visit('admin-dashboard.html', 1200)
        check('no sideways scroll on phones', not page.evaluate("document.documentElement.scrollWidth > innerWidth + 2"))
        # TEST COPY ribbon (a Firebase project whose id contains "test")
        page.set_viewport_size({'width': 1366, 'height': 900})
        check('no TEST ribbon on the real app', not page.query_selector('#test-copy-ribbon'))
        import re
        keys = open(os.path.join(R.ROOT, 'js', 'firebase-keys.js')).read()
        test_keys = re.sub(r'projectId: "[^"]*"', 'projectId: "lecturer-system-test"', keys)
        page.route('**/js/firebase-keys.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=test_keys))
        visit('admin-dashboard.html', 1200)
        check('TEST COPY ribbon shows on the test copy', page.is_visible('#test-copy-ribbon') and page.title().startswith('[TEST]'))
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
