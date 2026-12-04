// ==========================================================================
// COURSE FEEDBACK (admin) — anonymous surveys: create, open/close, results.
// feedbackSurveys/{id}; feedbackMarkers/{surveyId}__{uid} (who answered);
// feedbackResponses/{auto} (answers only — no name, roll number or login).
// ==========================================================================

const MIN_RESULTS = 3;
const SCALE_COLORS = ['var(--danger)', 'var(--warning)', 'var(--slate)', 'rgba(47,125,92,0.6)', 'var(--success)'];
let settings, courses = [], students = [], surveys = [], markers = [], responses = [], editing = null, qDraft = [];

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses, students } = await loadCoursesAndStudents());
  const termCourses = courses.filter(c => inActiveTerm(c, settings));
  document.getElementById('fb-course').innerHTML = '<option value="">All courses</option>' + courseOptionsHtml(courses);
  document.getElementById('fb-f-course').innerHTML = courseOptionsHtml(termCourses.length ? termCourses : courses);
  document.getElementById('fb-course').addEventListener('change', renderList);
  document.getElementById('fb-new').addEventListener('click', () => openForm(null));
  document.getElementById('fb-add-rating').addEventListener('click', () => { readQs(); qDraft.push({ id: newQid(), type: 'rating', text: '' }); renderQs(true); });
  document.getElementById('fb-add-text').addEventListener('click', () => { readQs(); qDraft.push({ id: newQid(), type: 'text', text: '' }); renderQs(true); });
  document.getElementById('fb-reset-q').addEventListener('click', () => { if (!qDraft.some(q => q.text) || confirm('Replace these questions with the 12 standard ones?')) { qDraft = defaultFeedbackQuestions(); renderQs(); } });
  wireModal('fb-modal', ['fb-cancel']);
  document.getElementById('fb-form').addEventListener('submit', saveSurvey);
  document.getElementById('fb-print').addEventListener('click', () => window.print());
  await loadAll();
  const sid = new URLSearchParams(location.search).get('survey');
  if (sid) showResults(sid);
});

function newQid() { return 'q' + uid(); }

async function loadAll() {
  try {
    const [sSnap, mSnap, rSnap] = await Promise.all([
      db.collection('feedbackSurveys').get(), db.collection('feedbackMarkers').get(), db.collection('feedbackResponses').get()
    ]);
    surveys = sSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.createdAtLocal || '').localeCompare(String(a.createdAtLocal || '')));
    markers = mSnap.docs.map(d => d.data());
    responses = rSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    document.getElementById('fb-body').innerHTML = `<tr><td colspan="6"><div class="empty-state">Could not load surveys: ${h(e.message)}. If this says "permission", publish the v5.0 security rules.</div></td></tr>`;
    return;
  }
  renderList();
}

const STATUS = { draft: ['Draft', 'neutral'], open: ['Open', 'ok'], closed: ['Closed', 'warn'] };
function respFor(sid) { return responses.filter(r => r.surveyId === sid); }
function answeredFor(sid) { return markers.filter(m => m.surveyId === sid).length; }

function renderList() {
  const f = document.getElementById('fb-course').value;
  const list = surveys.filter(s => !f || s.courseCode === f);
  const body = document.getElementById('fb-body');
  if (!list.length) { body.innerHTML = `<tr><td colspan="6"><div class="empty-state">No surveys yet. Click <b>+ New Survey</b> — the 12 standard questions are filled in for you.</div></td></tr>`; return; }
  body.innerHTML = list.map(s => {
    const n = respFor(s.id).length, enrolled = rosterForCourse(students, s.courseCode).length;
    const sum = n >= MIN_RESULTS ? summarizeFeedback(s, respFor(s.id)) : null;
    const [st, cls] = STATUS[s.status] || STATUS.draft;
    return `<tr><td><b>${h(s.title)}</b><div class="muted small">${(s.questions || []).length} questions</div></td>
      <td class="mono">${h(s.courseCode)}</td><td><span class="badge ${cls}">${st}</span></td>
      <td class="c">${answeredFor(s.id)} / ${enrolled}</td>
      <td class="c">${sum && sum.overall !== null ? `${sum.overall} / 5` : '<span class="muted">—</span>'}</td>
      <td class="r"><div class="row-actions">
        <button class="icon-btn" data-act="results" data-id="${h(s.id)}">Results</button>
        ${s.status !== 'open' ? `<button class="icon-btn" data-act="open" data-id="${h(s.id)}">Open</button>` : `<button class="icon-btn" data-act="close" data-id="${h(s.id)}">Close</button>`}
        ${n === 0 ? `<button class="icon-btn" data-act="edit" data-id="${h(s.id)}">Edit</button>` : ''}
        <button class="icon-btn danger" data-act="delete" data-id="${h(s.id)}">Delete</button></div></td></tr>`;
  }).join('');
  body.querySelectorAll('button[data-act]').forEach(b => b.addEventListener('click', () => act(b.dataset.act, b.dataset.id, b)));
}

