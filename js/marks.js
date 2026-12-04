// ==========================================================================
// EXAMS & GRADEBOOK — weighted gradebook driven by Settings rules, plus
// Internal Exams (shared grade-items module).
// ==========================================================================

const examItems = GradeItems({
  types: [{ type: 'exam', label: 'Internal Exam', plural: 'Internal Exams', add: '+ New Internal Exam', dateLabel: 'Date *' }],
  examTitle: true,
  updateSubtitle: false
});
document.getElementById('page-sub').textContent = 'Weighted totals, letter grades and internal exams';

let settings, courses = [], students = [];
let gbData = null, gbRows = [], gbCourse = '', gbCats = [];
const params = new URLSearchParams(location.search);

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses, students } = await loadCoursesAndStudents());
  document.getElementById('gb-course').insertAdjacentHTML('beforeend', courseOptionsHtml(courses, { settings, activeOnly: false }));
  document.getElementById('gb-pct').checked = settings.grading.gradebookView === 'percent';
  await examItems.init(settings, courses, students);
  const want = params.get('course');
  if (want) { document.getElementById('gb-course').value = want; loadWeights(); runGradebook(); }
  else loadWeights();
});

/* ---------------- Tabs ---------------- */

document.querySelectorAll('.tabs > .tab-btn[data-tab]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs > .tab-btn[data-tab]').forEach(x => x.classList.toggle('active', x === b));
  ['gradebook', 'exams'].forEach(t => document.getElementById('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab));
}));

/* ---------------- Marks for this course (v5.1: any total) ---------------- */

function loadWeights() {
  const code = document.getElementById('gb-course').value;
  const course = courses.find(c => c.id === code);
  const w = weightsFor(course, settings);
  const cats = gradeCategories(settings);
  document.getElementById('course-weights').innerHTML = cats.filter(c => c.counted).map(c =>
    `<div class="field"><label for="w-${h(c.key)}">${h(c.label)}</label><input type="number" id="w-${h(c.key)}" data-w="${h(c.key)}" min="0" step="any" value="${Number(w[c.key]) || 0}"></div>`).join('');
  document.querySelectorAll('#course-weights [data-w]').forEach(i => i.addEventListener('input', updateWeightSum));
  const off = cats.filter(c => !c.counted && Number(w[c.key]) > 0);
  document.getElementById('w-off').textContent = off.length ? 'Not counted: ' + off.map(c => `${c.label} (${w[c.key]})`).join(', ') : '';
  updateWeightSum();
}
function readWeights() {
  const w = {};
  document.querySelectorAll('#course-weights [data-w]').forEach(i => { w[i.dataset.w] = Number(i.value) || 0; });
  return w;
}
function weightProblem(w) {
  if (Object.values(w).some(v => v < 0)) return 'Marks cannot be negative.';
  if (!(Object.values(w).reduce((a, b) => a + b, 0) > 0)) return 'Give at least one category some marks.';
  return '';
}
function updateWeightSum() {
  const sum = round(Object.values(readWeights()).reduce((a, b) => a + (b > 0 ? b : 0), 0), 2);
  const el = document.getElementById('w-sum');
  el.textContent = sum;
  el.style.color = sum > 0 ? 'var(--success)' : 'var(--danger)';
  if (gbData) recompute();
}

document.getElementById('gb-course').addEventListener('change', () => {
  gbData = null;
  loadWeights();
  document.getElementById('gb-summary').classList.add('hidden');
  document.getElementById('gb-body').innerHTML = `<tr><td colspan="8"><div class="empty-state">Click "Run Gradebook".</div></td></tr>`;
});

