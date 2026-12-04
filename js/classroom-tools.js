// ==========================================================================
// CLASSROOM TOOLS — random picker, group maker, countdown timer.
// Read-only: nothing is written to the database.
// ==========================================================================

let settings, courses = [], students = [], roster = [], absentToday = new Set(), lastGroups = [];
const pickKey = () => 'sc_pick_' + document.getElementById('ct-course').value;

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses, students } = await loadCoursesAndStudents());
  fillCourses();
  document.getElementById('ct-course').addEventListener('change', loadRoster);
  document.getElementById('ct-course-all').addEventListener('change', () => { fillCourses(); loadRoster(); });
  document.getElementById('ct-skip-absent').addEventListener('change', applyRoster);
  document.querySelectorAll('.tabs .tab-btn').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs .tab-btn').forEach(x => x.classList.toggle('active', x === b));
    ['picker', 'groups', 'timer'].forEach(t => document.getElementById('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab));
  }));
  // picker
  document.getElementById('pk-go').addEventListener('click', pick);
  document.getElementById('pk-reset').addEventListener('click', () => { savePicked([]); renderPicker(); document.getElementById('pk-name').textContent = '—'; document.getElementById('pk-roll').textContent = 'Press the button to pick a student'; });
  // groups
  document.getElementById('gr-go').addEventListener('click', groups);
  document.getElementById('gr-copy').addEventListener('click', () => {
    const txt = groupsText();
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Groups copied.', 'ok'), () => toast('Could not copy — select the names and copy them by hand.', 'error'));
  });
  document.getElementById('gr-excel').addEventListener('click', () => {
    const rows = []; lastGroups.forEach((g, i) => g.forEach(s => rows.push({ Group: i + 1, 'Roll Number': s.id, Name: s.name || '' })));
    downloadWorkbook({ Groups: rows }, `Groups-${document.getElementById('ct-course').value}.xlsx`);
  });
  document.getElementById('gr-print').addEventListener('click', () => window.print());
  // timer
  wireTimer();
  await loadRoster();
});

function fillCourses() {
  const all = document.getElementById('ct-course-all').checked;
  const sel = document.getElementById('ct-course'), prev = sel.value;
  const list = courses.filter(c => all || inActiveTerm(c, settings));
  sel.innerHTML = list.length ? courseOptionsHtml(list) : '<option value="">No courses yet</option>';
  if (prev && list.some(c => c.id === prev)) sel.value = prev;
}

async function loadRoster() {
  const code = document.getElementById('ct-course').value;
  absentToday = new Set();
  if (code) {
    try {
      const att = await loadCourseAttendance(code);
      const today = localToday();
      Object.entries(att).forEach(([roll, days]) => {
        const st = days && days[today];
        if (st && !attCountsAsPresent(settings, st) && attRule(settings, st) !== 'excluded') absentToday.add(roll);
      });
    } catch (e) { /* attendance optional */ }
  }
  applyRoster();
}

function applyRoster() {
  const code = document.getElementById('ct-course').value;
  const all = code ? rosterForCourse(students, code) : [];
  const skip = document.getElementById('ct-skip-absent').checked;
  roster = skip ? all.filter(s => !absentToday.has(s.id)) : all;
  document.getElementById('ct-roster-info').textContent = code ? `${roster.length} student${roster.length === 1 ? '' : 's'}${skip && absentToday.size ? ` (${all.length - roster.length} absent today left out)` : ''}` : '';
  renderPicker();
  document.getElementById('gr-out').innerHTML = '';
  document.getElementById('gr-actions').classList.add('hidden');
}

/* ---------------- picker ---------------- */
function picked() { try { return JSON.parse(sessionStorage.getItem(pickKey()) || '[]'); } catch (e) { return []; } }
function savePicked(list) { try { sessionStorage.setItem(pickKey(), JSON.stringify(list)); } catch (e) { } }
function renderPicker() {
  const list = picked();
  document.getElementById('pk-history').innerHTML = list.slice().reverse().map(r => { const s = students.find(x => x.id === r); return `<li>${h(s ? s.name : r)} <span class="muted small mono">${h(r)}</span></li>`; }).join('') || '<li class="muted" style="list-style:none;margin-left:-22px;">Nobody yet.</li>';
  const left = roster.filter(s => !list.includes(s.id)).length;
  document.getElementById('pk-count').textContent = roster.length ? `${roster.length - left} of ${roster.length} have had a turn` : 'No students in this course.';
  document.getElementById('pk-go').disabled = !roster.length;
}
let rolling = false;
function pick() {
  if (rolling || !roster.length) return;
  let list = picked();
  const noRepeat = document.getElementById('pk-norepeat').checked;
  let pool = noRepeat ? roster.filter(s => !list.includes(s.id)) : roster;
  if (!pool.length) { list = []; savePicked(list); pool = roster; toast('Everyone has had a turn — starting a new round.', 'ok'); }
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  const nameEl = document.getElementById('pk-name'), rollEl = document.getElementById('pk-roll');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = () => {
    nameEl.classList.remove('rolling');
    nameEl.textContent = chosen.name || chosen.id; rollEl.textContent = chosen.id;
    list.push(chosen.id); savePicked(list); renderPicker(); rolling = false;
  };
  if (reduce || roster.length < 2) return finish();
  rolling = true; nameEl.classList.add('rolling');
  let k = 0;
  const spin = setInterval(() => {
    const s = roster[Math.floor(Math.random() * roster.length)];
    nameEl.textContent = s.name || s.id; rollEl.textContent = '…';
    if (++k >= 14) { clearInterval(spin); finish(); }
  }, 60);
}