async function act(what, id, btn) {
  const s = surveys.find(x => x.id === id); if (!s) return;
  if (what === 'results') return showResults(id);
  if (what === 'edit') return openForm(s);
  btn.disabled = true;
  try {
    if (what === 'open' || what === 'close') {
      const status = what === 'open' ? 'open' : 'closed';
      await commitSmart(db.collection('feedbackSurveys').doc(id).update({ status }));
      s.status = status;
      logChange(what === 'open' ? 'Feedback survey opened' : 'Feedback survey closed', `${s.courseCode}: ${s.title}`);
      toast(status === 'open' ? 'Open — students now see it on their dashboard.' : 'Closed — no more answers are accepted.', 'ok');
    } else if (what === 'delete') {
      const n = respFor(id).length;
      if (!confirm(`Delete "${s.title}"${n ? ` and its ${n} answer(s)` : ''}? This cannot be undone (unless you have a backup).`)) return;
      const ops = [b => b.delete(db.collection('feedbackSurveys').doc(id))];
      respFor(id).forEach(r => ops.push(b => b.delete(db.collection('feedbackResponses').doc(r.id))));
      const mSnap = await db.collection('feedbackMarkers').where('surveyId', '==', id).get();
      mSnap.forEach(d => ops.push(b => b.delete(d.ref)));
      await writeInBatches(ops);
      logChange('Feedback survey deleted', `${s.courseCode}: ${s.title} (${n} answers)`);
      surveys = surveys.filter(x => x.id !== id); responses = responses.filter(r => r.surveyId !== id); markers = markers.filter(m => m.surveyId !== id);
      toast('Survey deleted.', 'ok');
    }
  } catch (e) { toast('Could not save: ' + e.message, 'error'); }
  finally { btn.disabled = false; renderList(); }
}