document.getElementById('btn-save-weights').addEventListener('click', async () => {
  const code = document.getElementById('gb-course').value;
  if (!code) { setMsg('weights-msg', 'Pick a course first.', 'error'); return; }
  const c = courses.find(x => x.id === code);
  const w = { ...((c && c.gradeWeights) || {}), ...readWeights() };   // keeps marks of switched-off categories
  const err = weightProblem(readWeights());
  if (err) { setMsg('weights-msg', err, 'error'); return; }
  try {
    await commitSmart(db.collection('courses').doc(code).update({ gradeWeights: w }));
    if (c) c.gradeWeights = w;
    const total = round(Object.values(readWeights()).reduce((a, b) => a + b, 0), 2);
    setMsg('weights-msg', `Saved for ${code} — total ${total} marks.`, 'info');
    logChange('Course marks changed', `${code}: ` + gradeCategories(settings).filter(x => x.counted && w[x.key] > 0).map(x => `${x.label} ${w[x.key]}`).join(' · ') + ` = ${total}`);
    if (gbData) recompute();
  } catch (e) { setMsg('weights-msg', 'Could not save: ' + e.message, 'error'); }
});

document.getElementById('btn-default-weights').addEventListener('click', async () => {
  const code = document.getElementById('gb-course').value;
  if (code) {
    try {
      await commitSmart(db.collection('courses').doc(code).update({ gradeWeights: firebase.firestore.FieldValue.delete() }));
      const c = courses.find(x => x.id === code); if (c) delete c.gradeWeights;
      setMsg('weights-msg', 'Using the default marks from Settings.', 'info');
      logChange('Course marks reset to default', code);
    } catch (e) { setMsg('weights-msg', 'Could not reset: ' + e.message, 'error'); return; }
  }
  loadWeights();
});

/* ---------------- Gradebook ---------------- */

document.getElementById('btn-run-gb').addEventListener('click', runGradebook);

async function runGradebook() {
  const code = document.getElementById('gb-course').value;
  const body = document.getElementById('gb-body');
  if (!code) { body.innerHTML = `<tr><td colspan="8"><div class="empty-state">Select a course first.</div></td></tr>`; return; }
  body.innerHTML = `<tr><td colspan="8"><div class="empty-state"><span class="loading-dot"></span> Crunching the gradebook…</div></td></tr>`;
  try {
    gbCourse = code;
    gbData = await loadCourseGradeData(code);
    recompute();
  } catch (e) {
    body.innerHTML = `<tr><td colspan="8"><div class="empty-state">Could not run: ${h(e.message)}</div></td></tr>`;
  }
}

/** The course with the marks typed in the boxes (previewed before saving). */
function previewCourse() {
  const course = { ...(courses.find(c => c.id === gbCourse) || { id: gbCourse }) };
  const typed = readWeights();
  if (!weightProblem(typed)) course.gradeWeights = { ...(course.gradeWeights || {}), ...typed };
  return course;
}

function recompute() {
  const course = previewCourse();
  const roster = rosterForCourse(students, gbCourse, { includeInactive: document.getElementById('gb-inactive').checked });
  gbCats = countedCategories(course, settings);
  gbRows = computeGradebook({
    course, roster, ...gbData, settings,
    from: document.getElementById('gb-from').value, to: document.getElementById('gb-to').value
  }).sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || a.roll.localeCompare(b.roll));
  renderGradebook(course);
}
document.getElementById('gb-pct').addEventListener('change', () => { if (gbData) recompute(); });

function catCell(r, c, pctView) {
  const v = pctView ? r.comps[c.key] : r.compMarks[c.key];
  const ov = r.overridden[c.key] ? ' <span class="ov-mark" title="Set by hand">✎</span>' : '';
  if (v === null || v === undefined) return `<td class="r muted" title="Nothing marked yet">—${ov}</td>`;
  const extra = c.key === 'attendance' && !r.overridden.attendance ? ` · attendance ${fmtPct(r.attPct)}` : '';
  return `<td class="r num${c.key === 'attendance' && r.attWarn ? ' cell-A' : ''}" title="${h(c.label)}: ${round(r.compMarks[c.key], 2) ?? '—'} of ${c.weight} marks (${fmtPct(r.comps[c.key])})${extra}">${round(v, 1)}${pctView ? '%' : ''}${ov}</td>`;
}

