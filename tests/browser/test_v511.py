#!/usr/bin/env python3
"""v5.1: grading categories with marks (any total), "not marked = 0", assessments counting in a chosen
category, marks set by hand, bonus in marks, per-course marks, result sheet + student view in marks,
and the review fixes (status case, roll numbers, case-insensitive sign-in)."""
import re
from harness import run, check, ADMIN, S1

JUNK = re.compile(r'\bundefined\b|\bNaN\b|\[object Object\]|Infinity')


def body(c, db, users):
    p = c.page
    c.login(ADMIN)

    # ---------- Settings: categories as marks ----------
    errs = c.visit('settings.html#grading', 1800)
    check('settings opens cleanly', not errs, errs[:2])
    keys = p.eval_on_selector_all('#cat-body .ct-label', 'xs => xs.map(x => x.value)')
    check('the six built-in categories are listed', keys == ['Attendance', 'Quizzes', 'Assignments', 'Presentations', 'Tasks', 'Internal Exams'], keys)

    def set_w(label, v):
        p.fill(f'#cat-body tr:has(.ct-label[value="{label}"]) .ct-w', str(v))
    for label, v in [('Attendance', 10), ('Quizzes', 0), ('Assignments', 10), ('Presentations', 5), ('Tasks', 0), ('Internal Exams', 0)]:
        set_w(label, v)
    p.click('#btn-add-cat'); p.keyboard.type('Mid-term'); p.wait_for_timeout(100)
    p.fill('#cat-body tr:last-child .ct-w', '25')
    p.click('#btn-add-cat'); p.keyboard.type('External exam'); p.wait_for_timeout(100)
    p.fill('#cat-body tr:last-child .ct-w', '50')
    p.uncheck('#cat-body tr:last-child .ct-on')
    check('total shows 50 (the external 50 is not counted)', c.text('#dw-sum') == '50', c.text('#dw-sum'))
    p.select_option('#s-missing', 'zero')
    p.fill('#cat-body tr:last-child .ct-label', 'Mid-term')
    p.click('#btn-save-settings'); p.wait_for_timeout(500)
    check('two categories with the same name are refused', 'same' in c.text('#settings-msg').lower() or 'different name' in c.text('#settings-msg'), c.text('#settings-msg'))
    p.fill('#cat-body tr:last-child .ct-label', 'External exam')
    p.click('#btn-save-settings'); p.wait_for_timeout(1200)
    g = c.db()['settings']['app']['grading']
    cats = {x['label']: x for x in g.get('categories', [])}
    mid, ext = cats.get('Mid-term', {}).get('key'), cats.get('External exam', {}).get('key')
    check('weights no longer have to add up to 100 — saved as marks', mid and g['defaultWeights'][mid] == 25 and g['defaultWeights']['assignment'] == 10 and sum(v for k, v in g['defaultWeights'].items() if k != ext) == 50, g.get('defaultWeights'))
    check('external exam kept but switched off', ext and cats['External exam']['counted'] is False and g['defaultWeights'][ext] == 50)
    check('"nothing marked yet = 0" saved', g['missingComponent'] == 'zero')

    # ---------- the midterm counts in "Mid-term" ----------
    c.visit('marks.html', 1600)
    p.click('.tab-btn[data-tab="exams"]'); p.wait_for_timeout(300)
    p.evaluate("giEdit('e1')"); p.wait_for_timeout(300)
    opts = p.eval_on_selector_all('#gi-category option', 'os => os.map(o => o.textContent)')
    check('"Counts in" lists your categories', any('Mid-term' in o for o in opts) and any('External exam — not counted' in o for o in opts), opts)
    p.select_option('#gi-category', mid)
    p.click('#gi-save'); p.wait_for_timeout(1000)
    check('the midterm now counts in Mid-term', c.db()['gradeItems']['e1'].get('category') == mid)

    # ---------- gradebook in marks ----------
    p.click('.tab-btn[data-tab="gradebook"]')
    p.select_option('#gb-course', 'FIN301'); p.wait_for_timeout(300)
    p.click('#btn-default-weights'); p.wait_for_timeout(800)
    check('course goes back to the default marks', 'gradeWeights' not in c.db()['courses']['FIN301'])
    inputs = p.eval_on_selector_all('#course-weights [data-w]', 'xs => xs.map(x => x.dataset.w + "=" + x.value)')
    check('course marks show only counted categories', len(inputs) == 7 and f'{mid}=25' in inputs and not any(i.startswith(ext) for i in inputs), inputs)
    check('course total 50', c.text('#w-sum') == '50')
    p.click('#btn-run-gb'); p.wait_for_timeout(2000)
    head = p.inner_text('#gb-head').lower()
    check('columns: Attendance /10, Assignments /10, Presentations /5, Mid-term /25, Total /50', all(x in head for x in ['attendance\n/ 10', 'assignments\n/ 10', 'presentations\n/ 5', 'mid-term\n/ 25', 'total\n/ 50']) and 'quizzes' not in head and 'external' not in head, head)
    check('gradebook: no junk values', not JUNK.findall(c.text('#gb-body')), JUNK.findall(c.text('#gb-body'))[:3])

    def set_by_hand(roll, vals):
        p.click(f'.ov-btn[data-roll="{roll}"]'); p.wait_for_timeout(300)
        for k, v in vals.items():
            p.fill(f'#ov-body .ov-in[data-k="{k}"]', str(v))
        p.click('#ov-save'); p.wait_for_timeout(900)
    set_by_hand('BSF-23-001', {'attendance': 10})
    set_by_hand('BSF-23-004', {'attendance': 10})
    adj = c.db()['gradebookAdjustments']
    check('marks set by hand are saved', adj['FIN301__BSF-23-001']['overrides'] == {'attendance': 10})
    row = lambda roll: p.inner_text(f'#gb-body tr:has(a:text-is("{roll}"))')
    r1 = row('BSF-23-001')
    # BSF-23-001 has 95% everywhere: Att 10 (by hand) + Assign 9.5 + Pres 4.75 + Mid 23.75 = 48 / 50 = 96%
    check('BSF-23-001: 10 ✎ · 9.5 · 4.8 · 23.8 · total 48 · 96% · A', re.search(r'10\s*✎\s+9\.5\s+4\.8\s+23\.8\s+.*48\s+96%\s+A', r1, re.S) is not None, r1)
    r4 = row('BSF-23-004')
    # BSF-23-004: no Assignment 1 mark → Assignments 0 (not marked = 0); Pres 59% → 2.95; Mid 59% → 14.75; Att 10 → 27.7 / 50 = 55.4% → C
    check('BSF-23-004: unmarked assignment shows 0; total 27.7 / 50 = 55.4% → C', re.search(r'10\s*✎\s+0\s+3\s+14\.8\s+.*27\.7\s+55\.4%\s+C', r4, re.S) is not None, r4)
    p.fill('.adj-input[data-roll="BSF-23-004"][data-field="bonus"]', '2'); p.press('.adj-input[data-roll="BSF-23-004"][data-field="bonus"]', 'Tab'); p.wait_for_timeout(900)
    check('bonus is in marks: +2 → 29.7 / 50 = 59.4%', re.search(r'29\.7\s+59\.4%', row('BSF-23-004')) is not None, row('BSF-23-004'))
    check('bonus keeps the marks set by hand', c.db()['gradebookAdjustments']['FIN301__BSF-23-004'].get('overrides') == {'attendance': 10})
    p.check('#gb-pct'); p.wait_for_timeout(300)
    check('switch to percentages', '95%' in row('BSF-23-001'))
    p.uncheck('#gb-pct'); p.wait_for_timeout(300)
    kpis = c.text('#gb-kpis')
    check('summary names the total and what is not counted', '= 50 marks' in kpis and 'not counted: External exam 50' in kpis, kpis)
    c.shot('v511-gradebook.png', full=False)
    p.click('#btn-export-gb'); p.wait_for_timeout(500)
    dl = c.last_download()
    hdr = dl['sheets'][0]['aoa'][0] if dl else []
    check('Excel export in marks', 'Mid-term (/25)' in hdr and 'Total (/50)' in hdr, hdr)

    # clear the hand-set marks
    p.click('.ov-btn[data-roll="BSF-23-001"]'); p.wait_for_timeout(300)
    p.click('#ov-clear'); p.click('#ov-save'); p.wait_for_timeout(900)
    check('"Clear all" goes back to the calculated marks', c.db()['gradebookAdjustments']['FIN301__BSF-23-001'].get('overrides') == {} and '✎' not in row('BSF-23-001').split('\t')[2])

    # per-course marks
    p.fill(f'#w-{mid}', '20'); p.wait_for_timeout(300)
    check('typing course marks updates the total (45)', c.text('#w-sum') == '45')
    p.click('#btn-save-weights'); p.wait_for_timeout(900)
    check('course-specific marks saved', c.db()['courses']['FIN301'].get('gradeWeights', {}).get(mid) == 20)
    p.click('#btn-default-weights'); p.wait_for_timeout(900)

    # ---------- reports + student view ----------
    c.visit('reports.html?course=FIN301', 1600)
    p.click('.report-type[data-id="gradebook"]'); p.wait_for_timeout(300)
    p.select_option('#r-course', 'FIN301')
    p.click('#btn-generate'); p.wait_for_timeout(2000)
    out = p.inner_text('#report-output') if p.query_selector('#report-output') else ''
    out = out.lower()
    check('result sheet in marks (BSF-23-001: 48 / 50 = 96% A)', 'mid-term (25)' in out and 'total (50)' in out and 'external' not in out and re.search(r'bsf-23-001\tali khan\t[\d.]+\t10\t9\.5\t4\.8\t23\.8\t\t\t48\t96\ta', out) is not None, out[:400])
    d = c.db(); d['settings']['app']['grading']['showStandingToStudents'] = True; c.setdb(d)
    c.login(S1); p.evaluate('sessionStorage.clear()')
    c.visit('student-marks.html', 1800)
    st = c.text('#standing')
    check('students see "marks so far … / 50" and each category', '/ 50' in st and 'Mid-term' in st and 'Assignments 9.5/10' in st, st[:300])
    c.login(ADMIN)

    # ---------- review fixes ----------
    c.visit('students.html', 1500)
    active = p.evaluate("[isActiveStudent({status: 'Active'}), isActiveStudent({status: ' active '}), isActiveStudent({status: 'inactive'})]")
    check('"Active" with a capital A counts as active', active == [True, True, False], active)
    p.click('#btn-add'); p.wait_for_timeout(300)
    p.fill('#f-roll', 'BSF/23/099'); p.fill('#f-name', 'Slash Test'); p.fill('#f-program', 'BS Finance')
    p.fill('#f-semester', '5')
    p.click('#btn-generate-password')
    pw = p.input_value('#f-password')
    check('generated temporary password: 10 random characters', len(pw) == 10 and pw.isalnum(), pw)
    p.click('#btn-save'); p.wait_for_timeout(600)
    check('roll number with "/" is refused with a clear message', 'BSF-23-001 instead of BSF/23/001' in c.text('#form-msg') and 'BSF/23/099' not in str(c.db()['students'].keys()), c.text('#form-msg'))
    p.keyboard.press('Escape')
    # case-insensitive sign-in
    c.login(None)
    c.visit('index.html', 1200)
    p.click('#tab-student')
    p.fill('#student-roll', 'bsf-23-002'); p.fill('#student-password', 'pw2pw2')
    p.click('#student-submit'); p.wait_for_timeout(2500)
    check('students can type their roll number in small letters', 'student-dashboard.html' in p.url, p.url + ' ' + c.text('#msg'))


run(body)