/* ---------------- create / edit ---------------- */
function openForm(s) {
  editing = s;
  document.getElementById('fb-modal-title').textContent = s ? 'Edit Survey' : 'New Survey';
  document.getElementById('fb-id').value = s ? s.id : '';
  const cSel = document.getElementById('fb-f-course');
  if (s && ![...cSel.options].some(o => o.value === s.courseCode)) cSel.insertAdjacentHTML('beforeend', courseOptionsHtml(courses.filter(c => c.id === s.courseCode)));
  if (s) cSel.value = s.courseCode;
  cSel.disabled = !!s;
  document.getElementById('fb-f-title').value = s ? s.title : 'Course feedback';
  qDraft = s ? (s.questions || []).map(q => ({ ...q })) : defaultFeedbackQuestions();
  renderQs();
  setMsg('fb-form-msg', '');
  openModal('fb-modal');
}
function renderQs(focus) {
  const wrap = document.getElementById('fb-questions');
  wrap.innerHTML = qDraft.map((q, i) => `<div class="fb-q" data-i="${i}"><span class="num">${i + 1}.</span>
    <input type="text" class="fq-text" value="${h(q.text)}" maxlength="300" aria-label="Question ${i + 1}" placeholder="Type the question">
    <select class="fq-type" aria-label="Question ${i + 1} type"><option value="rating"${q.type === 'rating' ? ' selected' : ''}>Rating 1–5</option><option value="text"${q.type === 'text' ? ' selected' : ''}>Written</option></select>
    <button type="button" class="icon-btn danger fq-del" aria-label="Remove question ${i + 1}" title="Remove">✕</button></div>`).join('') || '<div class="empty-state">No questions.</div>';
  wrap.querySelectorAll('.fq-del').forEach(b => b.addEventListener('click', () => { readQs(); qDraft.splice(Number(b.closest('.fb-q').dataset.i), 1); renderQs(); }));
  if (focus) { const t = wrap.querySelectorAll('.fq-text'); if (t.length) t[t.length - 1].focus(); }
}
function readQs() {
  document.querySelectorAll('#fb-questions .fb-q').forEach(row => {
    const q = qDraft[Number(row.dataset.i)]; if (!q) return;
    q.text = row.querySelector('.fq-text').value.trim(); q.type = row.querySelector('.fq-type').value;
  });
}
async function saveSurvey(e) {
  e.preventDefault();
  readQs();
  const courseCode = document.getElementById('fb-f-course').value, title = document.getElementById('fb-f-title').value.trim();
  const qs = qDraft.filter(q => q.text);
  if (!courseCode || !title) return setMsg('fb-form-msg', 'Choose a course and type a title.', 'error');
  if (!qs.length) return setMsg('fb-form-msg', 'Add at least one question.', 'error');
  if (qs.length > 40) return setMsg('fb-form-msg', 'Please keep it to 40 questions or fewer.', 'error');
  if (qDraft.some(q => !q.text) && !confirm('Empty questions will be left out. Continue?')) return;
  const btn = document.getElementById('fb-save'); btn.disabled = true;
  try {
    const data = { courseCode, title, questions: qs.map(q => ({ id: q.id, type: q.type === 'text' ? 'text' : 'rating', text: q.text })) };
    if (editing) {
      if (respFor(editing.id).length) throw new Error('This survey already has answers, so its questions can no longer change.');
      await commitSmart(db.collection('feedbackSurveys').doc(editing.id).update(data));
      Object.assign(editing, data);
    } else {
      Object.assign(data, { status: 'draft', createdAt: firebase.firestore.FieldValue.serverTimestamp(), createdAtLocal: new Date().toISOString() });
      const ref = db.collection('feedbackSurveys').doc();
      await commitSmart(ref.set(data));
      surveys.unshift({ id: ref.id, ...data });
    }
    logChange(editing ? 'Feedback survey edited' : 'Feedback survey created', `${courseCode}: ${title} (${qs.length} questions)`);
    closeModal('fb-modal');
    toast(editing ? 'Survey saved.' : 'Survey saved as a draft. Press Open when students should answer.', 'ok');
    renderList();
  } catch (err) { setMsg('fb-form-msg', 'Could not save: ' + err.message, 'error'); }
  finally { btn.disabled = false; }
}

