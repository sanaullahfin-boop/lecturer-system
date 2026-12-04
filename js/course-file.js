// ==========================================================================
// COURSE FILE — one click builds a complete, printable course file from the
// data already in the app: cover, course information, CLOs, plan & coverage,
// assessments, attendance, result sheet, CLO attainment, feedback summary.
// Read-only: nothing is changed.
// ==========================================================================

const CF_PARTS = [
  ['cover', 'Cover page & contents', true],
  ['info', 'Course information & outline', true],
  ['clos', 'Course Learning Outcomes (CLOs)', true],
  ['plan', 'Course plan & coverage', true],
  ['assess', 'Assessment record', true],
  ['attendance', 'Attendance summary', true],
  ['results', 'Result sheet & grade distribution', true],
  ['attain', 'CLO attainment', true],
  ['feedback', 'Course feedback summary', true],
  ['awards', 'Student-wise marks (award list)', false]
];
let settings, courses = [], students = [];

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses, students } = await loadCoursesAndStudents());
  const saved = (() => { try { return JSON.parse(localStorage.getItem('sc_cf_parts') || 'null'); } catch (e) { return null; } })();
  document.getElementById('cf-parts').innerHTML = CF_PARTS.map(([k, label, def]) => {
    const on = saved && k in saved ? saved[k] : def;
    const feat = { clos: 'obe', attain: 'obe', plan: 'coursePlans', feedback: 'feedback' }[k];
    return `<label class="check-row"${feat ? ` data-feature="${feat}"` : ''}><input type="checkbox" data-part="${k}"${on ? ' checked' : ''}> ${h(label)}</label>`;
  }).join('');
  fillCourses();
  document.getElementById('cf-course-all').addEventListener('change', fillCourses);
  document.getElementById('cf-build').addEventListener('click', build);
  document.getElementById('cf-print').addEventListener('click', () => window.print());
});

function fillCourses() {
  const all = document.getElementById('cf-course-all').checked;
  const sel = document.getElementById('cf-course'), prev = sel.value || new URLSearchParams(location.search).get('course');
  const list = courses.filter(c => all || inActiveTerm(c, settings));
  sel.innerHTML = list.length ? courseOptionsHtml(list) : '<option value="">No courses yet</option>';
  if (prev && list.some(c => c.id === prev)) sel.value = prev;
}

function partsOn() {
  const on = {};
  document.querySelectorAll('#cf-parts input[data-part]').forEach(x => { on[x.dataset.part] = x.checked && x.closest('label').offsetParent !== null; });
  try { const keep = {}; document.querySelectorAll('#cf-parts input[data-part]').forEach(x => { keep[x.dataset.part] = x.checked; }); localStorage.setItem('sc_cf_parts', JSON.stringify(keep)); } catch (e) { }
  return on;
}

const sec = (id, title, body) => `<section id="cf-${id}"><h2>${h(title)}</h2>${body}</section>`;
const table = (head, rows, empty) => `<div class="table-panel"><table class="data-table compact"><thead><tr>${head.map(x => `<th${x.startsWith('>') ? ' class="r"' : ''}>${h(x.replace(/^>/, ''))}</th>`).join('')}</tr></thead><tbody>
  ${rows.length ? rows.join('') : `<tr><td colspan="${head.length}"><div class="empty-state">${h(empty || 'Nothing recorded.')}</div></td></tr>`}</tbody></table></div>`;

