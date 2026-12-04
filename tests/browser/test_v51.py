#!/usr/bin/env python3
"""v5.0 Phase 5: CLOs, assessment→CLO mapping, attainment report (numbers checked by hand),
one-click course file, anonymous course feedback (incl. the rules), feature switch."""
import re
from harness import run, check, ADMIN, S1, S2

S3 = {'uid': 'uid_s3', 'email': 'bsf23003.abc3@students.sanaullah-classroom.local'}
S4 = {'uid': 'uid_s4', 'email': 'bsf23004.abc4@students.sanaullah-classroom.local'}
JUNK = re.compile(r'\bundefined\b|\bNaN\b|\[object Object\]|Infinity')


def body(c, db, users):
    p = c.page
    c.login(ADMIN)

    # ---------- 1. CLOs ----------
    errs = c.visit('outcomes.html?course=FIN301', 1800)
    check('outcomes page opens cleanly', not errs, errs[:2])
    check('Quality (OBE) menu shows the new pages', all(p.is_visible(f'aside .nav-link[data-key="{k}"]') for k in ('obe', 'coursefile', 'feedback')))
    for i, (txt, plo) in enumerate([('Explain the time value of money', 'PLO1'), ('Value bonds and shares', 'PLO1'), ('Present a capital budgeting case', 'PLO2')]):
        p.click('#clo-add'); p.wait_for_timeout(100)
        p.fill(f'#clo-body tr[data-i="{i}"] .clo-text', txt)
        p.fill(f'#clo-body tr[data-i="{i}"] .clo-plo', plo.lower())
    p.select_option('#clo-body tr[data-i="0"] .clo-level', 'C2')
    p.fill('#clo-body tr[data-i="1"] .clo-code', 'CLO1')
    p.click('#clo-save'); p.wait_for_timeout(500)
    check('two CLOs with the same number are refused', 'same number' in c.text('#clo-msg'))
    p.fill('#clo-body tr[data-i="1"] .clo-code', 'clo2')
    p.fill('#ob-threshold', '60'); p.fill('#ob-target', '60')
    p.click('#clo-save'); p.wait_for_timeout(900)
    crs = c.db()['courses']['FIN301']
    clos = crs.get('clos', [])
    check('CLOs saved on the course', [x['code'] for x in clos] == ['CLO1', 'CLO2', 'CLO3'] and clos[0]['level'] == 'C2' and clos[1]['plo'] == 'PLO1', clos)
    check('attainment levels saved', crs.get('obe') == {'threshold': 60, 'target': 60}, crs.get('obe'))
    check('saving CLOs is recorded in Change History', any(e.get('action') == 'CLOs saved' for e in c.db()['auditLog'].values()))
    ids = {x['code']: x['id'] for x in clos}

    # ---------- 2. mapping ----------
    p.click('.tab-btn[data-tab="map"]'); p.wait_for_timeout(300)
    rows = p.eval_on_selector_all('#map-wrap tr[data-id]', 'rs => rs.map(r => r.dataset.id)')
    check('every marked assessment of the course is listed (not the task without marks)', set(rows) == {'q1', 'q2', 'a1', 'a2', 'e1', 'p1'}, rows)
    for iid, codes in {'q1': ['CLO1'], 'a1': ['CLO1', 'CLO2'], 'e1': ['CLO2']}.items():
        for code in codes:
            p.check(f'#map-wrap tr[data-id="{iid}"] input[data-clo="{ids[code]}"]')
    p.click('#map-save'); p.wait_for_timeout(900)
    gi = c.db()['gradeItems']
    check('mapping saved on the assessments', gi['q1'].get('clos') == [ids['CLO1']] and sorted(gi['a1'].get('clos')) == sorted([ids['CLO1'], ids['CLO2']]) and gi['e1'].get('clos') == [ids['CLO2']] and 'clos' not in gi['q2'], {k: v.get('clos') for k, v in gi.items()})
    p.click('#map-save'); p.wait_for_timeout(400)
    check('saving again without changes writes nothing', 'Nothing changed' in c.text('#map-msg'))

    # ---------- 3. report: hand-checked numbers ----------
    # Seed marks: student i gets (0.95 - 0.12(i-1)) of every item → 95, 83, 71, 59, 47 %; BSF-23-004 has no a1 mark.
    # CLO1 = q1 + a1 → same %; ≥60: 3 of 5 = 60% → achieved. CLO2 = a1 + e1 → same. CLO3: nothing mapped.
    p.click('.tab-btn[data-tab="report"]'); p.wait_for_timeout(500)
    rep = c.text('#ob-report')
    check('report: no junk values', not JUNK.findall(rep), JUNK.findall(rep)[:3])
    check('report: CLO1 3 of 5 students (60%) → Achieved', re.search(r'CLO1.*?3 of 5 \(60%\)\s*Achieved', rep, re.S) is not None, rep[:600])
    check('report: class average 71% (95+83+71+59+47)/5', '71%' in rep)
    check('report: CLO3 says no assessment mapped', re.search(r'CLO3.*?No assessment mapped', rep, re.S) is not None)
    check('report: PLO1 roll-up 60%, PLO2 no marks yet', re.search(r'PLO1\s+CLO1, CLO2\s+60%\s+Achieved', rep) is not None and re.search(r'PLO2\s+CLO3\s+—\s+No marks yet', rep) is not None, rep[-900:])
    row4 = p.inner_text('#ob-report tr:has-text("BSF-23-004")')
    check('student matrix: BSF-23-004 = 59% (not attained, red)', '59%' in row4 and p.query_selector('#ob-report tr:has-text("BSF-23-004") .cell-danger') is not None, row4)
    check('student matrix: BSF-23-001 = 95% attained', '95%' in p.inner_text('#ob-report tr:has-text("BSF-23-001")'))
    check('inactive students are left out', 'BSF-23-006' not in rep)
    check('chart drawn', p.query_selector('#ob-report svg') is not None)
    check('printout has the branded header', 'brand-head' in p.inner_html('#ob-print-head') and 'CLO Attainment Report' in p.inner_html('#ob-print-head'))
    p.click('#ob-excel'); p.wait_for_timeout(500)
    dl = c.last_download()
    names = [s['name'] for s in dl['sheets']] if dl else []
    check('Excel export: summary, students, mapping, PLO', dl and dl['filename'] == 'CLO-attainment-FIN301.xlsx' and names[:4] == ['CLO Summary', 'Students x CLOs', 'Mapping', 'PLO'], (dl or {}).get('filename'))
    summ = dl['sheets'][0]['aoa'] if dl else []
    check('Excel numbers match the screen', summ and summ[1][0] == 'CLO1' and summ[1][8] == 60 and summ[1][9] == 'Achieved', summ[:2])
    c.shot('v51-outcomes.png', full=False)

    # ---------- 4. course feedback (admin creates, students answer) ----------
    errs = c.visit('feedback.html', 1500)
    check('feedback page opens cleanly', not errs, errs[:2])
    p.click('#fb-new'); p.wait_for_timeout(300)
    check('new survey starts with the 12 standard questions', len(p.query_selector_all('#fb-questions .fb-q')) == 12)
    p.select_option('#fb-f-course', 'FIN301')
    p.fill('#fb-f-title', 'Mid-semester feedback')
    p.click('#fb-save'); p.wait_for_timeout(900)
    sv = list(c.db().get('feedbackSurveys', {}).items())
    check('survey saved as a draft', len(sv) == 1 and sv[0][1]['status'] == 'draft' and len(sv[0][1]['questions']) == 12, sv[:1])
    sid = sv[0][0]
    c.login(S1); c.visit('student-feedback.html', 1500)
    check('students do not see a draft survey', 'No feedback surveys are open' in c.text('#sf-list'))
    c.login(ADMIN); c.visit('feedback.html', 1500)
    p.click(f'#fb-body button[data-act="open"][data-id="{sid}"]'); p.wait_for_timeout(800)
    check('survey opened', c.db()['feedbackSurveys'][sid]['status'] == 'open')

    def answer(user, value, comment):
        c.login(user)
        c.visit('student-feedback.html', 1500)
        form = f'#sf-{sid}'
        for q in c.db()['feedbackSurveys'][sid]['questions']:
            if q['type'] == 'rating':
                p.check(f'{form} input[name="{q["id"]}"][value="{value}"]')
        if comment:
            p.fill(f'{form} textarea[name="q11"]', comment)
        p.click(f'{form} button[type=submit]'); p.wait_for_timeout(1000)

    c.login(S1); c.visit('student-dashboard.html', 1800)
    check('student dashboard invites them to answer', 'Course feedback' in c.text('#feedback-banner'))
    c.visit('student-feedback.html', 1500)
    p.click(f'#sf-{sid} button[type=submit]'); p.wait_for_timeout(300)
    check('unanswered rating questions are pointed out', 'Please answer questions 1, 2' in c.text(f'#sfm-{sid}'))
    answer(S1, 5, 'Great teaching')
    check('student sees "thank you" after answering', 'you have answered' in c.text('#sf-list'))
    d = c.db()
    resp = list(d.get('feedbackResponses', {}).values())
    check('the answer is saved with no name, roll number or login', len(resp) == 1 and set(resp[0].keys()) == {'surveyId', 'courseCode', 'answers'} and resp[0]['answers']['q1'] == 5, resp)
    check('"answered" marker saved for the student', f'{sid}__uid_s1' in d.get('feedbackMarkers', {}))
    again = p.evaluate("""sid => db.collection('feedbackResponses').add({ surveyId: sid, courseCode: 'FIN301', answers: { q1: 1 } }).then(() => 'saved', () => 'refused')""", sid)
    check('a second answer from the same student is refused', again == 'refused')
    c.visit('student-dashboard.html', 1800)
    check('dashboard invitation disappears once answered', 'Course feedback' not in c.text('#feedback-banner'))

    c.login(ADMIN); c.visit(f'feedback.html?survey={sid}', 1500)
    check('fewer than 3 answers: results stay hidden (anonymity)', 'at least 3 students' in c.text('#fb-result'))
    answer(S2, 4, '')
    answer(S3, 2, 'More examples please')
    c.login(ADMIN); c.visit('feedback.html', 1500)
    check('list shows 3 of 5 answered', '3 / 5' in c.text('#fb-body'), c.text('#fb-body'))
    c.visit(f'feedback.html?survey={sid}', 1500)
    res = c.text('#fb-result')
    check('overall average (5+4+2)/3 = 3.67', '3.67 / 5' in res, res[:300])
    check('response rate 60%', '60%' in res)
    check('comments shown, without names', 'Great teaching' in res and 'More examples please' in res and 'Ali' not in res and 'BSF-23' not in res)
    p.click('#fb-excel'); p.wait_for_timeout(400)
    dl = c.last_download()
    check('feedback Excel export', dl and dl['filename'] == 'Feedback-FIN301.xlsx' and dl['sheets'][0]['aoa'][1][3] == 3.67, dl and dl['sheets'][0]['aoa'][:2])
    check('questions cannot be edited once answered', not p.query_selector('#fb-body button[data-act="edit"]') if p.query_selector('#fb-body') and p.is_visible('#fb-body') else True)
    c.shot('v51-feedback.png', full=False)

    # ---------- 5. course file ----------
    errs = c.visit('course-file.html?course=FIN301', 1600)
    check('course file page opens cleanly', not errs, errs[:2])
    p.click('#cf-build'); p.wait_for_timeout(2500)
    out = c.text('#cf-output')
    secs = p.eval_on_selector_all('#cf-output section', 'ss => ss.map(s => s.id || s.className)')
    check('course file has every section', secs == ['cf-cover', 'cf-info', 'cf-clos', 'cf-plan', 'cf-assess', 'cf-attendance', 'cf-results', 'cf-attain', 'cf-feedback', 'cf-sign'], secs)
    check('course file: no junk values', not JUNK.findall(out), JUNK.findall(out)[:3])
    check('course file: CLOs, attainment and feedback included', 'Value bonds and shares' in out and 'Achieved' in out and '3.67' in out)
    check('course file: assessment record with averages', re.search(r'Quiz 1\s+Quiz\s+.*?10\s+5\s+7\.1', out, re.S) is not None, out[out.find('Assessment record'):][:400])
    check('course file: grade distribution chart', p.query_selector('#cf-results svg') is not None)
    check('course file is branded and signed', p.query_selector('#cf-output .brand-head') is not None and p.query_selector('#cf-output .brand-sign') is not None)
    c.shot('v51-course-file.png', full=False)
    # untick a part
    p.uncheck('#cf-parts input[data-part="attendance"]'); p.click('#cf-build'); p.wait_for_timeout(2000)
    check('unticked parts are left out (and remembered)', not p.query_selector('#cf-attendance') and p.evaluate("JSON.parse(localStorage.getItem('sc_cf_parts')).attendance") is False)

    # ---------- 6. close + switch off ----------
    c.visit('feedback.html', 1500)
    p.click(f'#fb-body button[data-act="close"][data-id="{sid}"]'); p.wait_for_timeout(800)
    c.login(S4); c.visit('student-feedback.html', 1500)
    check('closed survey disappears for students', 'No feedback surveys are open' in c.text('#sf-list'))
    closed = p.evaluate("""sid => { const b = db.batch(); b.set(db.collection('feedbackMarkers').doc(sid + '__uid_s4'), { surveyId: sid, rollNumber: 'BSF-23-004', courseCode: 'FIN301' });
        b.set(db.collection('feedbackResponses').doc(), { surveyId: sid, courseCode: 'FIN301', answers: {} }); return b.commit().then(() => 'saved', () => 'refused'); }""", sid)
    check('the rules refuse answers to a closed survey', closed == 'refused')
    d = c.db(); d['settings']['app'].setdefault('features', {})['feedback'] = False; c.setdb(d)
    p.evaluate("sessionStorage.clear()")
    c.visit('student-feedback.html', 1500)
    check('feedback switched off: students see that it is off', 'is switched off' in c.text('#feature-off-panel') and not p.is_visible('aside .nav-link[data-key="feedback"]'))
    c.login(ADMIN); p.evaluate("sessionStorage.clear()"); c.visit('course-file.html', 1500)
    check('feedback switched off: course file hides that part', not p.is_visible('#cf-parts input[data-part="feedback"]'))


run(body)
