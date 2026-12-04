// ==========================================================================
// QUESTION BANK — questions saved once (lecturer only: they include the
// answers), reused for online quizzes (same format as Online Quizzes) and
// printable papers with an answer key.
// questionBank/{id}: { courseCode, topic, clo, difficulty, type, text, options, key, marks, guide }
// ==========================================================================

let settings, courses = [], bank = [], selected = new Set(), editing = null, makeMode = 'quiz';
const DIFF = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const TYPE_SHORT = { mcq: 'MCQ', multi: 'Multiple', tf: 'True/False', short: 'Short', long: 'Long' };

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses } = await loadCoursesAndStudents());
  const term = courses.filter(c => inActiveTerm(c, settings));
  document.getElementById('qb-course').innerHTML = '<option value="">All courses</option>' + courseOptionsHtml(courses);
  document.getElementById('qf-course').innerHTML = courseOptionsHtml(term.length ? term : courses);
  document.getElementById('mk-course').innerHTML = courseOptionsHtml(term.length ? term : courses);
  ['qb-course', 'qb-topic', 'qb-diff', 'qb-type'].forEach(id => document.getElementById(id).addEventListener('change', () => { if (id === 'qb-course') fillTopics(); render(); }));
  document.getElementById('qb-search').addEventListener('input', render);
  document.getElementById('qb-all').addEventListener('change', e => { shown().forEach(q => e.target.checked ? selected.add(q.id) : selected.delete(q.id)); render(); });
  document.getElementById('qb-new').addEventListener('click', () => openForm(null));
  document.getElementById('qb-form').addEventListener('submit', saveQuestion);
  document.getElementById('qf-type').addEventListener('change', () => renderOptionInputs());
  document.getElementById('qf-course').addEventListener('change', fillClos);
  wireModal('qb-modal', ['qf-cancel']); wireModal('qb-make-modal', ['mk-cancel']); wireModal('qb-rand-modal', ['rd-cancel']);
  document.getElementById('qb-clear').addEventListener('click', () => { selected.clear(); render(); });
  document.getElementById('qb-quiz').addEventListener('click', () => openMake('quiz'));
  document.getElementById('qb-paper').addEventListener('click', () => openMake('paper'));
  document.getElementById('mk-go').addEventListener('click', () => (makeMode === 'quiz' ? makeQuiz() : makePaper()));
  document.getElementById('qb-random').addEventListener('click', openRandom);
  document.getElementById('rd-go').addEventListener('click', pickRandom);
  document.getElementById('qb-template').addEventListener('click', () => {
    const rows = questionTemplateRows().map((r, i) => [...r.slice(0, 10), i ? ['Ratios', 'Capital budgeting', 'Time value', 'Time value'][i - 1] : 'Topic', i ? ['easy', 'medium', 'easy', 'easy'][i - 1] : 'Difficulty']);
    rows.push(['Long', 'Explain the difference between NPV and IRR with an example.', '', '', '', '', '', '', '', 5, 'Capital budgeting', 'hard']);
    downloadWorkbook({ Questions: { aoa: rows } }, 'question-bank-template.xlsx');
  });
  document.getElementById('qb-import-file').addEventListener('change', importFile);
  await load();
});

