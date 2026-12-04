"""Shared helpers for the v4.4+ browser test files (keeps each test file short)."""
import os, sys, traceback, re
sys.argv = sys.argv[:1]
import run as R
import test_v4 as T
from playwright.sync_api import sync_playwright

check, BASE, OUT, ROOT = R.check, R.BASE, R.OUT, R.ROOT
ADMIN = {'uid': 'uid_admin', 'email': 'admin@x.com'}
S1 = {'uid': 'uid_s1', 'email': 'bsf23001.abc1@students.sanaullah-classroom.local'}
S2 = {'uid': 'uid_s2', 'email': 'bsf23002.abc2@students.sanaullah-classroom.local'}
APP_VERSION = re.search(r"APP_VERSION = '([^']+)'", open(os.path.join(ROOT, 'js', 'core.js')).read()).group(1)


class Ctx:
    def __init__(self, page, ctx):
        self.page, self.ctx = page, ctx
        self.errors = []
        self.answer = {'confirm': True, 'prompt': None}
        page.on('pageerror', lambda e: self.errors.append(str(e)))
        page.on('dialog', self._dialog)

    def _dialog(self, d):
        if d.type == 'prompt':
            return d.accept(self.answer['prompt'] or '') if self.answer['prompt'] is not None else d.dismiss()
        return d.accept() if self.answer['confirm'] else d.dismiss()

    def seed(self, db, users):
        self.page.goto(BASE + '/manifest.json')
        self.page.evaluate("""([db, users]) => { localStorage.clear(); localStorage.setItem('__fakedb', JSON.stringify(db));
            localStorage.setItem('__fakeusers', JSON.stringify(users)); }""", [db, users])

    def login(self, u):
        self.page.evaluate("u => u ? localStorage.setItem('__fakeauth', JSON.stringify(u)) : localStorage.removeItem('__fakeauth')", u)

    def visit(self, path, settle=1400):
        self.errors.clear()
        self.page.goto(BASE + '/' + path)
        self.page.wait_for_timeout(settle)
        return list(self.errors)

    def db(self):
        return self.page.evaluate("JSON.parse(localStorage.getItem('__fakedb'))")

    def setdb(self, d):
        self.page.evaluate("d => localStorage.setItem('__fakedb', JSON.stringify(d))", d)

    def users(self):
        return self.page.evaluate("JSON.parse(localStorage.getItem('__fakeusers'))")

    def text(self, sel):
        el = self.page.query_selector(sel)
        return el.inner_text() if el else ''

    def shot(self, name, full=True):
        self.page.screenshot(path=os.path.join(OUT, name), full_page=full)

    def no_overflow(self):
        return not self.page.evaluate("document.documentElement.scrollWidth > innerWidth + 2")

    def last_download(self):
        return self.page.evaluate("window.__downloads && window.__downloads[window.__downloads.length - 1]")


def run(body, seed_fn=None):
    """body(c: Ctx, db, users). Prints the summary and exits with 1 on failures."""
    db, users = (seed_fn or T.seed_v4)()
    code = 0
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, args=['--no-sandbox'])
            ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, timezone_id='Asia/Karachi', service_workers='block', accept_downloads=True)
            page = ctx.new_page()
            R.route(page)
            c = Ctx(page, ctx)
            c.seed(db, users)
            body(c, db, users)
            browser.close()
    except Exception:
        traceback.print_exc()
        code = 2
    R.httpd.shutdown()
    fails = [r for r in R.results if not r[1]]
    print(f'\n{len(R.results) - len(fails)} passed, {len(fails)} failed')
    sys.exit(code or (1 if fails else 0))
