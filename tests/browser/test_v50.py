#!/usr/bin/env python3
"""v5.0 (Phase 4): every page clean on computer + phone, accessibility basics, menu groups,
quick find, feature switches (incl. server rules), checklist, branded printouts, phone bar."""
import os, re, glob
from harness import run, check, ADMIN, S1, ROOT, OUT

PAGE_ROLE = {}
for f in sorted(glob.glob(os.path.join(ROOT, '*.html'))):
    m = re.search(r'data-role="(\w+)"', open(f).read())
    if m: PAGE_ROLE[os.path.basename(f)] = m.group(1)
PARAMS = {'student-profile.html': '?roll=BSF-23-001'}

A11Y = """() => {
  const vis = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
  const named = el => {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title) return true;
    if (el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]')) return true;
    if (el.closest('label')) return true;
    const f = el.closest('.field'); if (f && f.querySelector('label')) return true;
    return false;
  };
  const bad = [];
  document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea').forEach(el => {
    if (vis(el) && !named(el) && !el.placeholder) bad.push((el.id || el.className || el.tagName) + '');
  });
  document.querySelectorAll('button, a.btn').forEach(el => { if (vis(el) && !(el.textContent.trim() || el.getAttribute('aria-label') || el.title)) bad.push('button:' + (el.id || el.className)); });
  document.querySelectorAll('img').forEach(el => { if (vis(el) && !el.hasAttribute('alt')) bad.push('img:' + el.src.slice(-30)); });
  return bad;
}"""
JUNK = re.compile(r'\bundefined\b|\bNaN\b|\[object Object\]|\bnull%|Infinity')


