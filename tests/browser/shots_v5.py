#!/usr/bin/env python3
"""Screenshots for the v5.0 guide (not a test suite — it only checks that pages open cleanly)."""
from harness import run, check, ADMIN, S1


def body(c, db, users):
    p = c.page
    c.login(ADMIN)
    c.visit('settings.html#features', 1800)
    p.evaluate("document.getElementById('features').scrollIntoView()")
    p.wait_for_timeout(300)
    c.shot('v5-features.png', full=False)
    errs = c.visit('classroom-tools.html', 1800)
    p.select_option('#ct-course', 'FIN301'); p.wait_for_timeout(500)
    p.click('#pk-go'); p.wait_for_timeout(1300)
    c.shot('v5-picker.png', full=False)
    check('tools page clean', not errs, errs)
    errs = c.visit('merit.html', 1600)
    p.select_option('#mr-course', 'FIN301'); p.click('#mr-go'); p.wait_for_timeout(2500)
    c.shot('v5-merit.png', full=False)
    check('merit page clean', not errs, errs)
    # an open survey for the student view
    d = c.db()
    d.setdefault('feedbackSurveys', {})['s1'] = {'courseCode': 'FIN301', 'title': 'Mid-semester feedback', 'status': 'open', 'createdAtLocal': '2026-11-18',
                                                 'questions': [{'id': 'q1', 'type': 'rating', 'text': 'The teacher explained the topics clearly.'},
                                                               {'id': 'q2', 'type': 'rating', 'text': 'Quizzes, assignments and exams matched what was taught.'},
                                                               {'id': 'q3', 'type': 'text', 'text': 'What should be improved?'}]}
    c.setdb(d)
    c.login(S1)
    p.set_viewport_size({'width': 390, 'height': 844})
    errs = c.visit('student-feedback.html', 1800)
    p.check('#sf-s1 input[name="q1"][value="4"]')
    c.shot('v5-student-feedback-phone.png', full=False)
    check('student feedback clean', not errs, errs)
    errs = c.visit('student-dashboard.html', 2000)
    c.shot('v5-student-dashboard-phone.png', full=False)
    p.set_viewport_size({'width': 1366, 'height': 900})


run(body)