async function build() {
  const code = document.getElementById('cf-course').value;
  const course = courses.find(c => c.id === code);
  if (!course) return setMsg('cf-msg', 'Choose a course first.', 'error');
  const on = partsOn();
  const btn = document.getElementById('cf-build'); btn.disabled = true; btn.textContent = 'Building…';
  setMsg('cf-msg', '');
  try {
    const roster = rosterForCourse(students, code);
    const [plans, gd, fb] = await Promise.all([
      on.plan || on.cover ? loadPlans([code]) : {},
      loadCourseGradeData(code),
      on.feedback ? loadFeedback(code) : null
    ]);
    const plan = plans[code];
    const items = gd.items.slice().sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    const rows = computeGradebook({ course, roster, items, marks: gd.marks, adjustments: gd.adjustments, attendance: gd.attendance, settings });
    const inst = settings.institution || {};
    const parts = [];
    const toc = [];

    if (on.info) {
      toc.push('Course information & outline');
      const kv = [['Course code', course.id], ['Course title', course.title], ['Credit hours', course.creditHours], ['Term', course.term], ['Class / programme', course.className],
        ['Semester', course.semester], ['Section', course.section], ['Teacher', course.teacher || inst.teacher], ['Students enrolled', roster.length]].filter(([, v]) => v !== undefined && v !== null && v !== '');
      const wCats = countedCategories(course, settings), wAll = weightsFor(course, settings);
      const wRows = wCats.map(k => `<tr><td>${h(k.label)}</td><td class="r num">${h(k.weight)}</td></tr>`)
        .concat([`<tr><td><b>Total</b></td><td class="r num"><b>${h(courseFullTotal(course, settings))}</b></td></tr>`])
        .concat(gradeCategories(settings).filter(k => !k.counted && Number(wAll[k.key]) > 0).map(k => `<tr><td class="muted">${h(k.label)} (not counted here)</td><td class="r num muted">${h(wAll[k.key])}</td></tr>`));
      parts.push(sec('info', 'Course information', `<div class="cf-kv" style="margin:0 0 16px;">${kv.map(([k, v]) => `<b>${h(k)}</b><span>${h(v)}</span>`).join('')}</div>
        ${(course.referenceBooks || []).length ? `<h3>Recommended books</h3><ol>${course.referenceBooks.map(b => `<li>${h(b)}</li>`).join('')}</ol>` : ''}
        ${course.outline ? `<h3 style="margin-top:12px;">Course outline</h3><div style="white-space:pre-wrap;">${h(course.outline)}</div>` : ''}
        <h3 style="margin-top:14px;">Assessment weightage</h3>${table(['Component', '>Marks'], wRows)}`));
    }
    if (on.clos) {
      toc.push('Course Learning Outcomes');
      parts.push(sec('clos', 'Course Learning Outcomes (CLOs)', table(['CLO', 'Statement', 'Level', 'PLO'],
        (course.clos || []).map(c => `<tr><td class="mono"><b>${h(c.code)}</b></td><td>${h(c.text)}</td><td>${h(c.level || '—')}</td><td>${h(c.plo || '—')}</td></tr>`),
        'No CLOs written yet (Outcomes & Attainment page).')));
    }
    if (on.plan) {
      toc.push('Course plan & coverage');
      if (plan && (plan.sessions || []).length) {
        const st = planStats(plan);
        parts.push(sec('plan', 'Course plan & coverage', `<p><b>${st.covered} of ${st.total}</b> lectures taught (${st.pct}%).</p>` +
          table(['Week', 'Date', 'Type', 'Topic', 'Taught'], sortSessions(plan.sessions).map(s => `<tr><td class="c">${h(s.week || '')}</td><td class="mono">${s.plannedDate ? h(fmtDate(s.plannedDate)) : '—'}</td>
            <td>${h(PLAN_TYPE_LABEL[s.type] || s.type || '')}</td><td>${h(s.topic || '')}${s.details ? `<div class="muted small">${h(s.details)}</div>` : ''}</td>
            <td class="c">${TEACH_TYPES.includes(s.type) ? (s.covered ? `✓${s.coveredOn ? ' ' + h(fmtDate(s.coveredOn)) : ''}` : '—') : ''}</td></tr>`))));
      } else parts.push(sec('plan', 'Course plan & coverage', '<div class="empty-state">No course plan yet.</div>'));
    }
    if (on.assess) {
      toc.push('Assessment record');
      const mk = {}; gd.marks.forEach(m => { (mk[m.itemId] = mk[m.itemId] || []).push(m); });
      const cloCode = id => ((course.clos || []).find(c => c.id === id) || {}).code;
      parts.push(sec('assess', 'Assessment record', table(['Assessment', 'Type', 'Date', '>Marks', '>Marked', '>Average', '>Highest', '>Lowest', 'CLOs'],
        items.map(it => {
          const ms = (mk[it.id] || []).filter(m => m.marksObtained !== null && m.marksObtained !== undefined && m.marksObtained !== '').map(m => Number(m.marksObtained)).filter(v => !isNaN(v));
          const avg = ms.length ? round(ms.reduce((a, b) => a + b, 0) / ms.length, 1) : null;
          return `<tr><td>${h(it.title || '')}${it.countInGrade === false ? ' <span class="muted small">(not in grade)</span>' : ''}</td><td>${h(TYPE_LABEL[it.type] || it.type || '')}</td>
            <td class="mono">${it.dueDate ? h(fmtDate(it.dueDate)) : '—'}</td><td class="r num">${h(it.totalMarks ?? '')}</td><td class="r num">${ms.length}</td>
            <td class="r num">${avg ?? '—'}</td><td class="r num">${ms.length ? Math.max(...ms) : '—'}</td><td class="r num">${ms.length ? Math.min(...ms) : '—'}</td>
            <td>${h((it.clos || []).map(cloCode).filter(Boolean).join(', ') || '—')}</td></tr>`;
        }), 'No assessments yet.')));
    }
    if (on.attendance) {
      toc.push('Attendance summary');
      const thr = Number(settings.attendance.warningThreshold);
      parts.push(sec('attendance', 'Attendance summary', `<p class="muted small">Warning below ${thr}%. Counting follows Settings → Attendance Options.</p>` +
        table(['Roll No.', 'Name', '>Classes counted', '>Attended', '>Attendance', ''], rows.map(r => `<tr><td class="mono">${h(r.roll)}</td><td>${h(r.name)}</td>
          <td class="r num">${r.att.counted}</td><td class="r num">${round(r.att.attended, 1)}</td><td class="r num">${fmtPct(r.att.pct)}</td><td>${r.attWarn ? '<span class="badge danger">Below</span>' : ''}</td></tr>`), 'No students enrolled.')));
    }
    if (on.results) {
      toc.push('Result sheet & grade distribution');
      const dist = {};
      rows.forEach(r => { if (r.total !== null) dist[r.grade] = (dist[r.grade] || 0) + 1; });
      const order = (settings.grading.scale || []).map(s => s.grade).filter(g => g in dist);
      Object.keys(dist).forEach(g => { if (!order.includes(g)) order.push(g); });
      const graded = rows.filter(r => r.total !== null), passed = graded.filter(r => r.passed).length;
      parts.push(sec('results', 'Result sheet', table(['Roll No.', 'Name', `>Marks (/${courseFullTotal(course, settings)})`, '>%', 'Grade', '>GP', 'Result'], rows.map(r => `<tr><td class="mono">${h(r.roll)}</td><td>${h(r.name)}</td>
          <td class="r num">${r.totalMarks ?? '—'}</td><td class="r num">${r.total ?? '—'}</td><td><b>${h(r.total === null ? '—' : r.grade)}</b></td><td class="r num">${r.total === null ? '—' : h(r.gp ?? '')}</td>
          <td>${r.total === null ? '' : r.passed ? '<span class="badge ok">Pass</span>' : '<span class="badge danger">Fail</span>'}</td></tr>`), 'No students enrolled.') +
        (graded.length ? `<h3 style="margin-top:16px;">Grade distribution</h3><p>${passed} of ${graded.length} passed (${round(passed / graded.length * 100, 1)}%). Class average ${round(graded.reduce((a, r) => a + r.total, 0) / graded.length, 1)}%.</p>
          ${columnChartSVG({ labels: order, values: order.map(g => dist[g]), height: 180 })}` : '')));
    }
    if (on.attain) {
      toc.push('CLO attainment');
      if ((course.clos || []).length) {
        const o = obeFor(course);
        const r = computeAttainment({ clos: course.clos, items, marks: gd.marks, roster, threshold: o.threshold, target: o.target, blankZero: settings.grading.blankMarks === 'zero' });
        parts.push(sec('attain', 'CLO attainment', attainmentHTML(r, { students: false }) + `<p class="help" style="margin-top:8px;">A student attains a CLO at ${r.threshold}% or more; a CLO is achieved when at least ${r.target}% of assessed students attain it.</p>`));
      } else parts.push(sec('attain', 'CLO attainment', '<div class="empty-state">No CLOs written yet.</div>'));
    }
    if (on.feedback) {
      toc.push('Course feedback summary');
      parts.push(sec('feedback', 'Course feedback summary', feedbackHTML(fb, roster.length)));
    }
    if (on.awards) {
      toc.push('Student-wise marks');
      const counted = items.filter(countsInGrade);
      const mi = {}; gd.marks.forEach(m => { mi[m.itemId + '|' + m.rollNumber] = m; });
      parts.push(sec('awards', 'Student-wise marks (award list)', `<div class="table-scroll">${table(['Roll No.', 'Name', ...counted.map(it => '>' + (it.title || '') + ' (' + it.totalMarks + ')'), '>Total %'],
        rows.map(r => `<tr><td class="mono">${h(r.roll)}</td><td>${h(r.name)}</td>${counted.map(it => { const m = mi[it.id + '|' + r.roll]; return `<td class="r num">${appliesTo(it, r.roll) ? (m && m.marksObtained !== null && m.marksObtained !== undefined ? h(m.marksObtained) : '—') : 'n/a'}</td>`; }).join('')}<td class="r num"><b>${r.total ?? '—'}</b></td></tr>`), 'No students enrolled.')}</div>`));
    }

    let html = '';
    if (on.cover) {
      const kv = [['Course', `${course.id} — ${course.title || ''}`], ['Term', course.term], ['Class', [course.className, course.section].filter(Boolean).join(' · ')], ['Credit hours', course.creditHours],
        ['Teacher', [course.teacher || inst.teacher, inst.designation].filter(Boolean).join(', ')]].filter(([, v]) => v);
      html += `<section class="cf-cover">${brandHeaderHTML(settings, '', '')}<div class="cf-big">COURSE FILE</div><div class="muted">${h(course.title || course.id)}</div>
        <div class="cf-kv">${kv.map(([k, v]) => `<b>${h(k)}</b><span>${h(v)}</span>`).join('')}</div>
        ${toc.length ? `<div style="text-align:left;max-width:520px;margin:28px auto 0;"><h3>Contents</h3><ol class="cf-toc">${toc.map(t => `<li>${h(t)}</li>`).join('')}</ol></div>` : ''}</section>`;
    }
    html += parts.join('');
    html += `<section class="cf-sign" style="break-before:auto;">${brandSignHTML(settings)}</section>`;
    document.getElementById('cf-output').innerHTML = html;
    document.getElementById('cf-print').classList.remove('hidden');
    logChange('Course file built', `${course.id}: ${toc.length} section(s)`);
    setMsg('cf-msg', `Course file ready below (${toc.length} section${toc.length === 1 ? '' : 's'}). Press Print / Save PDF.`, 'success');
    document.getElementById('cf-output').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    setMsg('cf-msg', 'Could not build the course file: ' + e.message, 'error');
  } finally { btn.disabled = false; btn.textContent = 'Build course file'; }
}