async function load() {
  try {
    const snap = await db.collection('questionBank').get();
    bank = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  } catch (e) {
    document.getElementById('qb-body').innerHTML = `<tr><td colspan="8"><div class="empty-state">Could not load: ${h(e.message)}. If this says "permission", publish the v5.0 security rules.</div></td></tr>`;
    return;
  }
  fillTopics(); render();
}
function fillTopics() {
  const c = document.getElementById('qb-course').value, sel = document.getElementById('qb-topic'), prev = sel.value;
  const topics = [...new Set(bank.filter(q => !c || q.courseCode === c).map(q => q.topic).filter(Boolean))].sort();
  sel.innerHTML = '<option value="">All topics</option>' + topics.map(t => `<option${t === prev ? ' selected' : ''}>${h(t)}</option>`).join('');
  document.getElementById('qf-topics').innerHTML = [...new Set(bank.map(q => q.topic).filter(Boolean))].map(t => `<option value="${h(t)}">`).join('');
}
function shown() {
  const c = document.getElementById('qb-course').value, tp = document.getElementById('qb-topic').value, df = document.getElementById('qb-diff').value,
    ty = document.getElementById('qb-type').value, s = document.getElementById('qb-search').value.trim().toLowerCase();
  return bank.filter(q => (!c || q.courseCode === c) && (!tp || q.topic === tp) && (!df || q.difficulty === df) && (!ty || q.type === ty) && (!s || String(q.text).toLowerCase().includes(s)));
}
function render() {
  const list = shown();
  document.getElementById('qb-count').textContent = `${list.length} of ${bank.length} question${bank.length === 1 ? '' : 's'}`;
  const body = document.getElementById('qb-body');
  body.innerHTML = list.length ? list.map(q => `<tr><td><input type="checkbox" class="qb-sel" data-id="${h(q.id)}" aria-label="Select question"${selected.has(q.id) ? ' checked' : ''}></td>
    <td class="qb-text"><div>${h(String(q.text).length > 160 ? String(q.text).slice(0, 160) + '…' : q.text)}</div>${q.type !== 'long' && q.type !== 'short' && q.type !== 'tf' ? `<div class="muted small">${(q.options || []).map((o, i) => `${LETTERS[i]}. ${h(o)}`).join(' · ')}</div>` : ''}</td>
    <td>${TYPE_SHORT[q.type] || h(q.type)}</td><td><span class="badge ${q.difficulty === 'hard' ? 'danger' : q.difficulty === 'easy' ? 'ok' : 'warn'}">${DIFF[q.difficulty] || '—'}</span></td>
    <td>${h(q.topic || '—')}</td><td class="mono">${h(q.courseCode || '')}</td><td class="r num">${h(q.marks)}</td>
    <td class="r"><div class="row-actions"><button class="icon-btn" data-edit="${h(q.id)}">Edit</button><button class="icon-btn danger" data-del="${h(q.id)}">Delete</button></div></td></tr>`).join('')
    : `<tr><td colspan="8"><div class="empty-state">${bank.length ? 'No question matches these filters.' : 'No questions yet. Add one, or import many at once from Excel (use the template).'}</div></td></tr>`;
  body.querySelectorAll('.qb-sel').forEach(x => x.addEventListener('change', () => { x.checked ? selected.add(x.dataset.id) : selected.delete(x.dataset.id); renderSel(); }));
  body.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openForm(bank.find(q => q.id === b.dataset.edit))));
  body.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => del(b.dataset.del)));
  document.getElementById('qb-all').checked = list.length > 0 && list.every(q => selected.has(q.id));
  renderSel();
}
function selQs() { return bank.filter(q => selected.has(q.id)); }
function renderSel() {
  [...selected].forEach(id => { if (!bank.some(q => q.id === id)) selected.delete(id); });
  const qs = selQs();
  document.getElementById('qb-selbar').classList.toggle('hidden', !qs.length);
  document.getElementById('qb-seltext').innerHTML = `<b>${qs.length}</b> selected · ${round(qs.reduce((a, q) => a + Number(q.marks || 0), 0), 2)} marks`;
}

