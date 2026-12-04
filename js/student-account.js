// ==========================================================================
// STUDENT ACCOUNT — my details, my password, my recovery email
// v4.4: passwords are private (never stored in the database). A temporary
// password from the lecturer must be replaced at first sign-in. A linked
// real email lets the student reset a forgotten password themselves.
// ==========================================================================

let me = null;
const firstTime = new URLSearchParams(location.search).get('first') === '1';

requireStudent(async (user, studentDoc) => {
  const d = studentDoc.data();
  me = { roll: studentDoc.id, ...d };
  setUserChip(d.name || studentDoc.id);
  const rows = [['Name', d.name], ['Roll Number', studentDoc.id], ["Father's Name", d.fatherName], ['Program', d.program],
    ['Semester', d.semester], ['Section', d.section], ['Session', d.session], ['Phone', d.phone], ['Email', d.email], ['Courses', (d.course || []).join(', ')]];
  document.getElementById('details').innerHTML = rows.map(([k, v]) =>
    `<div class="list-row"><span class="muted">${h(k)}</span><span class="row-title">${h(v === undefined || v === null || v === '' ? '—' : v)}</span></div>`).join('');
  if (d.mustChangePassword) {
    document.getElementById('first-banner').classList.remove('hidden');
    document.getElementById('pw-current-label').textContent = 'Temporary password (from your lecturer)';
    document.getElementById('pw-new').focus();
    document.querySelectorAll('aside.sidebar a').forEach(a => a.addEventListener('click', ev => {
      if (me && me.mustChangePassword && !/logout|sign out/i.test(a.textContent)) { ev.preventDefault(); setMsg('pw-msg', 'Please choose your own password first.', 'error'); }
    }));
  }
  showEmailStatus(user);
});

function showEmailStatus(user) {
  const linked = user.email && !isInternalStudentEmail(user.email);
  document.getElementById('em-status').innerHTML = linked
    ? `<div class="banner ok"><span>Linked: <b>${h(user.email)}</b>. Sign in with this email; if you forget your password, type it on the sign-in page and click <i>Forgot password?</i></span></div>`
    : '';
  document.getElementById('em-form').querySelector('p').textContent = linked
    ? 'To use a different email, type it below. You will then sign in with the new one.'
    : 'Link your own email (university or Gmail) so you can reset a forgotten password yourself. After you confirm it, you sign in with this email instead of your roll number.';
}

function authErrorText(err) {
  const code = err && err.code;
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') return 'Your current password is not correct.';
  if (code === 'auth/too-many-requests') return 'Too many attempts — wait a few minutes and try again.';
  if (code === 'auth/email-already-in-use') return 'That email is already used by another account.';
  if (code === 'auth/invalid-email') return 'That email address does not look right.';
  if (code === 'auth/network-request-failed') return 'No internet connection. Try again when you are online.';
  return err && err.message ? err.message : String(err);
}

document.getElementById('pw-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const cur = document.getElementById('pw-current').value;
  const n1 = document.getElementById('pw-new').value;
  const n2 = document.getElementById('pw-new2').value;
  if (n1.length < 6) { setMsg('pw-msg', 'New password must be at least 6 characters.', 'error'); return; }
  if (n1 !== n2) { setMsg('pw-msg', 'The two new passwords do not match.', 'error'); return; }
  if (n1 === cur) { setMsg('pw-msg', 'Choose a new password that is different from the current one.', 'error'); return; }
  if (!navigator.onLine) { setMsg('pw-msg', 'You need to be online to change your password.', 'error'); return; }
  const btn = document.getElementById('pw-save');
  btn.disabled = true; btn.textContent = 'Changing…';
  try {
    const user = auth.currentUser;
    await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, cur));
    await user.updatePassword(n1);
    document.getElementById('pw-form').reset();
    // remove any old stored copy and the "temporary password" flag
    try {
      await db.collection('students').doc(me.roll).update({
        loginPassword: firebase.firestore.FieldValue.delete(),
        mustChangePassword: false,
        passwordChangedAt: new Date().toISOString()
      });
    } catch (syncErr) { console.warn(syncErr); }
    const wasFirst = me.mustChangePassword;
    me.mustChangePassword = false;
    document.getElementById('first-banner').classList.add('hidden');
    document.getElementById('pw-current-label').textContent = 'Current password';
    setMsg('pw-msg', wasFirst ? 'Done — your password is now private to you. Opening your dashboard…' : 'Password changed. Use the new one next time you sign in.', 'info');
    if (wasFirst || firstTime) setTimeout(() => { location.href = 'student-dashboard.html'; }, 1500);
  } catch (err) {
    setMsg('pw-msg', 'Could not change password: ' + authErrorText(err), 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Change Password';
  }
});

document.getElementById('em-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('em-email').value.trim();
  const pw = document.getElementById('em-password').value;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || isInternalStudentEmail(email)) { setMsg('em-msg', 'Type a real email address you can open.', 'error'); return; }
  if (!navigator.onLine) { setMsg('em-msg', 'You need to be online.', 'error'); return; }
  const btn = document.getElementById('em-save');
  btn.disabled = true; btn.textContent = 'Sending…';
  try {
    const user = auth.currentUser;
    await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, pw));
    await user.verifyBeforeUpdateEmail(email);
    // hint for the sign-in page: "you linked an email — sign in with it"
    try { await db.collection('studentLogins').doc(me.roll).update({ emailLinked: true }); } catch (e2) { }
    document.getElementById('em-form').reset();
    setMsg('em-msg', `Almost done: open the email we sent to ${email} and click the link. After that, sign in with ${email} (instead of your roll number) and the same password.`, 'info');
  } catch (err) {
    setMsg('em-msg', 'Could not link the email: ' + authErrorText(err), 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Send confirmation email';
  }
});
