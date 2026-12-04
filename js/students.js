// ==========================================================================
// STUDENTS — CRUD + Excel import/export + login reset
// v4.4: passwords are never stored. New students get a temporary password
// (shown once) that they must replace at first sign-in; a forgotten password
// is solved with a new temporary password, or a reset email if linked.
// ==========================================================================

let allStudents = [], allCourses = [], settings;

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  const cs = await db.collection('courses').get();
  allCourses = cs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id));
  document.getElementById('filter-course').insertAdjacentHTML('beforeend', courseOptionsHtml(allCourses));
  document.getElementById('course-codes').innerHTML = allCourses.map(c => `<option value="${h(c.id)}">${h(c.title || '')}</option>`).join('');
  await loadStudents();
});

async function loadStudents() {
  const tbody = document.getElementById('table-body');
  try {
    const snap = await db.collection('students').get();
    allStudents = [];
    snap.forEach(doc => allStudents.push({ id: doc.id, ...doc.data() }));
    allStudents.sort((a, b) => (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id));
    applyFilters();
    const active = allStudents.filter(isActiveStudent).length;
    document.getElementById('student-count').textContent = `${allStudents.length} student${allStudents.length === 1 ? '' : 's'} · ${active} active`;
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state">Could not load students: ${escapeHtml(e.message)}</div></td></tr>`;
  }
}

