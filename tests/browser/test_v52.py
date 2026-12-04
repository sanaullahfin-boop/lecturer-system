#!/usr/bin/env python3
"""v5.0 Phase 6: timetable + next class, classroom tools, question bank (→ online quiz / paper),
rubric marking, merit list + certificates."""
import re
from harness import run, check, ADMIN, S1

JUNK = re.compile(r'\bundefined\b|\bNaN\b|\[object Object\]|Infinity')


def body(c, db, users):
    p = c.page
    c.login(ADMIN)

    # ---------- timetable ----------
    errs = c.visit('timetable.html', 1500)
    check('timetable opens cleanly', not errs, errs[:2])
    check('new menu entries present', all(p.is_visible(f'aside .nav-link[data-key="{k}"]') for k in ('timetable', 'tools', 'bank', 'merit')))
    p.click('#tt-add'); p.wait_for_timeout(200)
    p.select_option('#tt-course', 'FIN301')
    for d in range(7): p.check(f'#tt-days input[value="{d}"]')
    p.fill('#tt-start', '10:00'); p.fill('#tt-end', '09:00')
    p.click('#tt-save'); p.wait_for_timeout(300)
    check('end before start is refused', 'end time must be after' in c.text('#tt-msg'))
    p.fill('#tt-start', '00:00'); p.fill('#tt-end', '23:59'); p.fill('#tt-room', 'Room 12')
    p.click('#tt-save'); p.wait_for_timeout(1000)
    tt = c.db()['settings']['app'].get('timetable', [])
    check('one save adds the class on every ticked day', len(tt) == 7 and all(s['courseCode'] == 'FIN301' and s['room'] == 'Room 12' for s in tt), len(tt))
    check('the week shows all 7 days (Sunday too)', len(p.query_selector_all('#tt-grid .tt-col')) == 7)
    p.click('#tt-add'); p.wait_for_timeout(200)
    p.select_option('#tt-course', 'FIN405'); p.check('#tt-days input[value="1"]')
    p.fill('#tt-start', '09:00'); p.fill('#tt-end', '10:00')
    p.click('#tt-save'); p.wait_for_timeout(1000)
    check('a clash is warned about (and can still be saved)', len(c.db()['settings']['app']['timetable']) == 8)
    p.click('.tt-slot:has-text("FIN405")'); p.wait_for_timeout(200)
    p.click('#tt-delete'); p.wait_for_timeout(1000)
    check('a class can be removed', len(c.db()['settings']['app']['timetable']) == 7)
    check('timetable changes recorded', any(e.get('action') == 'Timetable class added' for e in c.db()['auditLog'].values()))
    c.shot('v52-timetable.png', full=False)
    c.visit('admin-dashboard.html', 2000)
    check('dashboard shows the class happening now', 'Class now' in c.text('#next-class') and 'FIN301' in c.text('#next-class') and 'Room 12' in c.text('#next-class'), c.text('#next-class'))
    c.login(S1); p.evaluate('sessionStorage.clear()'); c.visit('student-dashboard.html', 2000)
    check('students see their next class too', 'FIN301' in c.text('#next-class'))
    c.login(ADMIN)

    # ---------- classroom tools ----------
    errs = c.visit('classroom-tools.html', 1800)
    check('classroom tools open cleanly', not errs, errs[:2])
    p.select_option('#ct-course', 'FIN301'); p.wait_for_timeout(600)
    check('roster = 5 active students', c.text('#ct-roster-info').startswith('5 students'), c.text('#ct-roster-info'))
    names = []
    for _ in range(5):
        p.click('#pk-go'); p.wait_for_timeout(1100)
        names.append(c.text('#pk-roll'))
    check('picker: 5 picks = 5 different students', len(set(names)) == 5 and all(n.startswith('BSF-23-00') for n in names), names)
    check('picker counts turns', '5 of 5 have had a turn' in c.text('#pk-count'))
    p.click('#pk-go'); p.wait_for_timeout(1100)
    check('after everyone, a new round starts', '1 of 5' in c.text('#pk-count'))
    p.click('.tab-btn[data-tab="groups"]')
    p.fill('#gr-n', '2'); p.click('#gr-go'); p.wait_for_timeout(500)
    sizes = p.eval_on_selector_all('.ct-group', 'gs => gs.map(g => g.querySelectorAll("li").length)')
    check('groups of 2 from 5 → 2, 2, 1 (sizes never differ by more than 1)', sorted(sizes) == [1, 2, 2], sizes)
    p.select_option('#gr-mode', 'count'); p.select_option('#gr-method', 'mixed'); p.click('#gr-go'); p.wait_for_timeout(1500)
    gs = p.eval_on_selector_all('.ct-group', 'gs => gs.map(g => g.innerText)')
    check('mixed ability: the two top students are in different groups', len(gs) == 2 and sum('BSF-23-001' in g for g in gs) == 1 and sum('BSF-23-002' in g for g in gs) == 1 and ('BSF-23-001' in gs[0]) != ('BSF-23-002' in gs[0]), gs)
    p.click('#gr-excel'); p.wait_for_timeout(300)
    dl = c.last_download()
    check('groups to Excel', dl and dl['filename'] == 'Groups-FIN301.xlsx' and len(dl['sheets'][0]['aoa']) == 6)
    p.click('.tab-btn[data-tab="timer"]')
    p.evaluate('__timer.set(0.05); __timer.start()'); p.wait_for_timeout(3600)
    check('timer counts down to 00:00 and flashes', c.text('#tm-display') == '00:00' and 'done' in p.get_attribute('#tm-display', 'class'), c.text('#tm-display'))

    # ---------- question bank ----------
    errs = c.visit('question-bank.html', 1500)
    check('question bank opens cleanly', not errs, errs[:2])
    p.click('#qb-new'); p.wait_for_timeout(200)
    p.select_option('#qf-course', 'FIN301'); p.fill('#qf-topic', 'Ratios'); p.select_option('#qf-diff', 'easy')
    p.fill('#qf-text', 'Which ratio measures liquidity?')
    for i, o in enumerate(['Debt ratio', 'Current ratio', 'ROE', 'P/E']):
        p.fill(f'#qf-options .qb-opt:nth-of-type({i + 1}) input[type=text]', o)
    p.fill('#qf-marks', '2')
    p.click('#qf-save'); p.wait_for_timeout(300)
    check('MCQ without a correct answer is refused', 'tick the correct option' in c.text('#qf-msg'))
    p.check('#qf-options .qb-opt:nth-of-type(2) input[name=qf-correct]')
    p.click('#qf-save'); p.wait_for_timeout(800)
    bank = list(c.db().get('questionBank', {}).values())
    check('question saved with its answer', len(bank) == 1 and bank[0]['key'] == 1 and bank[0]['options'][1] == 'Current ratio' and bank[0]['marks'] == 2 and bank[0]['difficulty'] == 'easy', bank)
    p.keyboard.press('Escape'); p.wait_for_timeout(200)
    aoa = [['Type', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct', 'Marks', 'Topic', 'Difficulty'],
           ['TrueFalse', 'NPV uses discounting.', '', '', '', '', 'True', 1, 'Capital budgeting', 'easy'],
           ['Short', 'What does IRR stand for?', '', '', '', '', 'Internal Rate of Return|internal rate of return', 1, 'Capital budgeting', 'medium'],
           ['Multiple', 'Which are cash-flow based?', 'NPV', 'IRR', 'P/E', 'Payback', 'A,B,D', 3, 'Capital budgeting', 'hard'],
           ['Long', 'Compare NPV and IRR with an example.', '', '', '', '', '', 5, 'Capital budgeting', 'hard']]
    p.evaluate('aoa => { window.__xlsxInput = { SheetNames: ["Questions"], Sheets: { Questions: { __aoa: aoa } } }; }', aoa)
    p.set_input_files('#qb-import-file', {'name': 'q.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'x'}); p.wait_for_timeout(600)
    check('import asks which course first', 'choose the course' in c.text('#qb-msg'))
    p.select_option('#qb-course', 'FIN301'); p.wait_for_timeout(200)
    p.set_input_files('#qb-import-file', {'name': 'q.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'x'}); p.wait_for_timeout(1200)
    bank = c.db().get('questionBank', {})
    check('Excel import adds 4 questions (incl. a long one)', len(bank) == 5 and 'Imported 4' in c.text('#qb-msg'), c.text('#qb-msg'))
    mq = [q for q in bank.values() if q['type'] == 'multi'][0]
    check('imported answers are right', mq['key'] == [0, 1, 3] and mq['difficulty'] == 'hard' and mq['topic'] == 'Capital budgeting')
    p.select_option('#qb-diff', 'hard'); p.wait_for_timeout(200)
    check('filters work', len(p.query_selector_all('#qb-body .qb-sel')) == 2)
    p.select_option('#qb-diff', ''); p.wait_for_timeout(200)
    p.check('#qb-all'); p.wait_for_timeout(200)
    check('selection bar adds up the marks', '5 selected' in c.text('#qb-seltext') and '12 marks' in c.text('#qb-seltext'), c.text('#qb-seltext'))
    p.click('#qb-paper'); p.wait_for_timeout(200)
    p.fill('#mk-title', 'Quiz 3'); p.fill('#mk-time', '30 minutes'); p.click('#mk-go'); p.wait_for_timeout(500)
    paper = c.text('#qb-paper-out')
    check('printable paper: all questions, name/roll lines, answer key', 'Which ratio measures liquidity?' in paper and 'Roll No.' in paper and 'Answer key' in paper and 'B. Current ratio' in paper and 'Total marks: 12' in paper, paper[:300])
    c.shot('v52-paper.png', full=False)
    p.click('#qb-quiz'); p.wait_for_timeout(200)
    check('long questions are flagged for online quizzes', 'cannot be marked automatically' in c.text('#mk-msg'))
    p.fill('#mk-title', 'Bank Quiz'); p.click('#mk-go'); p.wait_for_timeout(2000)
    check('online quiz created and opened in the quiz builder', 'quiz-builder.html?item=' in p.url, p.url)
    d = c.db()
    qid = p.url.split('item=')[1]
    it, paper_doc, key = d['gradeItems'][qid], d['quizPapers'][qid], d['quizKeys'][qid]
    check('quiz: 4 auto-marked questions, 7 marks, draft', len(paper_doc['questions']) == 4 and it['totalMarks'] == 7 and it['online']['status'] == 'draft' and it['online']['questionCount'] == 4, (len(paper_doc['questions']), it['totalMarks']))
    check('quiz: answers kept only in the private answer key', all('key' not in q for q in paper_doc['questions']) and sorted(map(str, key['answers'].values())) == sorted(['1', 'true', "['Internal Rate of Return', 'internal rate of return']", '[0, 1, 3]']), key['answers'])
    vals = p.evaluate("[...document.querySelectorAll('#quiz-view textarea, #quiz-view input')].map(x => x.value).join(' | ') + document.body.innerText")
    check('quiz builder shows the questions', 'Which ratio measures liquidity?' in vals, vals[:200])
    c.login(S1)
    denied = p.evaluate("db.collection('questionBank').get().then(() => 'read', () => 'refused')")
    check('students can never read the question bank', denied == 'refused')
    c.login(ADMIN)

    # ---------- rubric marking ----------
    c.visit('assignments.html', 1800)
    p.evaluate("giEdit('a2')"); p.wait_for_timeout(300)
    p.fill('#gi-rubric', 'Content | 10')
    p.click('#gi-save'); p.wait_for_timeout(400)
    check('rubric that does not add up to the total is refused', 'add up to 10' in c.text('#gi-form-msg'), c.text('#gi-form-msg'))
    p.fill('#gi-rubric', 'Content | 10\nPresentation | 5\nReferences | 5')
    p.click('#gi-save'); p.wait_for_timeout(1200)
    check('rubric saved on the assignment', [x['name'] for x in c.db()['gradeItems']['a2'].get('rubric', [])] == ['Content', 'Presentation', 'References'])
    p.evaluate("giOpenMarks('a2')"); p.wait_for_timeout(1200)
    row = '#gi-marks-body tr[data-roll="BSF-23-001"]'
    check('marks sheet has a box per criterion', len(p.query_selector_all(f'{row} .m-crit')) == 3)
    for i, v in enumerate(['8', '4', '5']): p.fill(f'{row} .m-crit[data-i="{i}"]', v)
    check('total adds up by itself', p.input_value(f'{row} .m-marks') == '17')
    p.fill(f'{row} .m-crit[data-i="1"]', '6'); p.click('#gi-marks-save'); p.wait_for_timeout(600)
    check('a criterion above its maximum is refused', 'above the maximum' in c.text('#gi-marks-msg'))
    p.fill(f'{row} .m-crit[data-i="1"]', '4'); p.click('#gi-marks-save'); p.wait_for_timeout(1200)
    gm = c.db()['gradeMarks'].get('a2__BSF-23-001', {})
    check('rubric marks saved (17 = 8 + 4 + 5)', gm.get('marksObtained') == 17 and gm.get('rubricScores') == [8, 4, 5], gm)
    c.login(S1); c.visit('student-marks.html', 1800)
    check('students see their rubric breakdown', 'Content 8/10 · Presentation 4/5 · References 5/5' in p.inner_text('#table-body'))
    c.login(ADMIN)

    # ---------- merit list ----------
    errs = c.visit('merit.html', 1600)
    check('merit list opens cleanly', not errs, errs[:2])
    p.select_option('#mr-course', 'FIN301'); p.click('#mr-go'); p.wait_for_timeout(2500)
    rolls = p.eval_on_selector_all('#mr-body tr', 'rs => rs.map(r => r.children[2] && r.children[2].innerText)')
    check('course merit list in order of total', rolls[:3] == ['BSF-23-001', 'BSF-23-002', 'BSF-23-003'] and 'BSF-23-006' not in rolls, rolls)
    check('positions 1st, 2nd, 3rd', [x.strip() for x in p.eval_on_selector_all('#mr-body tr td:nth-child(2) b', 'bs => bs.map(b => b.innerText)')][:3] == ['1st', '2nd', '3rd'])
    out = c.text('#mr-out')
    check('merit list: no junk values', not JUNK.findall(out), JUNK.findall(out)[:3])
    p.select_option('#mr-scope', 'term'); p.select_option('#mr-term', 'Fall 2026'); p.click('#mr-go'); p.wait_for_timeout(3500)
    gpa = p.eval_on_selector_all('#mr-body tr td:nth-child(5)', 'ts => ts.map(t => t.innerText)')
    check('term merit list ranks by GPA (2 decimals)', gpa and all(re.fullmatch(r'\d\.\d\d', g) for g in gpa), gpa)
    p.click('#ce-go'); p.wait_for_timeout(800)
    certs = p.query_selector_all('#cert-out .cert')
    check('certificates printed for the ticked top 3', len(certs) == 3 and '1st position' in c.text('#cert-out'), len(certs))
    c.shot('v52-certificates.png', full=True)
    p.evaluate("window.dispatchEvent(new Event('afterprint'))")

    # ---------- switches ----------
    d = c.db(); d['settings']['app'].setdefault('features', {}).update({'timetable': False, 'bank': False}); c.setdb(d)
    p.evaluate('sessionStorage.clear()')
    c.visit('admin-dashboard.html', 1800)
    check('timetable switched off: no next-class card, no menu entry', not p.is_visible('#next-class') and not p.is_visible('aside .nav-link[data-key="timetable"]'))
    c.visit('question-bank.html', 1500)
    check('question bank switched off: page says so', 'is switched off' in c.text('#feature-off-panel'))


run(body)
