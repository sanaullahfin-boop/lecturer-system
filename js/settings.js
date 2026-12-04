// ==========================================================================
// SETTINGS — every grading/attendance rule the app follows, plus the
// one-time attendance upgrade (Maintenance).
// ==========================================================================

let settings, courses = [];
const RULE_OPTIONS = [['present', 'Counts as present'], ['half', 'Counts as half'], ['absent', 'Counts as absent'], ['excluded', 'Not counted']];
let catDraft = [];   // [{key, label, counted, weight, drop, builtin}]

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings(true);
  courses = (await loadCoursesAndStudents()).courses;
  fill(settings);
  if (settings._loadFailed) {
    setMsg('settings-msg', 'Your saved settings could not be loaded (no internet?). What you see are the defaults, and saving is switched off so they cannot replace your real settings. Reload this page when you are online.', 'error');
    document.getElementById('btn-save-settings').disabled = true;
    toast('Settings could not be loaded — saving is switched off until you reload online.', 'error');
  }
  renderMembers();
  renderStoredPasswords();
  renderMigration();
  if (location.hash) setTimeout(() => { const el = document.querySelector(location.hash); if (el) el.scrollIntoView(); }, 50);
});

function fill(s) {
  const $ = id => document.getElementById(id);
  $('s-teacher').value = s.institution.teacher || '';
  $('s-department').value = s.institution.department || '';
  $('s-institution').value = s.institution.name || '';
  $('s-designation').value = s.institution.designation || '';
  $('s-signature2').value = s.institution.signature2 || '';
  logoData = s.institution.logo || '';
  showLogo();
  renderFeatureSwitches(s);
  $('s-term').value = s.activeTerm || '';
  $('s-term-list').innerHTML = [...new Set(courses.map(c => c.term).filter(Boolean))].map(t => `<option value="${h(t)}">`).join('');

  statusDraft = s.attendance.statuses.map(x => ({ ...x }));
  defaultStatus = s.attendance.defaultStatus;
  renderStatuses();
  $('s-threshold').value = s.attendance.warningThreshold;
  $('s-att-scoring').value = s.attendance.scoring;
  renderBands(s.attendance.bands);
  toggleBands();

  catDraft = gradeCategories(s).map(c => ({ ...c, weight: Number(s.grading.defaultWeights[c.key]) || 0, drop: Number((s.grading.dropLowest || {})[c.key]) || 0 }));
  renderCats();
  $('s-missing').value = s.grading.missingComponent;
  $('s-blank').value = s.grading.blankMarks;
  $('s-aggregation').value = s.grading.aggregation;
  $('s-gb-view').value = s.grading.gradebookView === 'percent' ? 'percent' : 'marks';
  $('s-pass').value = s.grading.passMark;
  $('s-decimals').value = String(s.grading.decimals);
  $('s-show-standing').value = String(!!s.grading.showStandingToStudents);
  renderScale(s.grading.scale);

  $('s-cc').value = s.whatsapp.countryCode;
  $('s-wa-att').value = s.whatsapp.attendanceTemplate;
  $('s-wa-result').value = s.whatsapp.resultTemplate;

  $('l-exams').value = listOf(s, 'examNames').join('\n');
  $('l-cats').value = listOf(s, 'fileCategories').join('\n');
  $('l-pres').value = listOf(s, 'presentationStatuses').join('\n');
  $('qz-duration').value = s.quiz.defaultDuration;
  $('qz-negative').value = s.quiz.negativeMark;
  $('qz-shuffle-q').value = String(!!s.quiz.shuffleQuestions);
  $('qz-shuffle-o').value = String(!!s.quiz.shuffleOptions);
  $('qz-show').value = String(!!s.quiz.showAnswers);

  $('s-weeks').value = s.plan.weeks;
  $('s-mid').value = s.plan.midtermWeek;
  $('s-final').value = s.plan.finalWeek;
  const days = new Set(s.plan.meetingDays);
  $('s-days').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" class="chip-btn${days.has(d) ? ' active' : ''}" data-day="${d}">${WEEKDAY_SHORT[d]}</button>`).join('');
  document.querySelectorAll('#s-days .chip-btn').forEach(b => b.addEventListener('click', () => b.classList.toggle('active')));
}