/* ---------------- add / edit ---------------- */
function fillClos(sel) {
  const c = courses.find(x => x.id === document.getElementById('qf-course').value) || {};
  document.getElementById('qf-clo').innerHTML = '<option value="">—</option>' + (c.clos || []).map(x => `<option value="${h(x.id)}"${sel === x.id ? ' selected' : ''}>${h(x.code)} — ${h(String(x.text).slice(0, 60))}</option>`).join('');
}
function renderOptionInputs(q) {
  const type = document.getElementById('qf-type').value;
  const opts = q ? (q.options || []) : [...document.querySelectorAll('#qf-options .qb-opt input[type=text]')].map(x => x.value);
  const key = q ? q.key : null;
  const choice = type === 'mcq' || type === 'multi';
  const list = opts.length >= 2 ? opts : ['', '', '', ''];
  document.getElementById('qf-options').innerHTML = choice ? `<label>Options — tick the correct ${type === 'multi' ? 'ones' : 'one'}</label>` + list.slice(0, 6).concat(list.length < 6 ? [''] : []).slice(0, Math.max(4, Math.min(6, list.length + (list.length < 6 ? 1 : 0)))).map((o, i) => `<div class="qb-opt"><b>${LETTERS[i]}</b>
      <input type="text" value="${h(o)}" maxlength="400" aria-label="Option ${LETTERS[i]}">
      <label class="check-row"><input type="${type === 'multi' ? 'checkbox' : 'radio'}" name="qf-correct" value="${i}"${type === 'multi' ? ((Array.isArray(key) && key.includes(i)) ? ' checked' : '') : (key === i ? ' checked' : '')}> Correct</label></div>`).join('') : '';
  ['tf', 'short', 'long'].forEach(t => document.getElementById(`qf-${t}-wrap`).classList.toggle('hidden', type !== t));
}
function openForm(q) {
  editing = q;
  document.getElementById('qb-modal-title').textContent = q ? 'Edit question' : 'New question';
  if (q) document.getElementById('qf-course').value = q.courseCode;
  else if (document.getElementById('qb-course').value) document.getElementById('qf-course').value = document.getElementById('qb-course').value;
  fillClos(q ? q.clo : '');
  document.getElementById('qf-topic').value = q ? q.topic || '' : (document.getElementById('qb-topic').value || '');
  document.getElementById('qf-diff').value = q ? q.difficulty || 'medium' : 'medium';
  document.getElementById('qf-type').value = q ? q.type : 'mcq';
  document.getElementById('qf-marks').value = q ? q.marks : 1;
  document.getElementById('qf-text').value = q ? q.text : '';
  document.getElementById('qf-tf').value = q && q.type === 'tf' ? String(q.key) : 'true';
  document.getElementById('qf-short').value = q && q.type === 'short' ? (q.key || []).join(' | ') : '';
  document.getElementById('qf-guide').value = q ? q.guide || '' : '';
  document.getElementById('qf-options').innerHTML = '';
  renderOptionInputs(q || { options: [], key: null });
  setMsg('qf-msg', '');
  openModal('qb-modal');
  setTimeout(() => document.getElementById('qf-text').focus(), 50);
}
function readForm() {
  const type = document.getElementById('qf-type').value;
  const q = {
    courseCode: document.getElementById('qf-course').value, topic: document.getElementById('qf-topic').value.trim(),
    clo: document.getElementById('qf-clo').value, difficulty: document.getElementById('qf-diff').value, type,
    text: document.getElementById('qf-text').value.trim(), marks: Number(document.getElementById('qf-marks').value), options: [], key: null, guide: ''
  };
  if (type === 'mcq' || type === 'multi') {
    const rows = [...document.querySelectorAll('#qf-options .qb-opt')];
    const filled = rows.map((r, i) => ({ i, text: r.querySelector('input[type=text]').value.trim(), ok: r.querySelector('input[name=qf-correct]').checked })).filter(o => o.text);
    q.options = filled.map(o => o.text);
    const correct = filled.map((o, k) => (o.ok ? k : -1)).filter(k => k >= 0);
    q.key = type === 'mcq' ? (correct.length ? correct[0] : null) : correct;
  } else if (type === 'tf') q.key = document.getElementById('qf-tf').value;
  else if (type === 'short') q.key = document.getElementById('qf-short').value.split('|').map(x => x.trim()).filter(Boolean);
  else q.guide = document.getElementById('qf-guide').value.trim();
  return q;
}
function problems(q) {
  const errs = [];
  if (!q.courseCode) errs.push('choose a course');
  if (!q.text) errs.push('type the question');
  if (!(q.marks > 0)) errs.push('marks must be more than 0');
  if ((q.type === 'mcq' || q.type === 'multi') && q.options.length < 2) errs.push('give at least 2 options');
  if (q.type === 'mcq' && (q.key === null || q.key === undefined || q.key < 0)) errs.push('tick the correct option');
  if (q.type === 'multi' && !(q.key || []).length) errs.push('tick at least one correct option');
  if (q.type === 'short' && !(q.key || []).length) errs.push('type at least one accepted answer');
  return errs;
}
async function saveQuestion(e) {
  e.preventDefault();
  const q = readForm(), errs = problems(q);
  if (errs.length) return setMsg('qf-msg', 'Please ' + errs.join(', ') + '.', 'error');
  const btn = document.getElementById('qf-save'); btn.disabled = true;
  try {
    if (editing) {
      await commitSmart(db.collection('questionBank').doc(editing.id).set(q));
      Object.assign(editing, q);
      toast('Question saved.', 'ok');
      closeModal('qb-modal');
    } else {
      q.createdAt = new Date().toISOString();
      const ref = db.collection('questionBank').doc();
      await commitSmart(ref.set(q));
      bank.unshift({ id: ref.id, ...q });
      toast('Question added. The form is ready for the next one.', 'ok');
      document.getElementById('qf-text').value = ''; document.getElementById('qf-short').value = ''; document.getElementById('qf-guide').value = '';
      document.getElementById('qf-options').innerHTML = ''; renderOptionInputs({ options: [], key: null });
      document.getElementById('qf-text').focus();
    }
    logChange(editing ? 'Bank question edited' : 'Bank question added', `${q.courseCode} · ${q.topic || 'no topic'} · ${String(q.text).slice(0, 80)}`);
    fillTopics(); render();
  } catch (err) { setMsg('qf-msg', 'Could not save: ' + err.message, 'error'); }
  finally { btn.disabled = false; }
}
async function del(id) {
  const q = bank.find(x => x.id === id); if (!q) return;
  if (!confirm('Delete this question from the bank? (Quizzes already made from it are not affected.)')) return;
  try {
    await commitSmart(db.collection('questionBank').doc(id).delete());
    bank = bank.filter(x => x.id !== id); selected.delete(id);
    logChange('Bank question deleted', `${q.courseCode} · ${String(q.text).slice(0, 80)}`);
    render();
  } catch (e) { toast('Could not delete: ' + e.message, 'error'); }
}

