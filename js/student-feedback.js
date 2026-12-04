// ==========================================================================
// STUDENT COURSE FEEDBACK — answer open surveys once, anonymously.
// The "answered" marker and the answers are saved together; the answers
// carry no name, roll number or login id.
// ==========================================================================

requireStudent(async (user, studentDoc) => {
  const d = studentDoc.data(), roll = studentDoc.id;
  setUserChip(d.name || roll);
  await loadSettings();
  const list = document.getElementById('sf-list');
  const enrolled = d.course || [];
  try {
    const docs = enrolled.length ? await getWhereIn('feedbackSurveys', 'courseCode', enrolled) : [];
    const open = docs.map(x => ({ id: x.id, ...x.data() })).filter(s => s.status === 'open');
    if (!open.length) { list.innerHTML = '<div class="panel"><div class="empty-state">No feedback surveys are open right now. When your lecturer opens one, it appears here and on your dashboard.</div></div>'; return; }
    const done = await Promise.all(open.map(s => db.collection('feedbackMarkers').doc(s.id + '__' + user.uid).get().then(x => x.exists, () => false)));
    list.innerHTML = open.map((s, i) => surveyCard(s, done[i])).join('');
    open.forEach((s, i) => { if (!done[i]) wire(s, roll, user.uid); });
  } catch (e) {
    list.innerHTML = `<div class="panel"><div class="empty-state">Could not load surveys: ${h(e.message)}</div></div>`;
  }
});

function surveyCard(s, done) {
  if (done) return `<div class="panel" style="margin-bottom:16px;"><h3>${h(s.title)} <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— ${h(s.courseCode)}</span></h3>
    <div class="empty-state">✓ Thank you — you have answered this survey.</div></div>`;
  return `<form class="panel sf-form" id="sf-${h(s.id)}" style="margin-bottom:16px;" novalidate>
    <h3>${h(s.title)} <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— ${h(s.courseCode)}</span></h3>
    ${(s.questions || []).map((q, i) => q.type === 'text'
      ? `<div class="sf-q"><p id="sfl-${h(s.id)}-${i}">${i + 1}. ${h(q.text)} <span class="muted small">(optional)</span></p>
          <textarea name="${h(q.id)}" maxlength="1000" aria-labelledby="sfl-${h(s.id)}-${i}"></textarea></div>`
      : `<div class="sf-q" role="radiogroup" aria-labelledby="sfl-${h(s.id)}-${i}"><p id="sfl-${h(s.id)}-${i}">${i + 1}. ${h(q.text)}</p>
          <div class="sf-scale">${FEEDBACK_SCALE.map((l, k) => `<label><input type="radio" name="${h(q.id)}" value="${k + 1}">${h(l)}</label>`).join('')}</div></div>`).join('')}
    <div class="form-msg" id="sfm-${h(s.id)}"></div>
    <div class="gap-row" style="margin-top:14px;"><button type="submit" class="btn btn-primary-sm">Submit my answers</button>
      <span class="muted small">You can submit only once.</span></div>
  </form>`;
}

function wire(s, roll, uidNow) {
  const form = document.getElementById('sf-' + s.id);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const answers = {}, missing = [];
    (s.questions || []).forEach((q, i) => {
      if (q.type === 'text') {
        const v = form.querySelector(`textarea[name="${CSS.escape(q.id)}"]`).value.trim().slice(0, 1000);
        if (v) answers[q.id] = v;
      } else {
        const r = form.querySelector(`input[name="${CSS.escape(q.id)}"]:checked`);
        if (r) answers[q.id] = Number(r.value); else missing.push(i + 1);
      }
    });
    if (missing.length) return setMsg('sfm-' + s.id, `Please answer question${missing.length > 1 ? 's' : ''} ${missing.join(', ')}.`, 'error');
    if (!navigator.onLine) return setMsg('sfm-' + s.id, 'You are offline. Connect to the internet, then press Submit.', 'error');
    if (!confirm('Submit your answers? You cannot change them afterwards.')) return;
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const batch = db.batch();
      batch.set(db.collection('feedbackMarkers').doc(s.id + '__' + uidNow), { surveyId: s.id, rollNumber: roll, courseCode: s.courseCode });
      batch.set(db.collection('feedbackResponses').doc(), { surveyId: s.id, courseCode: s.courseCode, answers });
      await batch.commit();   // online only: a queued offline answer could be refused later without the student knowing
      form.outerHTML = surveyCard(s, true);
      toast('Thank you — your answers were sent anonymously.', 'ok');
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Submit my answers';
      const msg = /permission/i.test(err.message) ? 'This survey is closed, or you have already answered it.' : (navigator.onLine ? err.message : 'You are offline. Connect to the internet and press Submit again.');
      setMsg('sfm-' + s.id, msg, 'error');
    }
  });
}
