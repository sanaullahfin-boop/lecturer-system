// ==========================================================================
// MERIT LIST & CERTIFICATES — rank by a course's weighted total or by term
// GPA (credit-hour weighted), ties share a position, then print certificates.
// Read-only: nothing is written except a Change History note.
// ==========================================================================

let settings, courses = [], students = [], ranked = [], scope = 'course', title = '';

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses, students } = await loadCoursesAndStudents());
  const term = courses.filter(c => inActiveTerm(c, settings));
  document.getElementById('mr-course').innerHTML = courseOptionsHtml(term.length ? term : courses);
  const terms = [...new Set(courses.map(c => c.term).filter(Boolean))].sort();
  document.getElementById('mr-term').innerHTML = terms.length ? terms.map(t => `<option${t === settings.activeTerm ? ' selected' : ''}>${h(t)}</option>`).join('') : '<option value="">No terms set on courses</option>';
  document.getElementById('mr-scope').addEventListener('change', e => {
    document.getElementById('mr-course-wrap').classList.toggle('hidden', e.target.value !== 'course');
    document.getElementById('mr-term-wrap').classList.toggle('hidden', e.target.value !== 'term');
  });
  document.getElementById('ce-date').value = localToday();
  document.getElementById('mr-go').addEventListener('click', build);
  document.getElementById('mr-all').addEventListener('change', e => document.querySelectorAll('#mr-body .mr-sel').forEach(x => { x.checked = e.target.checked; }));
  document.getElementById('mr-print').addEventListener('click', () => window.print());
  document.getElementById('mr-excel').addEventListener('click', exportExcel);
  document.getElementById('ce-go').addEventListener('click', certificates);
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-certs'));
});

async function courseResults(course) {
  const roster = rosterForCourse(students, course.id);
  const gd = await loadCourseGradeData(course.id);
  return computeGradebook({ course, roster, items: gd.items, marks: gd.marks, adjustments: gd.adjustments, attendance: gd.attendance, settings });
}