/* ---------------- groups ---------------- */
async function groups() {
  const code = document.getElementById('ct-course').value;
  if (!roster.length) return setMsg('gr-msg', 'No students to group.', 'error');
  const n = Math.floor(Number(document.getElementById('gr-n').value));
  if (!(n >= 1)) return setMsg('gr-msg', 'Type a number of 1 or more.', 'error');
  const mode = document.getElementById('gr-mode').value, method = document.getElementById('gr-method').value;
  setMsg('gr-msg', '');
  let scores = null;
  if (method === 'mixed') {
    const btn = document.getElementById('gr-go'); btn.disabled = true;
    try {
      const course = courses.find(c => c.id === code);
      const gd = await loadCourseGradeData(code);
      const rows = computeGradebook({ course, roster, items: gd.items, marks: gd.marks, adjustments: gd.adjustments, attendance: gd.attendance, settings });
      scores = {}; rows.forEach(r => { if (r.total !== null) scores[r.roll] = r.total; });
      if (!Object.keys(scores).length) setMsg('gr-msg', 'No marks yet for this course, so the groups are random.', 'info');
    } catch (e) { setMsg('gr-msg', 'Could not read marks, so the groups are random: ' + e.message, 'info'); scores = null; }
    finally { btn.disabled = false; }
  }
  lastGroups = makeGroups(roster, mode === 'count' ? { count: n, scores } : { size: n, scores });
  document.getElementById('gr-out').innerHTML = lastGroups.map((g, i) => `<div class="ct-group"><h3>Group ${i + 1} <span class="muted small" style="font-family:var(--font-body);font-weight:400;">· ${g.length}</span></h3>
    <ul>${g.map(s => `<li><span>${h(s.id)}</span>${h(s.name || '')}</li>`).join('')}</ul></div>`).join('');
  document.getElementById('gr-actions').classList.remove('hidden');
  document.getElementById('gr-wa').href = 'https://wa.me/?text=' + encodeURIComponent(groupsText());
  const c = courses.find(x => x.id === code) || {};
  document.getElementById('gr-print-head').innerHTML = brandHeaderHTML(settings, 'Groups', `${code} — ${c.title || ''}`);
}
function groupsText() {
  const code = document.getElementById('ct-course').value;
  return `${code} groups\n\n` + lastGroups.map((g, i) => `Group ${i + 1}:\n` + g.map(s => `- ${s.name || s.id} (${s.id})`).join('\n')).join('\n\n');
}

/* ---------------- timer ---------------- */
let tmLeft = 300, tmTotal = 300, tmTick = null, tmEnd = 0;
function fmtClock(sec) { const s = Math.max(0, Math.ceil(sec)); return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`; }
function wireTimer() {
  const disp = document.getElementById('tm-display');
  document.getElementById('tm-presets').innerHTML = [1, 2, 3, 5, 10, 15, 20].map(m => `<button type="button" class="btn btn-outline" data-min="${m}">${m} min</button>`).join('');
  const set = min => { stop(); tmTotal = tmLeft = Math.round(min * 60); document.getElementById('tm-min').value = min; show(); };
  document.querySelectorAll('#tm-presets button').forEach(b => b.addEventListener('click', () => set(Number(b.dataset.min))));
  document.getElementById('tm-min').addEventListener('change', e => { const v = Number(e.target.value); if (v >= 0 && v <= 180) set(v); });
  document.getElementById('tm-start').addEventListener('click', () => (tmTick ? pause() : start()));
  document.getElementById('tm-reset').addEventListener('click', () => { stop(); tmLeft = tmTotal; show(); });
  document.getElementById('tm-full').addEventListener('click', () => {
    const p = document.getElementById('tm-panel');
    if (document.fullscreenElement) document.exitFullscreen(); else if (p.requestFullscreen) p.requestFullscreen().catch(() => {});
  });
  function show() {
    disp.textContent = fmtClock(tmLeft);
    disp.classList.toggle('low', tmLeft > 0 && tmLeft <= Math.min(60, tmTotal * 0.2));
    disp.classList.toggle('done', tmLeft <= 0 && tmTotal > 0);
    document.getElementById('tm-start').textContent = tmTick ? 'Pause' : tmLeft < tmTotal && tmLeft > 0 ? 'Continue' : 'Start';
  }
  function start() {
    if (tmLeft <= 0) tmLeft = tmTotal;
    if (tmLeft <= 0) return;
    tmEnd = Date.now() + tmLeft * 1000;     // wall clock, so a busy page never makes the timer drift
    tmTick = setInterval(() => {
      tmLeft = (tmEnd - Date.now()) / 1000;
      if (tmLeft <= 0) { tmLeft = 0; stop(); show(); if (document.getElementById('tm-sound').checked) beep(); return; }
      show();
    }, 200);
    show();
  }
  function pause() { tmLeft = Math.max(0, (tmEnd - Date.now()) / 1000); stop(); show(); }
  function stop() { if (tmTick) clearInterval(tmTick); tmTick = null; }
  window.__timer = { set, start, pause, state: () => ({ left: tmLeft, running: !!tmTick }) };   // used by the automatic checks
  show();
}
function beep() {
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const ac = new A();
    [0, 0.35, 0.7].forEach(t => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.25, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t + 0.3);
      o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.3);
    });
  } catch (e) { /* sound is optional */ }
}
