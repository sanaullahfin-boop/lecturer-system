#!/usr/bin/env python3
"""v4.4: private passwords, temporary passwords, recovery email, reset flows."""
import json, os
from harness import run, check, ADMIN, S1, BASE, OUT


def body(c, db, users):
    p = c.page
    # ---- lecturer removes the old stored passwords ----
    c.login(ADMIN)
    errs = c.visit('settings.html#maintenance', 1800)
    check('settings loads (v4.4)', not errs, errs)
    check('maintenance counts stored passwords', '6 student passwords are' in c.text('#pw-box'), c.text('#pw-box')[:200])
    p.click('#btn-pw-copy'); p.wait_for_timeout(300)
    dl = c.last_download()
    check('optional private copy downloads first', dl and dl['filename'].startswith('student-passwords-PRIVATE') and len(dl['sheets'][0]['aoa']) == 7, dl and dl['filename'])
    p.click('#btn-pw-remove'); p.wait_for_timeout(1200)
    d = c.db()
    check('stored passwords removed', not any('loginPassword' in s for s in d['students'].values()))
    check('students asked to choose a new password', all(s.get('mustChangePassword') is True for s in d['students'].values()))
    check('box now says no passwords stored', 'No student passwords are stored' in c.text('#pw-box'), c.text('#pw-box')[:150])
    check('removal recorded in Change History', any(e['action'] == 'Stored passwords removed' for e in d['auditLog'].values()))
    c.visit('students.html', 1500)
    check('Login column shows "Temporary"', 'Temporary' in c.text('#table-body') and 'pw1pw1' not in p.content())
    c.shot('v44-students.png', full=False)

    # ---- student signs in with roll number: must choose own password first ----
    c.login(None)
    c.visit('index.html', 800)
    p.click('#tab-student')
    p.fill('#student-roll', 'BSF-23-001'); p.fill('#student-password', 'pw1pw1')
    p.click('#student-submit'); p.wait_for_timeout(2500)
    check('first sign-in goes to "choose your password"', 'student-account.html' in p.url and p.is_visible('#first-banner'), p.url)
    check('temporary password label shown', 'temporary password' in c.text('#pw-current-label').lower())
    c.shot('v44-first-signin.png', full=False)
    c.visit('student-marks.html', 1500)
    check('other pages send the student back until done', 'student-account.html' in p.url, p.url)
    p.fill('#pw-current', 'pw1pw1'); p.fill('#pw-new', 'pw1pw1'); p.fill('#pw-new2', 'pw1pw1'); p.click('#pw-save'); p.wait_for_timeout(400)
    check('same password as before refused', 'different' in c.text('#pw-msg'))
    p.fill('#pw-current', 'pw1pw1'); p.fill('#pw-new', 'mynewpw1'); p.fill('#pw-new2', 'mynewpw1'); p.click('#pw-save'); p.wait_for_timeout(2600)
    st = c.db()['students']['BSF-23-001']
    check('own password set; flag cleared; nothing stored', st.get('mustChangePassword') is False and 'loginPassword' not in st and st.get('passwordChangedAt'), st)
    check('then opens the dashboard', 'student-dashboard.html' in p.url, p.url)
    check('new password works for sign-in', [v for v in c.users().values() if v['uid'] == 'uid_s1'][0]['password'] == 'mynewpw1')

    # ---- link a recovery email ----
    c.visit('student-account.html', 1500)
    p.fill('#em-email', 'x1@students.sanaullah-classroom.local'); p.fill('#em-password', 'mynewpw1'); p.click('#em-save'); p.wait_for_timeout(300)
    check('bad email refused', 'real email' in c.text('#em-msg'))
    p.fill('#em-email', 'ali.khan@gmail.com'); p.fill('#em-password', 'wrongpw'); p.click('#em-save'); p.wait_for_timeout(500)
    check('wrong password refused when linking', 'not correct' in c.text('#em-msg'), c.text('#em-msg'))
    p.fill('#em-email', 'ali.khan@gmail.com'); p.fill('#em-password', 'mynewpw1'); p.click('#em-save'); p.wait_for_timeout(800)
    check('confirmation email sent + instructions', 'ali.khan@gmail.com' in c.text('#em-msg') and 'Almost done' in c.text('#em-msg'), c.text('#em-msg'))
    check('sign-in hint saved', c.db()['studentLogins']['BSF-23-001'].get('emailLinked') is True)
    c.shot('v44-recovery-email.png', full=False)
    p.evaluate('window.__clickEmailLink()')   # the student clicks the link in the email (signs them out)

    # roll number no longer works -> helpful message
    c.visit('index.html', 800)
    p.click('#tab-student')
    p.fill('#student-roll', 'BSF-23-001'); p.fill('#student-password', 'mynewpw1'); p.click('#student-submit'); p.wait_for_timeout(1200)
    check('roll-number sign-in explains to use the email', 'type your email address' in c.text('#msg'), c.text('#msg'))
    # email sign-in
    p.fill('#student-roll', 'ali.khan@gmail.com'); p.fill('#student-password', 'mynewpw1'); p.click('#student-submit'); p.wait_for_timeout(2500)
    check('signs in with the linked email', 'student-dashboard.html' in p.url, (p.url, c.text('#msg')))
    check('linked email recorded on the student', c.db()['students']['BSF-23-001'].get('recoveryEmail') == 'ali.khan@gmail.com')
    c.visit('student-account.html', 1500)
    check('My Account shows the linked email', 'Linked: ali.khan@gmail.com' in c.text('#em-status'), c.text('#em-status'))

    # forgot password (student)
    c.login(None)
    c.visit('index.html', 800)
    p.click('#tab-student')
    p.fill('#student-roll', 'BSF-23-001'); p.click('#student-forgot'); p.wait_for_timeout(500)
    check('forgot with roll number: told to type the email', 'type that email address' in c.text('#msg'), c.text('#msg'))
    p.fill('#student-roll', 'ali.khan@gmail.com'); p.click('#student-forgot'); p.wait_for_timeout(500)
    check('forgot with email: reset email sent', 'ali.khan@gmail.com' in p.evaluate("JSON.parse(localStorage.getItem('__resetEmails') || '[]')"))
    p.fill('#student-roll', 'BSF-23-004'); p.click('#student-forgot'); p.wait_for_timeout(500)
    check('forgot without email: ask the lecturer', 'Ask your lecturer' in c.text('#msg'))
    p.fill('#student-roll', 'nobody@gmail.com'); p.fill('#student-password', 'whatever1'); p.click('#student-submit'); p.wait_for_timeout(800)
    check('unknown email cannot sign in', 'student-dashboard' not in p.url)

    # ---- lecturer side for a linked student ----
    c.login(ADMIN)
    c.visit('students.html', 1500)
    check('Login column shows "Email linked"', 'Email linked' in p.inner_text("#table-body tr:has-text('BSF-23-001')"))
    p.click("#table-body tr:has-text('BSF-23-001') button:has-text('Edit')"); p.wait_for_timeout(300)
    check('edit shows the linked email', 'ali.khan@gmail.com' in c.text('#login-status') and p.is_visible('#btn-send-reset'))
    p.click('#btn-send-reset'); p.wait_for_timeout(500)
    check('lecturer can send a reset email', p.evaluate("JSON.parse(localStorage.getItem('__resetEmails'))").count('ali.khan@gmail.com') == 2)
    p.click('#btn-reset-login'); p.wait_for_timeout(1500)
    st = c.db()['students']['BSF-23-001']
    temp = c.text('#slip-pw')
    check('reset gives a new login and clears the linked email', st['authUid'] != 'uid_s1' and 'recoveryEmail' not in st and st.get('mustChangePassword') is True and len(temp) >= 6, st)
    check('old login removed from the members list', 'uid_s1' not in (c.db().get('members') or {}))
    check('sign-in hint cleared', 'emailLinked' not in c.db()['studentLogins']['BSF-23-001'])
    check('slip offers WhatsApp (phone on file)', p.is_visible('#slip-wa'))
    c.shot('v44-slip.png', full=False)
    p.click('#slip-close')
    # the student uses the temporary password
    c.login(None); c.visit('index.html', 800); p.click('#tab-student')
    p.fill('#student-roll', 'BSF-23-001'); p.fill('#student-password', temp); p.click('#student-submit'); p.wait_for_timeout(2500)
    check('temporary password works and asks for a new one', 'student-account.html' in p.url, p.url)

    # ---- restore never brings passwords back ----
    c.login(ADMIN)
    c.visit('backup.html', 1200)
    backup = {'exportedAt': '2026-01-01T00:00:00Z', 'collections': {'students': [{'id': 'BSF-23-003', 'data': {'name': 'Usman Tariq', 'loginPassword': 'oldpw3'}}]}}
    path = os.path.join(OUT, 'old-backup.json'); open(path, 'w').write(json.dumps(backup))
    p.set_input_files('#restore-file', path)
    p.click('#btn-restore'); p.wait_for_timeout(1500)
    check('restoring an old backup does not bring passwords back', 'loginPassword' not in c.db()['students']['BSF-23-003'], c.text('#restore-msg'))

    # ---- phone layout ----
    p.set_viewport_size({'width': 390, 'height': 800})
    c.login({'uid': 'uid_s2', 'email': 'bsf23002.abc2@students.sanaullah-classroom.local'})
    c.visit('student-account.html', 1500)
    check('My Account fits a phone', c.no_overflow())


run(body)