function renderGradebook(course) {
  const body = document.getElementById('gb-body');
  const pctView = document.getElementById('gb-pct').checked;
  const full = courseFullTotal(course, settings);
  const rescale = settings.grading.missingComponent !== 'zero';
  document.getElementById('gb-head').innerHTML = `<tr><th>Roll No.</th><th>Name</th>
    ${gbCats.map(c => `<th class="r" title="${h(c.label)} — ${c.weight} marks">${h(c.label)}<br><span class="muted small">${pctView ? '%' : '/ ' + c.weight}</span></th>`).join('')}
    ${rescale ? '<th class="r" title="Marks earned out of the marks assessed so far">Assessed<br><span class="muted small">so far</span></th>' : ''}
    <th>Bonus</th><th>Neg.</th><th class="r">Total<br><span class="muted small">/ ${full}</span></th><th class="r">%</th><th>Grade</th><th class="no-print"></th><th class="no-print"></th></tr>`;
  const cols = 9 + gbCats.length + (rescale ? 1 : 0);
  if (!gbCats.length) {
    body.innerHTML = `<tr><td colspan="${cols}"><div class="empty-state">No category counts for this course yet — give at least one category some marks above.</div></td></tr>`;
    document.getElementById('gb-summary').classList.add('hidden');
    return;
  }
  if (!gbRows.length) {
    body.innerHTML = `<tr><td colspan="${cols}"><div class="empty-state">No students enrolled in this course.</div></td></tr>`;
    document.getElementById('gb-summary').classList.add('hidden');
    return;
  }
  const threshold = Number(settings.attendance.warningThreshold);
  body.innerHTML = gbRows.map(r => {
    const msg = fillTemplate(settings.whatsapp.resultTemplate, {
      name: r.name, roll: r.roll, course: `${course.id} ${course.title || ''}`.trim(), total: r.total ?? '—', marks: marksText(r), outOf: r.fullTotal,
      grade: r.grade, teacher: settings.institution.teacher, pct: r.attPct, threshold
    });
    return `<tr class="${r.total !== null && !r.passed ? 'fail' : ''}">
      <td class="mono"><a href="student-profile.html?roll=${encodeURIComponent(r.roll)}">${h(r.roll)}</a></td>
      <td>${h(r.name)}</td>
      ${gbCats.map(c => catCell(r, c, pctView)).join('')}
      ${rescale ? `<td class="r num muted">${r.possible ? `${r.earned} / ${r.possible}` : '—'}</td>` : ''}
      <td><input type="number" class="adj-input" data-roll="${h(r.roll)}" data-field="bonus" value="${r.bonus}" step="any" aria-label="Bonus marks for ${h(r.name)}"></td>
      <td><input type="number" class="adj-input" data-roll="${h(r.roll)}" data-field="negative" value="${r.negative}" step="any" aria-label="Negative marks for ${h(r.name)}"></td>
      <td class="r num" style="font-weight:700;">${r.totalMarks === null ? '—' : r.totalMarks}</td>
      <td class="r num">${r.total === null ? '—' : r.total + '%'}</td>
      <td><span class="grade-pill">${h(r.grade)}</span></td>
      <td class="no-print"><button type="button" class="icon-btn ov-btn" data-roll="${h(r.roll)}" title="Set ${h(r.name)}'s category marks by hand" aria-label="Set marks by hand for ${h(r.name)}">✎</button></td>
      <td class="no-print">${waButtonHTML(r.phone, msg, settings, 'Send')}</td>
    </tr>`;
  }).join('');
  body.querySelectorAll('.adj-input').forEach(i => i.addEventListener('change', () => saveAdjustment(i.dataset.roll)));
  body.querySelectorAll('.ov-btn').forEach(b => b.addEventListener('click', () => openOverride(b.dataset.roll)));

  // Summary
  const totals = gbRows.map(r => r.total).filter(t => t !== null);
  document.getElementById('gb-summary').classList.toggle('hidden', !totals.length);
  if (totals.length) {
    const marksOf = p => round(p * full / 100, 1);
    const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
    const passed = gbRows.filter(r => r.passed).length;
    const atWarn = gbRows.filter(r => r.attWarn).length;
    const off = gradeCategories(settings).filter(c => !c.counted && Number(weightsFor(course, settings)[c.key]) > 0);
    document.getElementById('gb-kpis').innerHTML = `
      <span>Students <b>${gbRows.length}</b></span><span>Class average <b>${marksOf(avg)} / ${full}</b> (${round(avg, 1)}%)</span>
      <span>Highest <b>${marksOf(Math.max(...totals))}</b></span><span>Lowest <b>${marksOf(Math.min(...totals))}</b></span>
      <span>Passing (≥${settings.grading.passMark}% = ${marksOf(Number(settings.grading.passMark))} marks) <b>${passed}</b></span><span>Attendance below ${threshold}% <b>${atWarn}</b></span>
      <span class="muted" style="width:100%;">${gbCats.map(c => `${h(c.label)} ${c.weight}`).join(' + ')} = ${full} marks${off.length ? ' · not counted: ' + off.map(c => `${h(c.label)} ${weightsFor(course, settings)[c.key]}`).join(', ') : ''}
        · Nothing marked yet: ${rescale ? 'left out until marked' : 'counts as 0'}</span>`;
    const scale = [...settings.grading.scale].sort((a, b) => b.min - a.min);
    const counts = scale.map(s => gbRows.filter(r => r.total !== null && r.grade === s.grade).length);
    document.getElementById('gb-dist').innerHTML = columnChartSVG({
      labels: scale.map(s => s.grade), values: counts,
      colors: scale.map(s => Number(s.gp) === 0 ? 'var(--danger)' : 'var(--brass)'), height: 180
    });
  }
}