async function build() {
  scope = document.getElementById('mr-scope').value;
  const btn = document.getElementById('mr-go'); btn.disabled = true; btn.textContent = 'Working…';
  setMsg('mr-msg', '');
  const thr = Number(settings.attendance.warningThreshold);
  const skipLowAtt = document.getElementById('mr-att').checked;
  try {
    let rows = [];
    if (scope === 'course') {
      const course = courses.find(c => c.id === document.getElementById('mr-course').value);
      if (!course) throw new Error('Choose a course.');
      const res = await courseResults(course);
      rows = res.map(r => ({ roll: r.roll, name: r.name, score: r.total, grade: r.grade, att: r.att.pct, lowAtt: r.attWarn }));
      title = `Merit List — ${course.id} ${course.title || ''}`;
      document.getElementById('mr-score-h').textContent = 'Total %';
    } else {
      const term = document.getElementById('mr-term').value;
      const list = courses.filter(c => c.term === term);
      if (!term || !list.length) throw new Error('No courses found for this term.');
      const per = {};
      for (const c of list) {
        (await courseResults(c)).forEach(r => {
          const p = per[r.roll] = per[r.roll] || { roll: r.roll, name: r.name, results: [], attended: 0, counted: 0, lowAtt: false };
          p.results.push({ gp: r.gp, creditHours: c.creditHours, total: r.total });
          p.attended += r.att.attended; p.counted += r.att.counted; p.lowAtt = p.lowAtt || r.attWarn;
        });
      }
      rows = Object.values(per).map(p => ({ roll: p.roll, name: p.name, score: termGPA(p.results), grade: '', att: p.counted ? round(p.attended / p.counted * 100, 1) : null, lowAtt: p.lowAtt, courses: p.results.filter(x => x.total !== null).length }));
      title = `Merit List — ${term} (GPA)`;
      document.getElementById('mr-score-h').textContent = 'GPA';
    }
    if (skipLowAtt) rows = rows.filter(r => !r.lowAtt);
    ranked = rankRows(rows, r => r.score);
    const top = Number(document.getElementById('mr-top').value);
    if (top > 0) ranked = ranked.filter(r => r.position <= top);
    render(thr);
    logChange('Merit list made', `${title} · ${ranked.length} student(s)`);
  } catch (e) { setMsg('mr-msg', e.message, 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Show merit list'; }
}

function render(thr) {
  document.getElementById('mr-out').classList.remove('hidden');
  document.getElementById('mr-print-head').innerHTML = brandHeaderHTML(settings, title, settings.institution.teacher || '');
  document.getElementById('mr-print-sign').innerHTML = brandSignHTML(settings);
  document.getElementById('mr-all').checked = false;
  document.getElementById('mr-body').innerHTML = ranked.length ? ranked.map(r => `<tr>
      <td class="no-print"><input type="checkbox" class="mr-sel" value="${h(r.roll)}" aria-label="Certificate for ${h(r.name)}"${r.position <= 3 ? ' checked' : ''}></td>
      <td><b>${ordinal(r.position)}</b>${ranked.filter(x => x.position === r.position).length > 1 ? ' <span class="muted small">(tie)</span>' : ''}</td>
      <td class="mono">${h(r.roll)}</td><td>${h(r.name)}</td><td class="r num"><b>${scope === 'term' ? r.score.toFixed(2) : r.score + '%'}</b></td>
      <td>${h(r.grade || (scope === 'term' ? `${r.courses} course${r.courses === 1 ? '' : 's'}` : ''))}</td>
      <td class="r num ${r.att !== null && r.att < thr ? 'cell-danger' : ''}">${fmtPct(r.att)}</td></tr>`).join('')
    : '<tr><td colspan="7"><div class="empty-state">No results yet — marks are needed before students can be ranked.</div></td></tr>';
}

function exportExcel() {
  downloadWorkbook({ 'Merit list': ranked.map(r => ({ Position: r.position, 'Roll Number': r.roll, Name: r.name, [scope === 'term' ? 'GPA' : 'Total %']: r.score, Grade: r.grade || '', 'Attendance %': r.att ?? '' })) },
    `merit-list-${scope === 'term' ? 'term' : document.getElementById('mr-course').value}.xlsx`);
}

function certificates() {
  const picked = [...document.querySelectorAll('#mr-body .mr-sel:checked')].map(x => ranked.find(r => r.roll === x.value)).filter(Boolean);
  if (!picked.length) return setMsg('ce-msg', 'Tick at least one student in the list above.', 'error');
  setMsg('ce-msg', '');
  const type = document.getElementById('ce-type').value, extra = document.getElementById('ce-line').value.trim();
  const date = document.getElementById('ce-date').value;
  const inst = settings.institution || {};
  const logo = inst.logo && /^data:image\/(png|jpeg|webp);base64,/.test(inst.logo) ? `<img src="${inst.logo}" alt="">` : '';
  const what = scope === 'term' ? `the ${h(document.getElementById('mr-term').value)} term` : (() => { const c = courses.find(x => x.id === document.getElementById('mr-course').value) || {}; return `the course <b>${h(c.title || c.id)}</b> (${h(c.id || '')})`; })();
  const TITLES = { merit: 'Certificate of Merit', distinction: 'Certificate of Distinction', achievement: 'Certificate of Achievement', attendance: 'Certificate of Excellent Attendance' };
  const body = r => ({
    merit: `for securing the <b>${ordinal(r.position)} position</b> in ${what}`,
    distinction: `for passing ${what} with distinction${scope === 'term' ? ` (GPA ${r.score.toFixed(2)})` : ` (${r.score}%)`}`,
    achievement: `for outstanding achievement in ${what}`,
    attendance: `for excellent attendance${r.att !== null ? ` (${r.att}%)` : ''} in ${what}`
  })[type];
  document.getElementById('cert-out').innerHTML = picked.map(r => `<div class="cert">${logo}
    ${inst.name ? `<div class="c-inst">${h(inst.name)}</div>` : ''}${inst.department ? `<div class="c-dept">${h(inst.department)}</div>` : ''}
    <div class="c-title">${TITLES[type]}</div><div class="c-pre">This certificate is proudly presented to</div>
    <div class="c-name">${h(r.name || r.roll)}</div><div class="c-roll">${h(r.roll)}</div>
    <div class="c-body">${body(r)}${extra ? `<br>${h(extra)}` : ''}${date ? `<br><span style="font-size:13px;color:#555;">${h(fmtDateLong(date))}</span>` : ''}</div>
    <div class="c-sign"><div>${h([inst.teacher, inst.designation].filter(Boolean).join(', ') || 'Course Teacher')}</div>${inst.signature2 ? `<div>${h(inst.signature2)}</div>` : ''}</div></div>`).join('');
  document.body.classList.add('printing-certs');
  logChange('Certificates printed', `${TITLES[type]} · ${picked.map(r => r.roll).join(', ')}`);
  setTimeout(() => window.print(), 100);
}