def body(c, db, users):
    p = c.page
    # ---------- every page, computer + phone ----------
    for width in (1366, 390):
        p.set_viewport_size({'width': width, 'height': 900 if width > 500 else 800})
        for page_name, role in PAGE_ROLE.items():
            c.login(ADMIN if role == 'admin' else S1)
            errs = c.visit(page_name + PARAMS.get(page_name, ''), 1700)
            txt = p.inner_text('body')
            junk = JUNK.findall(txt)
            label = f'{page_name} @{width}px'
            check(f'{label}: no errors', not errs, errs[:2])
            check(f'{label}: no "undefined"/"NaN" shown', not junk, junk[:5])
            if width == 390:
                check(f'{label}: no sideways scrolling', c.no_overflow())
            else:
                bad = p.evaluate(A11Y)
                check(f'{label}: every field and button has a name', not bad, bad[:6])
    p.set_viewport_size({'width': 1366, 'height': 900})

    # ---------- menu groups + quick find ----------
    c.login(ADMIN)
    c.visit('admin-dashboard.html', 1500)
    groups = p.eval_on_selector_all('aside .nav-group', 'gs => gs.filter(g => !g.classList.contains("hidden")).map(g => g.dataset.group)')
    check('menu is grouped', len(groups) >= 6 and 'Teaching' in groups, groups)
    p.click('aside .nav-group[data-group="Assessment"] .nav-group-label')
    c.visit('students.html', 1200)
    check('a closed menu group stays closed on other pages', 'collapsed' in p.get_attribute('aside .nav-group[data-group="Assessment"]', 'class'))
    p.click('aside .nav-group[data-group="Assessment"] .nav-group-label')
    check('…and opens again', 'collapsed' not in p.get_attribute('aside .nav-group[data-group="Assessment"]', 'class'))
    p.keyboard.press('/')
    p.wait_for_timeout(300)
    check('"/" opens quick find', p.is_visible('#qf-input'))
    p.fill('#qf-input', 'ali khan'); p.wait_for_timeout(900)
    check('quick find finds a student by name', 'BSF-23-001' in c.text('#qf-list'), c.text('#qf-list')[:200])
    p.keyboard.press('Enter'); p.wait_for_timeout(1500)
    check('Enter opens the student profile', 'student-profile.html?roll=BSF-23-001' in p.url, p.url)
    p.keyboard.press('Control+k'); p.wait_for_timeout(300)
    p.fill('#qf-input', 'gradebook'); p.wait_for_timeout(200)
    check('quick find finds pages', 'Exams & Gradebook' in c.text('#qf-list'))
    p.keyboard.press('Escape'); p.wait_for_timeout(200)
    check('Esc closes quick find', not p.query_selector('#quick-find'))
    c.visit('students.html', 1500)
    p.click('#btn-add'); p.wait_for_timeout(300)
    p.keyboard.press('Escape'); p.wait_for_timeout(300)
    check('Esc closes pop-up windows', not p.is_visible('#student-modal') if p.query_selector('#student-modal') else True)

    # ---------- checklist ----------
    c.visit('admin-dashboard.html', 2200)
    cl = c.text('#checklist')
    check('semester checklist shows progress', 'Semester checklist' in cl and re.search(r'\d+ of \d+ done', cl), cl[:200])
    check('checklist knows members-only is off', 'Members-only security switched on' in cl)
    c.shot('v50-dashboard.png', full=False)

    # ---------- branding ----------
    c.visit('settings.html#general', 1600)
    p.fill('#s-designation', 'Assistant Professor')
    p.set_input_files('#s-logo-file', os.path.join(ROOT, 'tests', 'fixtures', 'logo.png')); p.wait_for_timeout(800)
    check('logo preview appears', p.query_selector('#s-logo-preview img') is not None)
    p.click('#btn-save-settings'); p.wait_for_timeout(1200)
    st = c.db()['settings']['app']['institution']
    check('logo saved small (resized)', st.get('logo', '').startswith('data:image/') and len(st['logo']) < 250000 and st.get('designation') == 'Assistant Professor', len(st.get('logo', '')))
    p.evaluate('window.print = () => { window.__printed = (window.__printed || 0) + 1; }')
    c.visit('reports.html', 1500)
    p.evaluate('window.print = () => { window.__printed = (window.__printed || 0) + 1; }')
    p.click('.report-type[data-type="transcript"]') if p.query_selector('.report-type[data-type="transcript"]') else None
    p.wait_for_timeout(300)
    gen = p.query_selector('#btn-generate')
    if gen:
        if p.query_selector('#f-student'):
            try: p.select_option('#f-student', 'BSF-23-001')
            except Exception: pass
        gen.click(); p.wait_for_timeout(1800)
    html = p.inner_html('#report-output') if p.query_selector('#report-output') else ''
    check('printouts carry your logo, institution and signature', 'brand-head' in html and 'data:image/' in html and 'Assistant Professor' in html, html[:300])
    c.visit('marks.html', 1500)
    p.evaluate('window.print = () => { window.__printed = (window.__printed || 0) + 1; }')

    # ---------- feature switches ----------
    c.visit('settings.html#features', 1600)
    n_sw = len(p.query_selector_all('#feature-switches input'))
    check('Features & Control lists every switch', n_sw >= 18, n_sw)
    for k in ['checkin', 'leave', 'onlineQuizzes', 'announcements']:
        p.uncheck(f'#ft-{k}', force=True)
    p.click('#btn-save-settings'); p.wait_for_timeout(1200)
    f = c.db()['settings']['app']['features']
    check('switches saved', f['checkin'] is False and f['leave'] is False and f['onlineQuizzes'] is False and f['coursePlans'] is True, f)
    check('switch changes recorded in Change History', any('Live check-in (QR / code): OFF' in ' '.join(e.get('changes') or []) for e in c.db()['auditLog'].values()))
    c.visit('attendance.html', 1500)
    check('admin: switched-off buttons/tabs disappear', not p.is_visible('#btn-checkin') and not p.is_visible('.tab-btn[data-tab="leave"]'))
    check('admin: switched-off pages leave the menu', not p.is_visible('aside .nav-link[data-key="onlinequiz"]') and not p.is_visible('aside .nav-link[data-key="announcements"]'))
    c.visit('quiz-builder.html', 1500)
    check('admin: a switched-off page says so, with the way back', 'is switched off' in c.text('#feature-off-panel') and p.query_selector('#feature-off-panel a[href="settings.html#features"]') is not None)
    c.login(S1)
    p.evaluate("sessionStorage.clear()")
    c.visit('student-dashboard.html', 1800)
    check('student: check-in box and quiz banner gone', not p.is_visible('#checkin-panel'))
    check('student: switched-off pages leave the menu', not p.is_visible('aside .nav-link[data-key="quizzes"]') and not p.is_visible('aside .nav-link[data-key="announcements"]'))
    c.visit('student-attendance.html', 1500)
    check('student: leave request form gone', not p.is_visible('#lv-send'))
    denied = p.evaluate("""() => db.collection('leaveRequests').add({ rollNumber: 'BSF-23-001', studentName: 'Ali', authUid: 'uid_s1', courseCode: '', from: '2026-11-20', to: '2026-11-20', reason: 'Sick', status: 'pending', createdAt: firebase.firestore.FieldValue.serverTimestamp() }).then(() => false, () => true)""")
    check('student: the rules refuse a leave request while switched off', denied)
    c.visit('student-quizzes.html', 1500)
    check('student: switched-off page says so', 'is switched off' in c.text('#feature-off-panel'))
    # close the student portal
    c.login(ADMIN); c.visit('settings.html#features', 1600)
    p.uncheck('#ft-studentPortal', force=True)
    p.click('#btn-save-settings'); p.wait_for_timeout(1200)
    c.login(S1); p.evaluate("sessionStorage.clear()")
    c.visit('student-marks.html', 1500)
    check('student portal can be closed by the lecturer', 'closed by your lecturer' in c.text('#feature-off-panel'))
    c.shot('v50-portal-closed.png', full=False)
    c.login(ADMIN); c.visit('settings.html#features', 1600)
    p.click('#features-all-on'); p.click('#btn-save-settings'); p.wait_for_timeout(1200)
    c.login(S1); p.evaluate("sessionStorage.clear()")
    c.visit('student-dashboard.html', 1800)
    check('everything back on', p.is_visible('#checkin-panel') and not p.query_selector('#feature-off-panel'))

    # ---------- phone bar ----------
    p.set_viewport_size({'width': 390, 'height': 800})
    c.visit('student-attendance.html', 1500)
    links = p.eval_on_selector_all('.phone-bar a', 'as => as.map(a => a.textContent.trim())')
    check('students get a 5-button bar on phones', links == ['Home', 'Attendance', 'Marks', 'Quizzes', 'Content'], links)
    check('current page highlighted in the bar', 'Attendance' in c.text('.phone-bar a.active'))
    c.shot('v50-phone-bar.png', full=False)
    p.set_viewport_size({'width': 1366, 'height': 900})
    check('no bar on computers', not p.is_visible('.phone-bar'))


run(body)
