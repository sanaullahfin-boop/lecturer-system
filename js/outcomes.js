// ==========================================================================
// OUTCOMES & ATTAINMENT (OBE) — CLOs per course, assessment → CLO mapping,
// attainment report (students × CLOs, class summary, PLO roll-up), Excel, print.
// CLOs live in courses/{code}.clos; the mapping in gradeItems/{id}.clos.
// ==========================================================================

let settings, courses = [], students = [], course = null, clos = [], items = [], marks = [], lastReport = null;

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses, students } = await loadCoursesAndStudents());
  fillCourses();
  document.getElementById('ob-course').addEventListener('change', () => loadCourse());
  document.getElementById('ob-course-all').addEventListener('change', fillCourses);
  document.querySelectorAll('.tabs .tab-btn').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.getElementById('clo-add').addEventListener('click', () => { readCloRows(); clos.push(newClo()); renderClos(); focusLast(); });
  document.getElementById('clo-save').addEventListener('click', saveClos);
  document.getElementById('map-save').addEventListener('click', saveMapping);
  document.getElementById('ob-excel').addEventListener('click', exportExcel);
  document.getElementById('ob-print').addEventListener('click', () => window.print());
  await loadCourse();
});

function fillCourses() {
  const all = document.getElementById('ob-course-all').checked;
  const sel = document.getElementById('ob-course'), prev = sel.value || new URLSearchParams(location.search).get('course');
  const list = courses.filter(c => all || inActiveTerm(c, settings));
  sel.innerHTML = list.length ? courseOptionsHtml(list) : '<option value="">No courses yet — add one on the Courses page</option>';
  if (prev && list.some(c => c.id === prev)) sel.value = prev;
}

function showTab(tab) {
  document.querySelectorAll('.tabs .tab-btn').forEach(x => x.classList.toggle('active', x.dataset.tab === tab));
  ['clos', 'map', 'report'].forEach(t => document.getElementById('tab-' + t).classList.toggle('hidden', t !== tab));
  if (tab === 'map') { readCloRows(); renderMap(); }
  if (tab === 'report') renderReport();
}

function newClo() { return { id: 'clo_' + uid(), code: 'CLO' + (clos.length + 1), text: '', level: '', plo: '' }; }

async function loadCourse() {
  const code = document.getElementById('ob-course').value;
  course = courses.find(c => c.id === code) || null;
  if (!course) { clos = []; items = []; marks = []; renderClos(); return; }
  clos = (course.clos || []).map(c => ({ ...c }));
  const o = obeFor(course);
  document.getElementById('ob-threshold').value = o.threshold;
  document.getElementById('ob-target').value = o.target;
  renderClos();
  try {
    const [iSnap, mSnap] = await Promise.all([
      db.collection('gradeItems').where('courseCode', '==', code).get(),
      db.collection('gradeMarks').where('courseCode', '==', code).get()
    ]);
    items = iSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(it => Number(it.totalMarks) > 0)
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || String(a.title).localeCompare(String(b.title)));
    marks = mSnap.docs.map(d => d.data());
  } catch (e) { items = []; marks = []; toast('Could not load assessments: ' + e.message, 'error'); }
  const active = document.querySelector('.tabs .tab-btn.active').dataset.tab;
  if (active !== 'clos') showTab(active);
}