/* ---------------- import ---------------- */
async function importFile(e) {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const course = document.getElementById('qb-course').value;
  if (!course) return setMsg('qb-msg', 'First choose the course (filter at the top) that these questions belong to, then import.', 'error');
  try {
    const rows = (await readSheet(file)).filter(r => String(pickCol(r, ['Question', 'Question Text', 'Statement']) || '').trim());
    const longRows = rows.filter(r => /^(long|essay|descriptive)/i.test(String(pickCol(r, ['Type', 'Question Type']) || '').trim()));
    const auto = rows.filter(r => !longRows.includes(r));
    const { questions, answers, errors } = parseQuestionRows(auto);
    if (errors.length) return setMsg('qb-msg', 'Nothing imported. Please fix: ' + errors.slice(0, 5).join(' · ') + (errors.length > 5 ? ` (+${errors.length - 5} more)` : ''), 'error');
    const meta = r => ({ topic: String(pickCol(r, ['Topic', 'Chapter']) || '').trim().slice(0, 80), difficulty: (String(pickCol(r, ['Difficulty', 'Level']) || 'medium').trim().toLowerCase().match(/^(easy|medium|hard)/) || [, 'medium'])[1] });
    const now = new Date().toISOString();
    const docs = questions.map((q, i) => ({ courseCode: course, ...meta(auto[i]), clo: '', type: q.type, text: q.text, options: q.options, key: answers[q.id], marks: q.marks, guide: '', createdAt: now }))
      .concat(longRows.map(r => ({ courseCode: course, ...meta(r), clo: '', type: 'long', text: String(pickCol(r, ['Question', 'Question Text', 'Statement'])).trim(), options: [], key: null, marks: Number(pickCol(r, ['Marks', 'Mark', 'Points'])) || 1, guide: '', createdAt: now })));
    if (!docs.length) return setMsg('qb-msg', 'No questions found in that file. Use the Excel template.', 'error');
    const ops = [], added = [];
    docs.forEach(d => { const ref = db.collection('questionBank').doc(); ops.push(b => b.set(ref, d)); added.push({ id: ref.id, ...d }); });
    await writeInBatches(ops);
    bank = [...added, ...bank];
    logChange('Bank questions imported', `${course}: ${docs.length} question(s) from ${file.name}`);
    setMsg('qb-msg', `Imported ${docs.length} question(s) into ${course}.`, 'success');
    fillTopics(); render();
  } catch (err) { setMsg('qb-msg', 'Could not import: ' + err.message, 'error'); }
}