async function loadFeedback(code) {
  try {
    const [sSnap, rSnap] = await Promise.all([
      db.collection('feedbackSurveys').where('courseCode', '==', code).get(),
      db.collection('feedbackResponses').where('courseCode', '==', code).get()
    ]);
    const surveys = sSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const resp = rSnap.docs.map(d => d.data());
    return surveys.map(s => ({ s, sum: summarizeFeedback(s, resp.filter(r => r.surveyId === s.id)) }))
      .filter(x => x.sum.responses >= 3)
      .sort((a, b) => String(b.s.createdAtLocal || '').localeCompare(String(a.s.createdAtLocal || '')));
  } catch (e) { return []; }
}
function feedbackHTML(list, enrolled) {
  if (!list || !list.length) return '<div class="empty-state">No feedback survey with at least 3 answers for this course.</div>';
  return list.map(({ s, sum }) => `<h3>${h(s.title)} <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— ${sum.responses} anonymous answers of ${enrolled} students · overall ${sum.overall ?? '—'} / 5</span></h3>` +
    table(['Question', '>Average (1–5)', '>Answers'], sum.questions.filter(q => q.type !== 'text').map(q => `<tr><td>${h(q.text)}</td><td class="r num">${q.avg ?? '—'}</td><td class="r num">${q.n}</td></tr>`))).join('<div style="height:14px"></div>');
}