/* ---------------- results ---------------- */
function distBar(q) {
  if (!q.n) return '<div class="fb-dist"></div>';
  return `<div class="fb-dist" role="img" aria-label="${FEEDBACK_SCALE.map((l, i) => `${l}: ${q.dist[i]}`).join(', ')}">${q.dist.map((c, i) => c ? `<span style="width:${c / q.n * 100}%;background:${SCALE_COLORS[i]}" title="${h(FEEDBACK_SCALE[i])}: ${c}"></span>` : '').join('')}</div>`;
}
function surveyResultHTML(s, sum, enrolled, answered) {
  if (sum.responses < MIN_RESULTS) {
    return `<div class="panel"><div class="empty-state">${sum.responses} answer${sum.responses === 1 ? '' : 's'} so far. To keep answers anonymous, results appear once at least ${MIN_RESULTS} students have answered.</div></div>`;
  }
  const rated = sum.questions.filter(q => q.type !== 'text'), written = sum.questions.filter(q => q.type === 'text');
  return `<div class="stat-grid">
      <div class="stat-card"><div class="stat-label">Answered</div><div class="stat-value">${answered} / ${enrolled}</div></div>
      <div class="stat-card"><div class="stat-label">Response rate</div><div class="stat-value">${enrolled ? Math.round(answered / enrolled * 100) + '%' : '—'}</div></div>
      <div class="stat-card"><div class="stat-label">Overall average</div><div class="stat-value ${sum.overall >= 4 ? 'ok' : sum.overall >= 3 ? 'warn' : 'danger'}">${sum.overall ?? '—'} / 5</div></div></div>
    ${rated.length ? `<div class="table-panel" style="margin-top:14px;"><div class="fb-legend" style="padding:12px 16px 0;">${FEEDBACK_SCALE.map((l, i) => `<span><i style="background:${SCALE_COLORS[i]}"></i>${h(l)}</span>`).join('')}</div>
      <table class="data-table compact"><thead><tr><th>#</th><th>Question</th><th style="width:30%">Answers</th><th class="r">Average</th><th class="c">n</th></tr></thead><tbody>
      ${rated.map(q => `<tr><td>${sum.questions.indexOf(q) + 1}</td><td>${h(q.text)}</td><td>${distBar(q)}</td><td class="r num"><b>${q.avg ?? '—'}</b></td><td class="c">${q.n}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
    ${written.map(q => `<div class="panel" style="margin-top:14px;"><h3>${h(q.text)} <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— ${q.n} comment${q.n === 1 ? '' : 's'}, in random order</span></h3>
      ${q.n ? `<ul class="fb-comments">${shuffled(q.comments).map(c => `<li>${h(c)}</li>`).join('')}</ul>` : '<div class="muted small">No comments.</div>'}</div>`).join('')}`;
}
function showResults(id) {
  const s = surveys.find(x => x.id === id); if (!s) return;
  const sum = summarizeFeedback(s, respFor(id));
  const enrolled = rosterForCourse(students, s.courseCode).length, answered = answeredFor(id);
  const c = courses.find(x => x.id === s.courseCode) || {};
  document.getElementById('fb-list-view').classList.add('hidden');
  document.getElementById('fb-result-view').classList.remove('hidden');
  document.getElementById('fb-print-head').innerHTML = brandHeaderHTML(settings, 'Course Feedback — ' + s.title, `${s.courseCode} — ${c.title || ''}${c.term ? ' · ' + c.term : ''} · ${sum.responses} anonymous answers`);
  document.getElementById('fb-result').innerHTML = `<div class="panel no-print" style="margin-bottom:14px;"><h2 style="font-size:19px;">${h(s.title)}</h2><div class="muted small">${h(s.courseCode)} — ${h(c.title || '')} · <span class="badge ${STATUS[s.status || 'draft'][1]}">${STATUS[s.status || 'draft'][0]}</span></div></div>`
    + surveyResultHTML(s, sum, enrolled, answered);
  const ex = document.getElementById('fb-excel');
  ex.disabled = sum.responses < MIN_RESULTS;
  ex.onclick = () => {
    const rows = sum.questions.filter(q => q.type !== 'text').map((q, i) => {
      const r = { '#': i + 1, Question: q.text, Answers: q.n, 'Average (1–5)': q.avg ?? '' };
      FEEDBACK_SCALE.forEach((l, k) => { r[l] = q.dist[k]; });
      return r;
    });
    const comments = [];
    sum.questions.filter(q => q.type === 'text').forEach(q => shuffled(q.comments).forEach(cm => comments.push({ Question: q.text, Comment: cm })));
    downloadWorkbook({ Ratings: rows, Comments: comments, Summary: { aoa: [['Survey', s.title], ['Course', `${s.courseCode} — ${c.title || ''}`], ['Answered', `${answered} of ${enrolled}`], ['Overall average', sum.overall ?? ''], ['Note', 'Answers are anonymous; comments are in random order.']] } }, `Feedback-${s.courseCode}.xlsx`);
  };
  history.replaceState(null, '', 'feedback.html?survey=' + encodeURIComponent(id));
}