/* ---------- Grading categories editor (v5.1) ---------- */
function renderCats() {
  const body = document.getElementById('cat-body');
  body.innerHTML = catDraft.map((c, i) => `<tr class="${c.counted ? '' : 'off'}" data-i="${i}">
    <td class="c"><input type="checkbox" class="ct-on" ${c.counted ? 'checked' : ''} aria-label="Count ${h(c.label)} in the total"></td>
    <td><input type="text" class="ct-label" value="${h(c.label)}" maxlength="40" aria-label="Category name"></td>
    <td class="r"><input type="number" class="ct-w" min="0" step="any" value="${c.weight}" aria-label="${h(c.label)} marks" style="max-width:90px;"></td>
    <td class="r">${c.key === 'attendance' ? '<span class="muted small">—</span>' : `<input type="number" class="ct-drop" min="0" max="10" step="1" value="${c.drop}" aria-label="${h(c.label)}: drop lowest" style="max-width:70px;">`}</td>
    <td><button type="button" class="icon-btn ct-up" ${i === 0 ? 'disabled' : ''} title="Move up" aria-label="Move up">↑</button><button type="button" class="icon-btn ct-down" ${i === catDraft.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move down">↓</button></td>
    <td>${c.builtin ? '<span class="muted small" title="Built-in categories can be switched off or set to 0, not deleted">built-in</span>' : '<button type="button" class="icon-btn danger ct-del">Delete</button>'}</td>
  </tr>`).join('');
  body.querySelectorAll('tr').forEach(tr => {
    const i = Number(tr.dataset.i), c = catDraft[i];
    tr.querySelector('.ct-on').addEventListener('change', e => { c.counted = e.target.checked; tr.classList.toggle('off', !c.counted); sumWeights(); });
    tr.querySelector('.ct-label').addEventListener('input', e => { c.label = e.target.value; });
    tr.querySelector('.ct-w').addEventListener('input', e => { c.weight = Number(e.target.value); sumWeights(); });
    const d = tr.querySelector('.ct-drop'); if (d) d.addEventListener('input', e => { c.drop = Math.max(0, Math.floor(Number(e.target.value) || 0)); });
    tr.querySelector('.ct-up').addEventListener('click', () => { catDraft.splice(i - 1, 0, catDraft.splice(i, 1)[0]); renderCats(); });
    tr.querySelector('.ct-down').addEventListener('click', () => { catDraft.splice(i + 1, 0, catDraft.splice(i, 1)[0]); renderCats(); });
    const del = tr.querySelector('.ct-del');
    if (del) del.addEventListener('click', () => {
      if (!confirm(`Delete the category "${c.label}"?\n\nAssessments that count in it go back to counting in their own type (Quizzes, Assignments…). Tip: unticking "Count" keeps it listed but out of the total.`)) return;
      catDraft.splice(i, 1); renderCats();
    });
  });
  sumWeights();
}
document.getElementById('btn-add-cat').addEventListener('click', () => {
  catDraft.push({ key: 'c_' + Math.random().toString(36).slice(2, 8), label: 'New category', counted: true, weight: 0, drop: 0, builtin: false });
  renderCats();
  const inputs = document.querySelectorAll('#cat-body .ct-label'); const last = inputs[inputs.length - 1];
  if (last) { last.focus(); last.select(); }
});
function sumWeights() {
  const sum = round(catDraft.filter(c => c.counted).reduce((a, c) => a + (Number(c.weight) > 0 ? Number(c.weight) : 0), 0), 2);
  const el = document.getElementById('dw-sum');
  el.textContent = sum; el.style.color = sum > 0 ? 'var(--success)' : 'var(--danger)';
  return sum;
}
function validateCats() {
  if (catDraft.some(c => !String(c.label).trim())) return 'Every grading category needs a name.';
  if (catDraft.some(c => !(Number(c.weight) >= 0) || isNaN(Number(c.weight)))) return 'Category marks must be 0 or more.';
  const names = catDraft.map(c => String(c.label).trim().toLowerCase());
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) return `Two grading categories are called "${dup}" — please give each a different name.`;
  if (!(sumWeights() > 0)) return 'At least one counted category needs marks above 0.';
  return '';
}

/* ---------- Attendance options editor ---------- */
let statusDraft = [], defaultStatus = 'present';
const BUILT_IN = ['present', 'absent', 'leave', 'late', 'excused'];