/* ---------------- 1. CLOs ---------------- */
function renderClos() {
  const body = document.getElementById('clo-body');
  if (!course) { body.innerHTML = `<tr><td colspan="5"><div class="empty-state">Choose a course.</div></td></tr>`; return; }
  if (!clos.length) { body.innerHTML = `<tr><td colspan="5"><div class="empty-state">No CLOs yet — click <b>+ Add CLO</b>. Most courses have 3–6.</div></td></tr>`; return; }
  body.innerHTML = clos.map((c, i) => `<tr data-i="${i}">
    <td><input type="text" class="clo-code" value="${h(c.code)}" maxlength="12" aria-label="CLO number"></td>
    <td><textarea class="clo-text" rows="2" maxlength="400" aria-label="CLO statement" placeholder="e.g. Apply time-value-of-money techniques to value bonds and shares">${h(c.text)}</textarea></td>
    <td><select class="clo-level" aria-label="Bloom's level">${BLOOM_LEVELS.map(l => `<option value="${l}"${l === (c.level || '') ? ' selected' : ''}>${l || '—'}</option>`).join('')}</select></td>
    <td><input type="text" class="clo-plo" value="${h(c.plo || '')}" maxlength="12" aria-label="PLO" placeholder="PLO1"></td>
    <td><button class="icon-btn danger clo-del" title="Remove this CLO" aria-label="Remove this CLO">✕</button></td></tr>`).join('');
  body.querySelectorAll('.clo-del').forEach(b => b.addEventListener('click', () => {
    readCloRows();
    const i = Number(b.closest('tr').dataset.i);
    const used = items.filter(it => (it.clos || []).includes(clos[i].id)).length;
    if (used && !confirm(`${clos[i].code} is ticked on ${used} assessment(s). Remove it? (Marks are not touched.)`)) return;
    clos.splice(i, 1); renderClos();
  }));
}
function focusLast() { const t = document.querySelectorAll('#clo-body .clo-text'); if (t.length) t[t.length - 1].focus(); }
function readCloRows() {
  document.querySelectorAll('#clo-body tr[data-i]').forEach(tr => {
    const c = clos[Number(tr.dataset.i)]; if (!c) return;
    c.code = tr.querySelector('.clo-code').value.trim().toUpperCase();
    c.text = tr.querySelector('.clo-text').value.trim();
    c.level = tr.querySelector('.clo-level').value;
    c.plo = tr.querySelector('.clo-plo').value.trim().toUpperCase();
  });
}
async function saveClos() {
  if (!course) return;
  readCloRows();
  const codes = clos.map(c => c.code);
  if (clos.some(c => !c.code || !c.text)) return setMsg('clo-msg', 'Every CLO needs a number (e.g. CLO1) and a statement.', 'error');
  if (new Set(codes).size !== codes.length) return setMsg('clo-msg', 'Two CLOs have the same number — please make each one different.', 'error');
  const th = Number(document.getElementById('ob-threshold').value), tg = Number(document.getElementById('ob-target').value);
  if (!(th >= 0 && th <= 100) || !(tg >= 0 && tg <= 100) || document.getElementById('ob-threshold').value === '' || document.getElementById('ob-target').value === '')
    return setMsg('clo-msg', 'The two percentages must be between 0 and 100.', 'error');
  const btn = document.getElementById('clo-save'); btn.disabled = true;
  try {
    const data = { clos: clos.map(c => ({ id: c.id, code: c.code, text: c.text, level: c.level || '', plo: c.plo || '' })), obe: { threshold: th, target: tg } };
    await commitSmart(db.collection('courses').doc(course.id).update(data));
    Object.assign(course, data);
    logChange('CLOs saved', `${course.id}: ${clos.length} CLO(s), attain at ${th}%, target ${tg}%`, clos.map(c => `${c.code}: ${c.text}`));
    setMsg('clo-msg', `Saved ${clos.length} CLO(s). Next: tab 2, tick which assessment tests which CLO.`, 'success');
  } catch (e) { setMsg('clo-msg', 'Could not save: ' + e.message, 'error'); }
  finally { btn.disabled = false; }
}

/* ---------------- 2. Mapping ---------------- */
function renderMap() {
  const wrap = document.getElementById('map-wrap');
  const saved = (course && course.clos) || [];
  if (!course) { wrap.innerHTML = '<div class="empty-state">Choose a course.</div>'; return; }
  if (!saved.length) { wrap.innerHTML = '<div class="empty-state">Save the CLOs first (tab 1).</div>'; return; }
  if (!items.length) { wrap.innerHTML = '<div class="empty-state">No assessments with marks yet. Add quizzes, assignments or exams for this course first.</div>'; return; }
  wrap.innerHTML = `<table class="data-table compact"><thead><tr><th>Assessment</th><th>Type</th><th>Date</th><th class="r">Marks</th>
    ${saved.map(c => `<th class="c" title="${h(c.text)}">${h(c.code)}</th>`).join('')}</tr></thead><tbody>
    ${items.map(it => `<tr data-id="${h(it.id)}"><td>${h(it.title || '')}${it.countInGrade === false ? ' <span class="badge neutral">not in grade</span>' : ''}</td>
      <td>${h(TYPE_LABEL[it.type] || it.type || '')}</td><td class="mono">${it.dueDate ? h(fmtDate(it.dueDate)) : '—'}</td><td class="r num">${h(it.totalMarks)}</td>
      ${saved.map(c => `<td class="c"><input type="checkbox" data-clo="${h(c.id)}" aria-label="${h((it.title || '') + ' tests ' + c.code)}"${(it.clos || []).includes(c.id) ? ' checked' : ''}></td>`).join('')}</tr>`).join('')}
    </tbody></table>`;
}
async function saveMapping() {
  if (!course) return;
  const valid = new Set(((course && course.clos) || []).map(c => c.id));
  const ops = [], changes = [];
  document.querySelectorAll('#map-wrap tr[data-id]').forEach(tr => {
    const it = items.find(x => x.id === tr.dataset.id); if (!it) return;
    const now = [...tr.querySelectorAll('input[data-clo]:checked')].map(x => x.dataset.clo).filter(id => valid.has(id));
    const before = (it.clos || []).filter(id => valid.has(id));
    if (now.slice().sort().join() === before.slice().sort().join() && (it.clos || []).length === before.length) return;
    ops.push(b => b.update(db.collection('gradeItems').doc(it.id), { clos: now }));
    it.clos = now;
    changes.push(`${it.title}: ${now.map(id => (course.clos.find(c => c.id === id) || {}).code).join(', ') || 'none'}`);
  });
  if (!ops.length) return setMsg('map-msg', 'Nothing changed.', 'info');
  const btn = document.getElementById('map-save'); btn.disabled = true;
  try {
    await writeInBatches(ops);
    logChange('CLO mapping saved', `${course.id}: ${ops.length} assessment(s) updated`, changes);
    setMsg('map-msg', `Saved (${ops.length} assessment${ops.length === 1 ? '' : 's'} updated). See tab 3 for the results.`, 'success');
  } catch (e) { setMsg('map-msg', 'Could not save: ' + e.message, 'error'); }
  finally { btn.disabled = false; }
}