/* ---------------- random pick ---------------- */
function openRandom() {
  const list = shown(), c = d => list.filter(q => q.difficulty === d).length;
  document.getElementById('rd-avail').textContent = `Available with your filters: ${c('easy')} easy, ${c('medium')} medium, ${c('hard')} hard.`;
  setMsg('rd-msg', '');
  openModal('qb-rand-modal');
}
function pickRandom() {
  const list = shown().filter(q => !selected.has(q.id));
  const want = { easy: Number(document.getElementById('rd-easy').value) || 0, medium: Number(document.getElementById('rd-medium').value) || 0, hard: Number(document.getElementById('rd-hard').value) || 0 };
  const short = Object.entries(want).filter(([d, n]) => list.filter(q => q.difficulty === d).length < n).map(([d]) => d);
  if (short.length) return setMsg('rd-msg', `Not enough ${short.join(' / ')} questions (not counting ones already selected).`, 'error');
  Object.entries(want).forEach(([d, n]) => shuffled(list.filter(q => q.difficulty === d)).slice(0, n).forEach(q => selected.add(q.id)));
  closeModal('qb-rand-modal'); render();
}

/* ---------------- make quiz / paper ---------------- */
function openMake(mode) {
  makeMode = mode;
  const qs = selQs(); if (!qs.length) return;
  const codes = [...new Set(qs.map(q => q.courseCode))];
  document.getElementById('qb-make-title').textContent = mode === 'quiz' ? 'Make an online quiz' : 'Printable paper';
  document.getElementById('mk-title').value = mode === 'quiz' ? 'Quiz' : 'Quiz';
  if (codes.length === 1) document.getElementById('mk-course').value = codes[0];
  document.getElementById('mk-date').value = localToday();
  document.getElementById('mk-time-wrap').classList.toggle('hidden', mode === 'quiz');
  document.getElementById('mk-instr-wrap').classList.toggle('hidden', mode === 'quiz');
  document.getElementById('mk-key-wrap').classList.toggle('hidden', mode === 'quiz');
  document.getElementById('mk-count-wrap').classList.toggle('hidden', mode !== 'quiz');
  document.getElementById('mk-go').textContent = mode === 'quiz' ? 'Create quiz' : 'Make paper';
  const longs = qs.filter(q => q.type === 'long').length;
  setMsg('mk-msg', mode === 'quiz' && longs ? `${longs} long/essay question(s) cannot be marked automatically and will be left out of the online quiz.` : (codes.length > 1 ? 'The selected questions come from more than one course.' : ''), 'info');
  openModal('qb-make-modal');
}
async function makeQuiz() {
  const qs = selQs().filter(q => q.type !== 'long');
  const title = document.getElementById('mk-title').value.trim(), courseCode = document.getElementById('mk-course').value, dueDate = document.getElementById('mk-date').value;
  if (!qs.length) return setMsg('mk-msg', 'Select at least one question that is not long/essay.', 'error');
  if (!title || !courseCode || !dueDate) return setMsg('mk-msg', 'Title, course and date are required.', 'error');
  const ordered = document.getElementById('mk-shuffle').checked ? shuffled(qs) : qs;
  const questions = [], answers = {};
  ordered.forEach(q => { const id = uid(); questions.push({ id, type: q.type, text: q.text, options: q.options || [], marks: Number(q.marks) }); answers[id] = q.key; });
  const total = round(questions.reduce((a, q) => a + q.marks, 0), 2);
  const qd = settings.quiz || {};
  const online = { enabled: true, status: 'draft', durationMin: Math.round(qd.defaultDuration) || 20, negativeMark: Number(qd.negativeMark) || 0,
    shuffleQuestions: !!qd.shuffleQuestions, shuffleOptions: !!qd.shuffleOptions, showAnswers: !!qd.showAnswers, published: false, questionCount: questions.length };
  const btn = document.getElementById('mk-go'); btn.disabled = true;
  try {
    const ref = db.collection('gradeItems').doc();
    const now = new Date().toISOString();
    const b = db.batch();
    b.set(ref, { type: 'quiz', title, courseCode, dueDate, totalMarks: total, countInGrade: document.getElementById('mk-count').checked, assignTo: 'all', description: '', createdAt: now, online });
    b.set(db.collection('quizPapers').doc(ref.id), { questions, updatedAt: now });
    b.set(db.collection('quizKeys').doc(ref.id), { answers });
    await b.commit();
    logChange('Online quiz made from the question bank', `${courseCode} · ${title} · ${questions.length} questions, ${total} marks`);
    location.href = 'quiz-builder.html?item=' + encodeURIComponent(ref.id);
  } catch (e) { setMsg('mk-msg', 'Could not create: ' + e.message, 'error'); btn.disabled = false; }
}
function makePaper() {
  const qs = selQs(); if (!qs.length) return;
  const title = document.getElementById('mk-title').value.trim() || 'Question Paper';
  const course = courses.find(c => c.id === document.getElementById('mk-course').value) || {};
  const ordered = document.getElementById('mk-shuffle').checked ? shuffled(qs) : qs;
  const total = round(ordered.reduce((a, q) => a + Number(q.marks || 0), 0), 2);
  const time = document.getElementById('mk-time').value.trim(), instr = document.getElementById('mk-instr').value.trim();
  const qHTML = (q, i) => {
    const m = `<span class="pp-marks">[${h(q.marks)}]</span>`;
    if (q.type === 'mcq' || q.type === 'multi') return `<li>${m}${h(q.text)}${q.type === 'multi' ? ' <i>(choose all that apply)</i>' : ''}<ol class="pp-opts">${(q.options || []).map((o, k) => `<li>(${LETTERS[k].toLowerCase()}) ${h(o)}</li>`).join('')}</ol></li>`;
    if (q.type === 'tf') return `<li>${m}${h(q.text)} <b>True / False</b></li>`;
    const lines = q.type === 'long' ? Math.min(16, 4 + Math.round(Number(q.marks || 1) * 1.5)) : 2;
    return `<li>${m}${h(q.text)}${Array.from({ length: lines }, () => '<div class="pp-lines"></div>').join('')}</li>`;
  };
  const keyHTML = (q, i) => q.type === 'long' ? `<li>${q.guide ? h(q.guide) : '<i>Marked by the teacher.</i>'}</li>` : `<li>${h(q.type === 'short' ? (q.key || []).join(' / ') : keyText(q, q.key))}</li>`;
  const meta = [course.id ? `${course.id} — ${course.title || ''}` : '', `Total marks: ${total}`, time ? `Time: ${time}` : ''].filter(Boolean).join(' · ');
  document.getElementById('qb-paper-out').innerHTML = `${brandHeaderHTML(settings, title, meta)}
    <div class="pp-info"><span>Name:</span><span>Roll No.:</span><span>Date:</span></div>
    ${instr ? `<p><b>Instructions:</b> ${h(instr)}</p>` : ''}
    <ol class="pp-q">${ordered.map(qHTML).join('')}</ol>
    ${document.getElementById('mk-key').checked ? `<div class="pp-key">${brandHeaderHTML(settings, title + ' — Answer key', meta)}<ol>${ordered.map(keyHTML).join('')}</ol></div>` : ''}
    <div class="gap-row no-print" style="margin-top:16px;"><button class="btn btn-primary-sm" id="pp-print">Print / Save PDF</button><button class="btn btn-outline" id="pp-close">Close preview</button></div>`;
  document.getElementById('pp-print').addEventListener('click', () => window.print());
  document.getElementById('pp-close').addEventListener('click', () => { document.getElementById('qb-paper-out').innerHTML = ''; });
  closeModal('qb-make-modal');
  logChange('Paper made from the question bank', `${course.id || ''} · ${title} · ${ordered.length} questions, ${total} marks`);
  document.getElementById('qb-paper-out').scrollIntoView({ behavior: 'smooth' });
}