function renderStatuses() {
  document.getElementById('status-body').innerHTML = statusDraft.map((x, i) => `<tr class="${x.enabled === false ? 'off' : ''}" data-i="${i}">
    <td><input type="checkbox" class="st-on" ${x.enabled !== false ? 'checked' : ''} title="Show this option when marking"></td>
    <td><input type="text" class="st-label" aria-label="Option name" value="${h(x.label)}" maxlength="24"></td>
    <td><input type="text" class="st-code code" aria-label="Excel code" value="${h(x.code)}" maxlength="4"></td>
    <td><select class="st-rule" aria-label="Counts as">${RULE_OPTIONS.map(([v, l]) => `<option value="${v}"${x.rule === v ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
    <td><span class="swatch ${h(x.color)}"></span> <select class="st-color" aria-label="Colour">${Object.entries(STATUS_COLORS).map(([v, l]) => `<option value="${v}"${x.color === v ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
    <td class="c"><input type="radio" name="st-default" class="st-default" ${x.key === defaultStatus ? 'checked' : ''} title="Pre-selected when you open a class"></td>
    <td><button type="button" class="icon-btn st-up" ${i === 0 ? 'disabled' : ''} title="Move up">↑</button><button type="button" class="icon-btn st-down" ${i === statusDraft.length - 1 ? 'disabled' : ''} title="Move down">↓</button></td>
    <td>${BUILT_IN.includes(x.key) ? '<span class="muted small" title="Built-in options can be switched off but not deleted">built-in</span>' : '<button type="button" class="icon-btn danger st-del">Delete</button>'}</td>
  </tr>`).join('');
  document.querySelectorAll('#status-body tr').forEach(tr => {
    const i = Number(tr.dataset.i), x = statusDraft[i];
    tr.querySelector('.st-on').addEventListener('change', e => { x.enabled = e.target.checked; tr.classList.toggle('off', !x.enabled); });
    tr.querySelector('.st-label').addEventListener('input', e => { x.label = e.target.value; });
    tr.querySelector('.st-code').addEventListener('input', e => { x.code = e.target.value.trim(); });
    tr.querySelector('.st-rule').addEventListener('change', e => { x.rule = e.target.value; });
    tr.querySelector('.st-color').addEventListener('change', e => { x.color = e.target.value; tr.querySelector('.swatch').className = 'swatch ' + x.color; });
    tr.querySelector('.st-default').addEventListener('change', () => { defaultStatus = x.key; });
    tr.querySelector('.st-up').addEventListener('click', () => { statusDraft.splice(i - 1, 0, statusDraft.splice(i, 1)[0]); renderStatuses(); });
    tr.querySelector('.st-down').addEventListener('click', () => { statusDraft.splice(i + 1, 0, statusDraft.splice(i, 1)[0]); renderStatuses(); });
    const del = tr.querySelector('.st-del');
    if (del) del.addEventListener('click', () => {
      if (!confirm(`Delete "${x.label}"?\n\nTip: unticking "On" is safer — it hides the option but keeps it meaningful for records already marked with it. If you delete it, those records will show its raw name and will not be counted.`)) return;
      statusDraft.splice(i, 1);
      if (defaultStatus === x.key) defaultStatus = (statusDraft[0] || {}).key;
      renderStatuses();
    });
  });
}

document.getElementById('btn-add-status').addEventListener('click', () => {
  statusDraft.push({ key: 'c_' + Math.random().toString(36).slice(2, 8), label: 'New option', code: 'N', rule: 'excluded', color: 'info', enabled: true });
  renderStatuses();
  const inputs = document.querySelectorAll('#status-body .st-label');
  inputs[inputs.length - 1].select();
});

function validateStatuses() {
  const on = statusDraft.filter(x => x.enabled !== false);
  if (!on.length) return 'Keep at least one attendance option switched on.';
  if (statusDraft.some(x => !String(x.label).trim())) return 'Every attendance option needs a name.';
  const codes = statusDraft.map(x => String(x.code).trim().toUpperCase());
  if (codes.some(c => !c)) return 'Every attendance option needs a code (used in the Excel sheet).';
  const dup = codes.find((c, i) => codes.indexOf(c) !== i);
  if (dup) return `Two options share the code "${dup}" — codes must be different.`;
  if (!on.some(x => x.key === defaultStatus)) return 'The Default option must be switched on.';
  return null;
}

/* ---------- Bands ---------- */
function renderBands(bands) {
  document.getElementById('bands-body').innerHTML = [...bands].sort((a, b) => b.min - a.min).map(b => `<tr>
    <td><input type="number" class="band-min" aria-label="Minimum attendance %" min="0" max="100" value="${b.min}"></td>
    <td><input type="number" class="band-score" aria-label="Score %" min="0" max="100" value="${b.score}"></td>
    <td><button type="button" class="icon-btn danger" onclick="this.closest('tr').remove()">Remove</button></td></tr>`).join('');
}
function toggleBands() { document.getElementById('bands-wrap').classList.toggle('hidden', document.getElementById('s-att-scoring').value !== 'bands'); }
document.getElementById('s-att-scoring').addEventListener('change', toggleBands);
document.getElementById('btn-add-band').addEventListener('click', () => {
  document.getElementById('bands-body').insertAdjacentHTML('beforeend', `<tr><td><input type="number" class="band-min" aria-label="Minimum attendance %" min="0" max="100" value="0"></td><td><input type="number" class="band-score" aria-label="Score %" min="0" max="100" value="0"></td><td><button type="button" class="icon-btn danger" onclick="this.closest('tr').remove()">Remove</button></td></tr>`);
});

/* ---------- Scale ---------- */
function renderScale(scale) {
  document.getElementById('scale-body').innerHTML = [...scale].sort((a, b) => b.min - a.min).map(r => `<tr>
    <td><input type="number" class="sc-min" aria-label="Minimum %" min="0" max="100" step="any" value="${r.min}"></td>
    <td><input type="text" class="sc-grade" aria-label="Grade" value="${h(r.grade)}" style="width:70px;"></td>
    <td><input type="number" class="sc-gp" aria-label="Grade points" min="0" max="5" step="0.01" value="${r.gp}"></td>
    <td><button type="button" class="icon-btn danger" onclick="this.closest('tr').remove()">Remove</button></td></tr>`).join('');
}
document.getElementById('btn-add-grade').addEventListener('click', () => {
  document.getElementById('scale-body').insertAdjacentHTML('beforeend', `<tr><td><input type="number" class="sc-min" aria-label="Minimum %" min="0" max="100" step="any" value=""></td><td><input type="text" class="sc-grade" aria-label="Grade" style="width:70px;"></td><td><input type="number" class="sc-gp" aria-label="Grade points" min="0" max="5" step="0.01" value="0"></td><td><button type="button" class="icon-btn danger" onclick="this.closest('tr').remove()">Remove</button></td></tr>`);
});

/* ---------- Save ---------- */

function collect() {
  const $ = id => document.getElementById(id);
  const lines = id => $(id).value.split('\n').map(x => x.trim()).filter(Boolean);
  const bands = [...document.querySelectorAll('#bands-body tr')].map(tr => ({ min: Number(tr.querySelector('.band-min').value), score: Number(tr.querySelector('.band-score').value) }))
    .filter(b => !isNaN(b.min) && !isNaN(b.score));
  const defaultWeights = {}, dropLowest = {};
  catDraft.forEach(c => { defaultWeights[c.key] = Number(c.weight) || 0; if (c.key !== 'attendance') dropLowest[c.key] = c.drop || 0; });
  const categories = catDraft.map(c => ({ key: c.key, label: String(c.label).trim(), counted: !!c.counted }));
  const scale = [...document.querySelectorAll('#scale-body tr')].map(tr => ({
    min: Number(tr.querySelector('.sc-min').value), grade: tr.querySelector('.sc-grade').value.trim(), gp: Number(tr.querySelector('.sc-gp').value) || 0
  })).filter(r => r.grade && tr_ok(r.min)).sort((a, b) => b.min - a.min);
  return {
    institution: { teacher: $('s-teacher').value.trim(), department: $('s-department').value.trim(), name: $('s-institution').value.trim(),
      designation: $('s-designation').value.trim(), signature2: $('s-signature2').value.trim(), logo: logoData },
    activeTerm: $('s-term').value.trim(),
    features: Object.fromEntries(FEATURES.map(([k]) => [k, !!(document.getElementById('ft-' + k) || { checked: true }).checked])),
    attendance: { statuses: statusDraft.map(x => ({ key: x.key, label: String(x.label).trim(), code: String(x.code).trim(), rule: x.rule, color: x.color, enabled: x.enabled !== false })),
      defaultStatus, statusRules: firebase.firestore.FieldValue.delete(), warningThreshold: Number($('s-threshold').value) || 0, scoring: $('s-att-scoring').value, bands },
    grading: {
      categories, defaultWeights, missingComponent: $('s-missing').value, blankMarks: $('s-blank').value, aggregation: $('s-aggregation').value,
      gradebookView: $('s-gb-view').value,
      dropLowest, passMark: Number($('s-pass').value) || 0, decimals: Number($('s-decimals').value),
      showStandingToStudents: $('s-show-standing').value === 'true', scale
    },
    whatsapp: { countryCode: $('s-cc').value.replace(/\D/g, '') || '92', attendanceTemplate: $('s-wa-att').value, resultTemplate: $('s-wa-result').value },
    lists: { examNames: lines('l-exams'), fileCategories: lines('l-cats'), presentationStatuses: lines('l-pres') },
    quiz: {
      defaultDuration: Math.max(1, Math.round(Number($('qz-duration').value) || 20)), negativeMark: Math.min(1, Math.max(0, Number($('qz-negative').value) || 0)),
      shuffleQuestions: $('qz-shuffle-q').value === 'true', shuffleOptions: $('qz-shuffle-o').value === 'true', showAnswers: $('qz-show').value === 'true'
    },
    plan: {
      weeks: Number($('s-weeks').value) || 16, midtermWeek: Number($('s-mid').value) || 0, finalWeek: Number($('s-final').value) || 0,
      meetingDays: [...document.querySelectorAll('#s-days .chip-btn.active')].map(b => Number(b.dataset.day))
    }
  };
}
function tr_ok(v) { return !isNaN(v) && v >= 0 && v <= 100; }

document.getElementById('btn-save-settings').addEventListener('click', async () => {
  const s = collect();
  const stErr = validateStatuses();
  if (stErr) { setMsg('settings-msg', stErr, 'error'); document.getElementById('attendance').scrollIntoView(); return; }
  if (!s.lists.examNames.length || !s.lists.fileCategories.length || !s.lists.presentationStatuses.length) { setMsg('settings-msg', 'Each list needs at least one line.', 'error'); return; }
  const catErr = validateCats();
  if (catErr) { setMsg('settings-msg', catErr, 'error'); document.getElementById('grading').scrollIntoView(); return; }
  if (!s.grading.scale.length) { setMsg('settings-msg', 'The grading scale needs at least one grade.', 'error'); return; }
  if (!s.grading.scale.some(r => r.min === 0)) { setMsg('settings-msg', 'Add a grade starting at 0% (usually F) so every score gets a grade.', 'error'); return; }
  if (s.attendance.scoring === 'bands' && !s.attendance.bands.some(b => b.min === 0)) s.attendance.bands.push({ min: 0, score: 0 });
  const btn = document.getElementById('btn-save-settings');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const switched = FEATURES.filter(([k]) => featureOn(settings, k) !== s.features[k]).map(([k, label]) => `${label}: ${s.features[k] ? 'ON' : 'OFF'}`);
    settings = await saveSettings(s);
    logChange('Settings saved', switched.length ? 'Switched ' + switched.join(' · ') : 'Rules updated on the Settings page', switched);
    setMsg('settings-msg', 'Saved. Every page now uses these rules.', 'info');
    toast('Settings saved.', 'ok');
  } catch (e) { setMsg('settings-msg', 'Could not save: ' + e.message, 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Save Settings'; }
});

document.getElementById('btn-reset-defaults').addEventListener('click', () => {
  if (!confirm('Fill the form with the original default rules? (Nothing is saved until you click Save.)')) return;
  fill(deepMerge(DEFAULT_SETTINGS, { migration: settings.migration }));
  setMsg('settings-msg', 'Defaults loaded — click Save Settings to keep them.', 'info');
});

document.getElementById('btn-apply-weights-all').addEventListener('click', async () => {
  const catErr = validateCats();
  if (catErr) { toast(catErr, 'error'); return; }
  if (!confirm(`Use these category marks for all ${courses.length} courses? Any course-specific marks will be removed.`)) return;
  try {
    const s = collect();
    settings = await saveSettings({ grading: { categories: s.grading.categories, defaultWeights: s.grading.defaultWeights, dropLowest: s.grading.dropLowest } });
    await writeInBatches(courses.filter(c => c.gradeWeights).map(c => b => b.update(db.collection('courses').doc(c.id), { gradeWeights: firebase.firestore.FieldValue.delete() })));
    logChange('Grading marks applied to all courses', s.grading.categories.filter(c => c.counted).map(c => `${c.label} ${s.grading.defaultWeights[c.key]}`).join(' · '));
    toast('All courses now use these marks.', 'ok');
  } catch (e) { toast('Could not apply: ' + e.message, 'error'); }
});

/* ---------- Maintenance: members list (v4.3) ---------- */

async function renderMembers() {
  const box = document.getElementById('members-box');
  const on = await membersActive();
  box.innerHTML = `
    <p class="help" style="margin-top:0;"><b>Members only (security).</b> Anyone on the internet can create a login in a Firebase project, because the web key in your app is public (that is normal). With the members list switched on, only you and your students can see courses, plans, files and announcements; anyone else sees nothing.</p>
    <div class="banner ${on ? 'ok' : 'danger'}"><span>${on ? 'Members list is <b>on</b>. New students are added automatically when you create them.' : 'Members list is <b>off</b> — click Activate to protect your app (takes a few seconds, safe to repeat).'}</span></div>
    <div class="gap-row">
      <button class="btn btn-primary-sm" id="btn-members">${on ? 'Re-check members list' : 'Activate members list'}</button>
      ${on ? '<button class="btn btn-outline" id="btn-members-off" title="Only if students suddenly cannot see their courses">Switch off (emergency)</button>' : ''}
    </div>
    <div class="form-msg" id="members-msg"></div>`;
  document.getElementById('btn-members').addEventListener('click', activateMembers);
  const off = document.getElementById('btn-members-off');
  if (off) off.addEventListener('click', async () => {
    if (!confirm('Switch the members list off? Anyone with a login could read course data again. Use this only if students cannot see their courses, and tell your developer.')) return;
    await db.collection('settings').doc('membersActive').delete();
    logChange('Members list switched off', '');
    renderMembers();
  });
}

async function activateMembers() {
  const btn = document.getElementById('btn-members');
  btn.disabled = true; btn.textContent = 'Working…';
  try {
    const r = await syncMembers();
    await db.collection('settings').doc('membersActive').set({ at: new Date().toISOString(), by: auth.currentUser.email || '' });
    logChange('Members list activated', `${r.students} student logins · ${r.added} added · ${r.removed} removed`);
    await renderMembers();
    setMsg('members-msg', `Done: ${r.students} student login${r.students === 1 ? '' : 's'} on the list${r.added ? ` (${r.added} added)` : ''}${r.removed ? `, ${r.removed} old removed` : ''}. Strangers are now blocked.`, 'info');
  } catch (e) {
    setMsg('members-msg', 'Could not activate: ' + e.message + (e.code === 'permission-denied' ? ' — publish the v4.3 security rules first.' : ''), 'error');
    btn.disabled = false; btn.textContent = 'Activate members list';
  }
}

/* ---------- Maintenance: remove stored passwords (v4.4) ---------- */

async function renderStoredPasswords() {
  const box = document.getElementById('pw-box');
  let stored = [];
  try { stored = (await db.collection('students').get()).docs.filter(d => d.data().loginPassword).map(d => ({ id: d.id, ...d.data() })); }
  catch (e) { box.innerHTML = ''; return; }
  if (!stored.length) {
    box.innerHTML = `<p class="help" style="margin-top:0;"><b>Private passwords.</b> No student passwords are stored in the app. Students choose their own; if one forgets, open them on the Students page → Edit → <i>Give a new temporary password</i>.</p>`;
    return;
  }
  box.innerHTML = `
    <p class="help" style="margin-top:0;"><b>Private passwords.</b> <b>${stored.length}</b> student password${stored.length === 1 ? ' is' : 's are'} still stored in readable form (from older versions). Removing them makes backups and exports safe, and nobody — not even you — can see a student's password afterwards. Students keep signing in exactly as now.</p>
    <label class="check-row"><input type="checkbox" id="pw-force" checked> Ask these students to choose a new password at their next sign-in (recommended — you have known their passwords)</label>
    <div class="gap-row" style="margin-top:10px;">
      <button class="btn btn-outline" id="btn-pw-copy" title="An Excel file of the current passwords, e.g. for students who have not signed in yet">Download a private copy first (optional)</button>
      <button class="btn btn-primary-sm" id="btn-pw-remove">Remove stored passwords</button>
    </div>
    <div class="form-msg" id="pw-box-msg"></div>`;
  document.getElementById('btn-pw-copy').addEventListener('click', () => {
    downloadWorkbook({ Passwords: stored.map(s => ({ 'Roll Number': s.id, Name: s.name || '', Password: s.loginPassword })) }, `student-passwords-PRIVATE-${localToday()}.xlsx`);
    logChange('Student passwords exported', `${stored.length} students (before removal)`);
  });
  document.getElementById('btn-pw-remove').addEventListener('click', async () => {
    const force = document.getElementById('pw-force').checked;
    if (!confirm(`Remove ${stored.length} stored password${stored.length === 1 ? '' : 's'}? This cannot be undone. Forgotten passwords are then solved with "Give a new temporary password".`)) return;
    const btn = document.getElementById('btn-pw-remove');
    btn.disabled = true; btn.textContent = 'Removing…';
    try {
      await writeInBatches(stored.map(s => b => b.update(db.collection('students').doc(s.id), force
        ? { loginPassword: firebase.firestore.FieldValue.delete(), mustChangePassword: true }
        : { loginPassword: firebase.firestore.FieldValue.delete() })));
      logChange('Stored passwords removed', `${stored.length} students${force ? ' · asked to choose new passwords' : ''}`);
      await renderStoredPasswords();
      toast(`Done: ${stored.length} stored password${stored.length === 1 ? '' : 's'} removed.`, 'info');
    } catch (e) {
      setMsg('pw-box-msg', 'Could not remove: ' + e.message, 'error');
      btn.disabled = false; btn.textContent = 'Remove stored passwords';
    }
  });
}

/* ---------- Maintenance: one-time attendance upgrade ---------- */

async function renderMigration() {
  const box = document.getElementById('migration-box');
  let legacy = false;
  try { legacy = !(await db.collection('attendance').limit(1).get()).empty; } catch (e) { legacy = false; }
  const done = settings.migration && settings.migration.attendanceV2;
  box.innerHTML = `
    <p class="help" style="margin-top:0;"><b>Attendance storage upgrade.</b> The new version keeps one record per student per course (instead of one per student per day), which makes every page dramatically lighter on Firebase's free daily limit.</p>
    ${legacy ? `
      <div class="banner ${done ? 'ok' : 'danger'}"><span>${done ? 'Upgrade done. Old-format records are still stored (they are no longer used).' : 'You have attendance in the old format. Run the upgrade once — it is safe to run again.'}</span></div>
      <div class="gap-row">
        <button class="btn btn-primary-sm" id="btn-migrate">${done ? 'Run Upgrade Again' : 'Upgrade Attendance Now'}</button>
        ${done ? '<button class="btn btn-outline" id="btn-delete-legacy">Delete Old-Format Records</button>' : ''}
      </div>`
      : `<div class="banner ok"><span>${done ? 'Upgrade complete — nothing left to do.' : 'No old-format attendance found — nothing to upgrade.'}</span></div>`}
    <div class="form-msg" id="migrate-msg"></div>
    <p class="help" style="margin-top:14px;">Tip: download a <a href="backup.html">backup</a> before maintenance actions.</p>`;
  if (!legacy && !done) saveSettings({ migration: { attendanceV2: true } }).then(s => { settings = s; }).catch(() => {});
  const m = document.getElementById('btn-migrate');
  if (m) m.addEventListener('click', migrate);
  const d = document.getElementById('btn-delete-legacy');
  if (d) d.addEventListener('click', deleteLegacy);
}

async function migrate() {
  const btn = document.getElementById('btn-migrate');
  btn.disabled = true; btn.textContent = 'Upgrading…';
  setMsg('migrate-msg', 'Reading old attendance records…', 'info');
  try {
    const snap = await db.collection('attendance').get();
    const grouped = {};
    snap.forEach(doc => {
      const d = doc.data();
      if (!d.courseCode || !d.rollNumber || !d.date || !d.status) return;
      const key = d.courseCode + '\u0000' + d.rollNumber;
      (grouped[key] = grouped[key] || { courseCode: d.courseCode, rollNumber: d.rollNumber, days: {} }).days[d.date] = d.status;
    });
    const ops = Object.values(grouped).map(g => attendanceWriteOpsForStudent(g.courseCode, g.rollNumber, g.days));
    await writeInBatches(ops, (done, total) => setMsg('migrate-msg', `Writing… ${done} / ${total}`, 'info'));
    settings = await saveSettings({ migration: { attendanceV2: true, migratedAt: new Date().toISOString(), migratedRecords: snap.size } });
    setMsg('migrate-msg', `Done: ${snap.size} old daily records combined into ${ops.length} student-course records. Check a few students' attendance, then you can delete the old-format records.`, 'info');
    toast('Attendance upgraded.', 'ok');
    renderMigration();
  } catch (e) {
    setMsg('migrate-msg', 'Upgrade stopped: ' + e.message + ' — it is safe to click again.', 'error');
    btn.disabled = false; btn.textContent = 'Upgrade Attendance Now';
  }
}

async function deleteLegacy() {
  if (!confirm('Delete all old-format attendance records? The upgraded records are kept. Make sure you checked attendance looks right (and ideally downloaded a backup).')) return;
  setMsg('migrate-msg', 'Deleting old records…', 'info');
  try {
    let total = 0;
    for (;;) {
      const snap = await db.collection('attendance').limit(400).get();
      if (snap.empty) break;
      const batch = db.batch();
      snap.forEach(d => batch.delete(d.ref));
      await batch.commit();
      total += snap.size;
      setMsg('migrate-msg', `Deleted ${total}…`, 'info');
    }
    setMsg('migrate-msg', `Deleted ${total} old-format records.`, 'info');
    renderMigration();
  } catch (e) { setMsg('migrate-msg', 'Could not finish: ' + e.message + ' — click again to continue.', 'error'); }
}


/* ---------- University logo for printouts (v5.0) ---------- */
let logoData = '';
function showLogo() {
  const box = document.getElementById('s-logo-preview');
  box.innerHTML = logoData ? `<img src="${logoData}" alt="University logo">` : '<span class="muted small">No logo</span>';
  document.getElementById('s-logo-remove').classList.toggle('hidden', !logoData);
}
/** Shrinks an image file to at most 320×320 and returns a small data URL (kept inside Settings). */
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { reject(new Error('Choose a PNG or JPG picture.')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 320 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let out = c.toDataURL('image/png');
      if (out.length > 180000) out = c.toDataURL('image/jpeg', 0.85);
      if (out.length > 250000) { reject(new Error('This picture is too detailed — try a simpler logo file.')); return; }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file could not be read as a picture.')); };
    img.src = url;
  });
}
document.getElementById('s-logo-file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { logoData = await shrinkImage(f); showLogo(); toast('Logo ready — click Save Settings to keep it.', 'info'); }
  catch (err) { toast(err.message, 'error'); }
});
document.getElementById('s-logo-remove').addEventListener('click', () => { logoData = ''; showLogo(); toast('Logo removed — click Save Settings.', 'info'); });


/* ---------- Features & Control (v5.0) ---------- */
function renderFeatureSwitches(s) {
  const box = document.getElementById('feature-switches');
  box.innerHTML = FEATURES.map(([k, label, help]) => `
    <label class="switch-row${k === 'studentPortal' ? ' switch-main' : ''}">
      <input type="checkbox" id="ft-${k}" ${featureOn(s, k) ? 'checked' : ''} role="switch">
      <span class="switch" aria-hidden="true"></span>
      <span><b>${h(label)}</b><br><span class="muted small">${h(help)}</span></span>
    </label>`).join('');
  box.querySelectorAll('input').forEach(i => i.addEventListener('change', () => {
    i.closest('.switch-row').classList.toggle('is-off', !i.checked);
    toast('Remember to click Save Settings.', 'info', 2200);
  }));
  box.querySelectorAll('input').forEach(i => i.closest('.switch-row').classList.toggle('is-off', !i.checked));
}
document.getElementById('features-all-on').addEventListener('click', () => {
  document.querySelectorAll('#feature-switches input').forEach(i => { i.checked = true; i.closest('.switch-row').classList.remove('is-off'); });
  toast('All on — click Save Settings.', 'info');
});