function renderTable(students) {
  const tbody = document.getElementById('table-body');
  if (students.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state">${allStudents.length ? 'No students match the filters.' : 'No students yet. Add one, or import from Excel.'}</div></td></tr>`;
    return;
  }
  tbody.innerHTML = students.map(s => `
    <tr>
      <td class="mono">${h(s.id)}</td>
      <td><a href="student-profile.html?roll=${encodeURIComponent(s.id)}">${h(s.name || '')}</a></td>
      <td>${h(s.program || '—')}</td>
      <td class="c num">${s.semester ?? '—'}</td>
      <td>${h(s.section || '—')}</td>
      <td class="mono small">${h((s.course || []).join(', ') || '—')}</td>
      <td><span class="badge ${statusBadgeClass(s.status)}">${h(s.status || 'active')}</span></td>
      <td>${loginBadge(s)}</td>
      <td>
        <div class="row-actions">
          <button class="icon-btn" onclick="openEdit('${jsArg(s.id)}')">Edit</button>
          <button class="icon-btn" onclick="viewProfile('${jsArg(s.id)}')">Profile</button>
          ${s.phone ? `<a class="icon-btn" style="text-decoration:none;" target="_blank" rel="noopener" href="${h(waLink(s.phone, 'Dear ' + (s.name || '') + ', ', settings))}">WhatsApp</a>` : ''}
          <button class="icon-btn danger" onclick="confirmDelete('${jsArg(s.id)}')">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function applyFilters() {
  const q = document.getElementById('search-input').value.toLowerCase().trim();
  const course = document.getElementById('filter-course').value;
  const status = document.getElementById('filter-status').value;
  renderTable(allStudents.filter(s =>
    (!q || s.id.toLowerCase().includes(q) || (s.name || '').toLowerCase().includes(q) ||
      (s.program || '').toLowerCase().includes(q) || (s.phone || '').includes(q)) &&
    (!course || (s.course || []).includes(course)) &&
    (!status || (s.status || 'active') === status)
  ));
}
['filter-course', 'filter-status'].forEach(id => document.getElementById(id).addEventListener('change', applyFilters));

function loginBadge(s) {
  if (!s.authUid) return '<span class="row-meta">no login</span>';
  if (s.recoveryEmail) return `<span class="badge ok" title="${h(s.recoveryEmail)}">Email linked</span>`;
  if (s.mustChangePassword) return '<span class="badge warn" title="Signs in with the temporary password, then must choose their own">Temporary</span>';
  if (s.loginPassword) return '<span class="badge" title="An old stored password — remove stored passwords in Settings → Maintenance">Stored (old)</span>';
  return '<span class="badge ok">Own password</span>';
}

/* ---------- Login slip: shown once, never stored ---------- */
function showLoginSlip(slip) {
  const site = new URL('index.html', location.href).href;
  const text = `Dear ${slip.name || slip.roll}, your login for ${(settings.institution && settings.institution.teacher) ? settings.institution.teacher + "'s" : 'our'} classroom app:\nRoll number: ${slip.roll}\nTemporary password: ${slip.password}\nOpen ${site} , sign in, and choose your own password.`;
  let m = document.getElementById('slip-modal');
  if (!m) {
    document.body.insertAdjacentHTML('beforeend', `<div class="modal-backdrop" id="slip-modal"><div class="modal" style="max-width:480px;">
      <h3 id="slip-title"></h3>
      <p class="help" style="margin-top:0;">Give this to the student now — it is <b>not saved anywhere</b> and won't be shown again. At first sign-in they must choose their own password.</p>
      <div class="slip-box"><div><span class="muted small">Roll number</span><div class="mono" id="slip-roll"></div></div>
        <div><span class="muted small">Temporary password</span><div class="mono slip-pw" id="slip-pw"></div></div></div>
      <div class="gap-row" style="margin-top:14px;justify-content:flex-end;flex-wrap:wrap;">
        <button class="btn btn-outline" id="slip-copy">Copy message</button>
        <a class="btn btn-outline hidden" id="slip-wa" target="_blank" rel="noopener" style="text-decoration:none;">Send on WhatsApp</a>
        <button class="btn btn-primary-sm" id="slip-close">Done</button>
      </div></div></div>`);
    m = document.getElementById('slip-modal');
    document.getElementById('slip-close').addEventListener('click', () => { m.classList.remove('open'); document.getElementById('slip-pw').textContent = ''; });
  }
  document.getElementById('slip-title').textContent = slip.title || 'Login details';
  document.getElementById('slip-roll').textContent = slip.roll;
  document.getElementById('slip-pw').textContent = slip.password;
  document.getElementById('slip-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(text); toast('Copied — paste it into a message.', 'info'); }
    catch (e) { prompt('Copy this message:', text); }
  };
  const wa = document.getElementById('slip-wa');
  if (slip.phone) { wa.href = waLink(slip.phone, text, settings); wa.classList.remove('hidden'); } else wa.classList.add('hidden');
  m.classList.add('open');
}

/** Gives a student a brand-new login with a temporary password (old login stops working). */
async function resetStudentLogin(roll) {
  const s = allStudents.find(x => x.id === roll);
  const temp = generatePassword();
  const authEmail = generateUniqueStudentEmail(roll);
  const newUid = await createStudentAuthAccount(authEmail, temp);
  await db.collection('studentLogins').doc(roll).set({ authEmail });
  await addMember(newUid, roll);
  await db.collection('students').doc(roll).update({
    authUid: newUid, mustChangePassword: true, passwordResetAt: new Date().toISOString(),
    loginPassword: firebase.firestore.FieldValue.delete(), recoveryEmail: firebase.firestore.FieldValue.delete()
  });
  if (s && s.authUid && s.authUid !== newUid) await removeMember(s.authUid);
  logChange('Student login reset', `${roll}${s && s.name ? ' · ' + s.name : ''} (new temporary password given)`);
  return temp;
}


window.viewProfile = function (roll) {
  window.location.href = `student-profile.html?roll=${encodeURIComponent(roll)}`;
};

function statusBadgeClass(status) {
  if (status === 'inactive') return 'warn';
  if (status === 'graduated') return 'neutral';
  return 'ok';
}

document.getElementById('search-input').addEventListener('input', applyFilters);

// ---------- Modal ----------

const backdrop = document.getElementById('modal-backdrop');
const form = document.getElementById('student-form');

document.getElementById('btn-add').addEventListener('click', () => openModal());
document.getElementById('btn-cancel').addEventListener('click', closeModal);
backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

function openModal() {
  document.getElementById('modal-title').textContent = 'Add Student';
  document.getElementById('original-roll').value = '';
  form.reset();
  document.getElementById('f-roll').disabled = false;
  document.getElementById('password-field').classList.remove('hidden');
  document.getElementById('f-password').required = true;
  document.getElementById('password-view-field').classList.add('hidden');
  clearFormMsg();
  renderCourseChips();
  backdrop.classList.add('open');
}

window.openEdit = function (roll) {
  const s = allStudents.find(x => x.id === roll);
  if (!s) return;
  document.getElementById('modal-title').textContent = 'Edit Student';
  document.getElementById('original-roll').value = roll;
  document.getElementById('f-roll').value = roll;
  document.getElementById('f-roll').disabled = true;
  document.getElementById('f-name').value = s.name || '';
  document.getElementById('f-father').value = s.fatherName || '';
  document.getElementById('f-email').value = s.email || '';
  document.getElementById('f-phone').value = s.phone || '';
  document.getElementById('f-program').value = s.program || '';
  document.getElementById('f-semester').value = s.semester || '';
  document.getElementById('f-section').value = s.section || '';
  document.getElementById('f-session').value = s.session || '';
  document.getElementById('f-status').value = s.status || 'active';
  document.getElementById('f-notes').value = s.notes || '';
  document.getElementById('f-courses').value = (s.course || []).join(', ');

  document.getElementById('password-field').classList.add('hidden');
  document.getElementById('f-password').required = false;
  document.getElementById('password-view-field').classList.remove('hidden');
  document.getElementById('login-status').innerHTML = !s.authUid ? 'This student has no login yet. Click below to create one.'
    : s.recoveryEmail ? `Signs in with the linked email <b>${h(s.recoveryEmail)}</b>. Passwords are private — if they forget it, send a reset email, or give a new temporary password.`
    : s.mustChangePassword ? 'Has a <b>temporary password</b> and must choose their own at first sign-in. Lost it? Give a new one.'
    : s.loginPassword ? 'Has an old <b>stored</b> password (Settings → Maintenance can remove stored passwords). Forgotten? Give a new temporary password.'
    : 'Has chosen their own <b>private</b> password. Forgotten? Give a new temporary password.';
  document.getElementById('btn-send-reset').classList.toggle('hidden', !s.recoveryEmail);
  clearMsg('password-change-msg');

  clearFormMsg();
  renderCourseChips();
  backdrop.classList.add('open');
};

// Clickable chips for quick enrolment
function renderCourseChips() {
  const cur = new Set(document.getElementById('f-courses').value.split(',').map(x => x.trim().toUpperCase()).filter(Boolean));
  const list = allCourses.filter(c => inActiveTerm(c, settings) || cur.has(c.id));
  document.getElementById('course-chips').innerHTML = list.map(c =>
    `<button type="button" class="chip-btn${cur.has(c.id) ? ' active' : ''}" data-code="${h(c.id)}" title="${h(c.title || '')}">${h(c.id)}</button>`).join('');
  document.querySelectorAll('#course-chips .chip-btn').forEach(b => b.addEventListener('click', () => {
    const set = new Set(document.getElementById('f-courses').value.split(',').map(x => x.trim().toUpperCase()).filter(Boolean));
    if (set.has(b.dataset.code)) set.delete(b.dataset.code); else set.add(b.dataset.code);
    document.getElementById('f-courses').value = [...set].join(', ');
    renderCourseChips();
  }));
}
document.getElementById('f-courses').addEventListener('change', renderCourseChips);

function closeModal() { backdrop.classList.remove('open'); }

function clearFormMsg() {
  const msg = document.getElementById('form-msg');
  msg.textContent = ''; msg.className = 'form-msg';
}
function showFormMsg(text, type) {
  const msg = document.getElementById('form-msg');
  msg.textContent = text; msg.className = 'form-msg ' + type;
}
function clearMsg(id) { const el = document.getElementById(id); el.textContent = ''; el.className = 'form-msg'; }
function showMsg(id, text, type) { const el = document.getElementById(id); el.textContent = text; el.className = 'form-msg ' + type; }

if (document.getElementById('btn-generate-password')) {
  document.getElementById('btn-generate-password').addEventListener('click', () => {
    document.getElementById('f-password').value = generatePassword();
  });
}

/** Temporary password: 10 characters from a cryptographically random source (no look-alike letters). */
function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(10); crypto.getRandomValues(a);
  return [...a].map(n => chars[n % chars.length]).join('');
}
/** Roll numbers become database keys: no "/" and no "__". */
function rollProblem(roll) {
  if (!roll) return 'Roll number is missing.';
  if (roll.length > 40) return `Roll number "${roll}" is too long (40 characters at most).`;
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(roll) || roll.includes('__')) return `Roll number "${roll}" can only use letters, numbers, dashes (-), dots and spaces — e.g. BSF-23-001 instead of BSF/23/001.`;
  return '';
}

// ---------- Forgotten passwords (existing students) ----------

document.getElementById('btn-reset-login').addEventListener('click', async () => {
  const roll = document.getElementById('original-roll').value;
  const s = allStudents.find(x => x.id === roll);
  if (!s) return;
  if (!confirm(`Give ${s.name || roll} a new temporary password?\n\nTheir current password stops working. They sign in with their roll number and the new temporary password, then choose their own.${s.recoveryEmail ? '\n\n(Their linked email is removed; they can link it again in My Account.)' : ''}`)) return;
  const btn = document.getElementById('btn-reset-login');
  btn.disabled = true; btn.textContent = 'Working…';
  try {
    const temp = await resetStudentLogin(roll);
    await loadStudents();
    closeModal();
    showLoginSlip({ title: 'New temporary password', roll, name: s.name, phone: s.phone, password: temp });
  } catch (err) {
    showMsg('password-change-msg', 'Could not reset: ' + friendlyError(err), 'error');
  } finally { btn.disabled = false; btn.textContent = 'Give a new temporary password'; }
});

document.getElementById('btn-send-reset').addEventListener('click', async () => {
  const roll = document.getElementById('original-roll').value;
  const s = allStudents.find(x => x.id === roll);
  if (!s || !s.recoveryEmail) return;
  try {
    await auth.sendPasswordResetEmail(s.recoveryEmail);
    showMsg('password-change-msg', `Reset email sent to ${s.recoveryEmail}. The student opens it, chooses a new password, then signs in with that email.`, 'info');
    logChange('Student reset email sent', roll);
  } catch (err) { showMsg('password-change-msg', 'Could not send: ' + err.message, 'error'); }
});

// ---------- Save (Add / Edit) ----------

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFormMsg();

  const originalRoll = document.getElementById('original-roll').value;
  const roll = document.getElementById('f-roll').value.trim();
  const name = document.getElementById('f-name').value.trim();
  const fatherName = document.getElementById('f-father').value.trim();
  const email = document.getElementById('f-email').value.trim();
  const phone = document.getElementById('f-phone').value.trim();
  const program = document.getElementById('f-program').value.trim();
  const semester = Number(document.getElementById('f-semester').value);
  const section = document.getElementById('f-section').value.trim();
  const session = document.getElementById('f-session').value.trim();
  const status = document.getElementById('f-status').value;
  const notes = document.getElementById('f-notes').value.trim();
  const course = document.getElementById('f-courses').value.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const password = document.getElementById('f-password').value;

  if (!roll || !name || !program || !semester) {
    showFormMsg('Please fill in all required fields.', 'error');
    return;
  }
  if (!originalRoll && rollProblem(roll)) { showFormMsg(rollProblem(roll), 'error'); return; }

  const saveBtn = document.getElementById('btn-save');
  saveBtn.disabled = true; saveBtn.textContent = 'Saving…';

  try {
    if (!originalRoll) {
      const existing = await db.collection('students').doc(roll).get();
      if (existing.exists) {
        showFormMsg(`Roll number "${roll}" already exists.`, 'error');
        saveBtn.disabled = false; saveBtn.textContent = 'Save Student';
        return;
      }
      if (!password || password.length < 6) {
        showFormMsg('Password must be at least 6 characters.', 'error');
        saveBtn.disabled = false; saveBtn.textContent = 'Save Student';
        return;
      }

      const authEmail = generateUniqueStudentEmail(roll);
      const authUid = await createStudentAuthAccount(authEmail, password);
      await db.collection('studentLogins').doc(roll).set({ authEmail });
      await addMember(authUid, roll);
      await db.collection('students').doc(roll).set({
        authUid, name, fatherName, email, phone, program, semester, section, session, status, notes, course,
        mustChangePassword: true
      });
      logChange('Student added', `${roll} · ${name}`);
      await loadStudents();
      closeModal();
      showLoginSlip({ title: 'Student added — login details', roll, name, phone, password });
      saveBtn.disabled = false; saveBtn.textContent = 'Save Student';
      return;
    } else {
      await db.collection('students').doc(originalRoll).update({
        name, fatherName, email, phone, program, semester, section, session, status, notes, course
      });
    }
    closeModal();
    await loadStudents();
  } catch (err) {
    showFormMsg('Could not save: ' + friendlyError(err), 'error');
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = 'Save Student';
  }
});

let lastSlips = [];
document.getElementById('btn-slips').addEventListener('click', () => {
  if (!lastSlips.length) return;
  downloadWorkbook({ 'Login slips': lastSlips }, `login-slips-${localToday()}.xlsx`);
  logChange('Login slips downloaded', `${lastSlips.length} new students`);
});

function friendlyError(err) {
  if (err.code === 'auth/email-already-in-use') return 'An unlikely random collision happened generating this student\'s login — just try saving again.';
  if (err.code === 'auth/weak-password') return 'Password is too weak — use at least 6 characters.';

  if (err.code === 'auth/user-not-found') return 'No login exists for this student anymore — delete and re-add them.';
  return err.message;
}

window.confirmDelete = async function (roll) {
  if (!confirm(`Delete student "${roll}"? Their record and dashboard access will be removed. (Note: on the free Firebase plan, their underlying login account can't be auto-deleted from the browser — it stays in Firebase Authentication, unused and harmless. You can safely re-add the same roll number later; a fresh, unique login will be created for it automatically.)`)) return;
  try {
    const gone = await db.collection('students').doc(roll).get();
    if (gone.exists) await removeMember(gone.data().authUid);
    await db.collection('students').doc(roll).delete();
    await db.collection('studentLogins').doc(roll).delete().catch(() => {}); // harmless if it doesn't exist
    logChange('Student deleted', roll);
    await loadStudents();
  } catch (e) {
    alert('Could not delete: ' + e.message);
  }
};

// ---------- Excel Export ----------

document.getElementById('btn-export').addEventListener('click', () => {
  const rows = allStudents.map(s => ({
    'Roll Number': s.id,
    'Name': s.name || '',
    "Father's Name": s.fatherName || '',
    'Email': s.email || '',
    'Phone': s.phone || '',
    'Program': s.program || '',
    'Semester': s.semester || '',
    'Section': s.section || '',
    'Session': s.session || '',
    'Status': s.status || '',
    'Notes': s.notes || '',
    'Courses': (s.course || []).join(', '),
    'Login': s.recoveryEmail ? 'Email linked' : s.mustChangePassword ? 'Temporary password' : s.authUid ? 'Own password' : 'No login'
  }));
  downloadWorkbook({ Students: rows }, `students-export-${localToday()}.xlsx`);
});

// ---------- Excel Import ----------

document.getElementById('btn-import').addEventListener('click', () => {
  document.getElementById('import-file').click();
});

document.getElementById('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const progress = document.getElementById('import-progress');
  progress.style.display = 'block';
  progress.className = 'form-msg info';
  progress.textContent = 'Reading file…';

  try {
    await loadXlsx();
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rows.length === 0) {
      progress.className = 'form-msg error';
      progress.textContent = 'That file has no rows to import.';
      return;
    }

    let created = 0, skipped = 0;
    const otherErrors = [];
    const slips = [];   // login slips for this import only — never saved

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const roll = String(row['Roll Number'] || row['Roll No'] || row['RollNumber'] || '').trim();
      progress.textContent = `Importing row ${i + 1} of ${rows.length}… (${created} created, ${skipped} skipped)`;

      if (!roll) { skipped++; continue; }
      const rp = rollProblem(roll);
      if (rp) { otherErrors.push(rp); continue; }

      try {
        const existing = await db.collection('students').doc(roll).get();
        if (existing.exists) { skipped++; continue; }

        const providedPassword = String(row['Password'] || '').trim();
        const password = providedPassword || generatePassword();

        const authEmail = generateUniqueStudentEmail(roll);
        const authUid = await createStudentAuthAccount(authEmail, password);
        await db.collection('studentLogins').doc(roll).set({ authEmail });
        await addMember(authUid, roll);

        await db.collection('students').doc(roll).set({
          authUid,
          name: String(row['Name'] || ''),
          fatherName: String(row["Father's Name"] || row['Father Name'] || ''),
          email: String(row['Email'] || ''),
          phone: String(row['Phone'] || ''),
          program: String(row['Program'] || ''),
          semester: Number(row['Semester']) || 1,
          section: String(row['Section'] || ''),
          session: String(row['Session'] || ''),
          status: (String(row['Status'] || 'active').trim().toLowerCase() || 'active'),
          notes: String(row['Notes'] || ''),
          course: String(row['Courses'] || row['Course'] || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean),
          mustChangePassword: true
        });
        slips.push({ 'Roll Number': roll, 'Name': String(row['Name'] || ''), 'Phone': String(row['Phone'] || ''), 'Temporary Password': password });
        created++;
      } catch (rowErr) {
        console.warn(`Row ${i + 1} (${roll}) failed:`, rowErr.message);
        otherErrors.push(`${roll}: ${rowErr.message}`);
      }
    }

    let summary = `Import finished: ${created} created, ${skipped} skipped (already existed or missing roll number).`;
    if (slips.length > 0) {
      summary += ' Download the login slips now — the temporary passwords are not saved anywhere.';
      lastSlips = slips;
      document.getElementById('btn-slips').classList.remove('hidden');
    }
    if (otherErrors.length > 0) {
      summary += ` ${otherErrors.length} failed with an error: ${otherErrors.join('; ')}`;
    }
    progress.className = otherErrors.length > 0 ? 'form-msg error' : 'form-msg info';
    progress.textContent = summary;
    await loadStudents();
  } catch (err) {
    progress.className = 'form-msg error';
    progress.textContent = 'Could not read that file: ' + err.message;
  } finally {
    e.target.value = '';
  }
});