/* ---------------- 3. Report ---------------- */
function computeNow() {
  const o = obeFor(course);
  const roster = rosterForCourse(students, course.id);
  return computeAttainment({ clos: course.clos || [], items, marks, roster, threshold: o.threshold, target: o.target, blankZero: settings.grading.blankMarks === 'zero', today: localToday() });
}
function renderReport() {
  const out = document.getElementById('ob-report');
  if (!course) { out.innerHTML = '<div class="empty-state">Choose a course.</div>'; return; }
  if (!(course.clos || []).length) { out.innerHTML = '<div class="empty-state">No CLOs yet. Start with tab 1.</div>'; lastReport = null; return; }
  lastReport = computeNow();
  document.getElementById('ob-print-head').innerHTML = brandHeaderHTML(settings, 'CLO Attainment Report', `${course.id} — ${course.title || ''}${course.term ? ' · ' + course.term : ''}`);
  document.getElementById('ob-print-sign').innerHTML = brandSignHTML(settings);
  out.innerHTML = attainmentHTML(lastReport);
}

function exportExcel() {
  if (!course) return;
  if (!lastReport) renderReport();
  if (!lastReport) return toast('Add CLOs first.', 'error');
  const r = lastReport;
  const summary = r.clos.map(x => ({ CLO: x.code, Statement: x.text, Level: x.level || '', PLO: x.plo || '', Assessments: x.items.length, Assessed: x.assessed,
    'Class average %': x.avg ?? '', 'Students attaining': x.attained, 'Attaining %': x.attainPct ?? '', Result: OBE_STATUS[x.status][0] }));
  const perStudent = r.students.map(s => {
    const row = { 'Roll Number': s.roll, Name: s.name };
    r.clos.forEach(x => { row[x.code + ' %'] = s.clo[x.id].pct ?? ''; });
    row['CLOs attained'] = s.attainedCount; row['CLOs assessed'] = s.assessedCount;
    return row;
  });
  const mapping = items.map(it => {
    const row = { Assessment: it.title || '', Type: TYPE_LABEL[it.type] || it.type || '', Date: it.dueDate || '', Marks: Number(it.totalMarks) };
    (course.clos || []).forEach(c => { row[c.code] = (it.clos || []).includes(c.id) ? '✓' : ''; });
    return row;
  });
  const sheets = { 'CLO Summary': summary, 'Students x CLOs': perStudent, 'Mapping': mapping };
  if (r.plos.length) sheets['PLO'] = r.plos.map(p => ({ PLO: p.plo, CLOs: p.clos.join(', '), 'Attainment %': p.attainPct ?? '', Result: OBE_STATUS[p.status][0] }));
  sheets['Notes'] = { aoa: [['Course', `${course.id} — ${course.title || ''}`], ['Term', course.term || ''], ['A student attains a CLO at', r.threshold + '%'], ['The class achieves a CLO when', r.target + '% of assessed students attain it'],
    ['CLO score', 'Marks obtained ÷ marks available on every assessment ticked for that CLO'], ['Made', new Date().toLocaleString()]] };
  downloadWorkbook(sheets, `CLO-attainment-${course.id}.xlsx`);
}