async function saveAdjustment(roll) {
  const bonus = Number(document.querySelector(`.adj-input[data-roll="${CSS.escape(roll)}"][data-field="bonus"]`).value) || 0;
  const negative = Number(document.querySelector(`.adj-input[data-roll="${CSS.escape(roll)}"][data-field="negative"]`).value) || 0;
  try {
    // merge: keeps marks set by hand
    await commitSmart(db.collection('gradebookAdjustments').doc(sanitizeId(`${gbCourse}__${roll}`))
      .set({ courseCode: gbCourse, rollNumber: roll, bonusMarks: bonus, negativeMarks: negative }, { merge: true }));
    gbData.adjustments[roll] = { ...(gbData.adjustments[roll] || {}), courseCode: gbCourse, rollNumber: roll, bonusMarks: bonus, negativeMarks: negative };
    recompute();
    toast(`Saved for ${roll}.`, 'ok');
    logChange('Bonus / negative changed', `${gbCourse} · ${roll}: bonus ${bonus}, negative ${negative} (marks)`);
  } catch (e) { toast('Could not save: ' + e.message, 'error'); }
}

/* ---------------- Marks set by hand (v5.1) ---------------- */
let ovRoll = null;
wireModal('ov-modal', ['ov-cancel']);
function openOverride(roll) {
  const r = gbRows.find(x => x.roll === roll); if (!r) return;
  ovRoll = roll;
  const course = previewCourse();
  // what the app would calculate without any hand-set marks
  const calc = computeGradebook({ course, roster: [r.student], ...gbData, adjustments: { [roll]: { ...(gbData.adjustments[roll] || {}), overrides: {} } }, settings,
    from: document.getElementById('gb-from').value, to: document.getElementById('gb-to').value })[0];
  const ov = (gbData.adjustments[roll] || {}).overrides || {};
  document.getElementById('ov-sub').textContent = `${r.name} (${r.roll}) · ${course.id}`;
  document.getElementById('ov-body').innerHTML = gbCats.map(c => `<tr><td>${h(c.label)} <span class="muted small">/ ${c.weight}</span></td>
    <td class="r num">${calc.compMarks[c.key] === null || calc.compMarks[c.key] === undefined ? '—' : calc.compMarks[c.key]}</td>
    <td class="r"><input type="number" class="ov-in" data-k="${h(c.key)}" data-max="${c.weight}" min="0" max="${c.weight}" step="any" style="max-width:100px;" value="${ov[c.key] ?? ''}" aria-label="${h(c.label)} marks for ${h(r.name)}"></td></tr>`).join('');
  setMsg('ov-msg', '');
  openModal('ov-modal');
}
document.getElementById('ov-clear').addEventListener('click', () => document.querySelectorAll('#ov-body .ov-in').forEach(i => { i.value = ''; }));
document.getElementById('ov-save').addEventListener('click', async () => {
  const roll = ovRoll; if (!roll) return;
  const keep = { ...(((gbData.adjustments[roll] || {}).overrides) || {}) };
  let bad = '';
  document.querySelectorAll('#ov-body .ov-in').forEach(i => {
    const k = i.dataset.k, max = Number(i.dataset.max), v = i.value.trim();
    if (v === '') { delete keep[k]; return; }
    const n = Number(v);
    if (isNaN(n) || n < 0 || n > max) bad = bad || `Marks for ${categoryLabel(settings, k)} must be between 0 and ${max}.`;
    else keep[k] = n;
  });
  if (bad) return setMsg('ov-msg', bad, 'error');
  try {
    // set + merge with the whole map, so cleared categories really disappear
    const ref = db.collection('gradebookAdjustments').doc(sanitizeId(`${gbCourse}__${roll}`));
    const prev = gbData.adjustments[roll] || {};
    await commitSmart(ref.set({ courseCode: gbCourse, rollNumber: roll, bonusMarks: Number(prev.bonusMarks || 0), negativeMarks: Number(prev.negativeMarks || 0), overrides: keep }));
    gbData.adjustments[roll] = { ...prev, courseCode: gbCourse, rollNumber: roll, overrides: keep };
    closeModal('ov-modal');
    recompute();
    logChange('Marks set by hand', `${gbCourse} · ${roll}`, Object.entries(keep).map(([k, v]) => `${categoryLabel(settings, k)}: ${v}`));
    toast(Object.keys(keep).length ? `Marks set by hand for ${roll}.` : `Back to calculated marks for ${roll}.`, 'ok');
  } catch (e) { setMsg('ov-msg', 'Could not save: ' + e.message, 'error'); }
});

['gb-from', 'gb-to', 'gb-inactive'].forEach(id => document.getElementById(id).addEventListener('change', () => { if (gbData) recompute(); }));

document.getElementById('btn-export-gb').addEventListener('click', () => {
  if (!gbRows.length) { toast('Run the gradebook first.'); return; }
  const course = previewCourse();
  const full = courseFullTotal(course, settings);
  downloadWorkbook({
    Gradebook: gbRows.map(r => {
      const row = { 'Roll Number': r.roll, 'Name': r.name };
      gbCats.forEach(c => {
        row[`${c.label} (/${c.weight})`] = r.compMarks[c.key] ?? '';
        if (c.key === 'attendance') row['Attendance %'] = r.attPct ?? '';
      });
      Object.assign(row, {
        'Bonus': r.bonus, 'Negative': r.negative, [`Total (/${full})`]: r.totalMarks ?? '', 'Total %': r.total ?? '',
        'Grade': r.grade, 'Grade Points': r.gp ?? '', 'Result': r.total === null ? '' : r.passed ? 'Pass' : 'Fail',
        'Set by hand': Object.keys(r.overridden).map(k => categoryLabel(settings, k)).join(', ')
      });
      return row;
    }),
    Marks: gbCats.map(c => ({ Category: c.label, Marks: c.weight })).concat([{ Category: 'Total', Marks: full }])
  }, `gradebook-${sanitizeId(gbCourse)}-${localToday()}.xlsx`);
});

document.getElementById('btn-print-gb').addEventListener('click', () => {
  if (!gbRows.length) { toast('Run the gradebook first.'); return; }
  const c = courses.find(x => x.id === gbCourse) || { id: gbCourse };
  document.getElementById('gb-print-head').innerHTML = brandHeaderHTML(settings, `Gradebook — ${c.id} ${c.title || ''}`, [settings.institution.teacher, c.term].filter(Boolean).join(' · '));
  document.getElementById('gb-print-sign').innerHTML = brandSignHTML(settings);
  window.print();
});
