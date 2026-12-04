// ==========================================================================
// TIMETABLE — weekly classes, saved in settings/app.timetable. The admin and
// student dashboards show the next class from it.
// ==========================================================================

let settings, courses = [], slots = [];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

requireAdmin(async (user, adminData) => {
  setUserChip((adminData && adminData.name) || user.email);
  settings = await loadSettings();
  ({ courses } = await loadCoursesAndStudents());
  slots = (Array.isArray(settings.timetable) ? settings.timetable : []).map(s => ({ ...s }));
  const list = courses.filter(c => inActiveTerm(c, settings));
  document.getElementById('tt-course').innerHTML = courseOptionsHtml(list.length ? list : courses);
  document.getElementById('tt-days').innerHTML = DAY_ORDER.map(d => `<label class="check-row"><input type="checkbox" value="${d}"> ${TT_DAYS[d].slice(0, 3)}</label>`).join('');
  wireModal('tt-modal', ['tt-cancel']);
  document.getElementById('tt-add').addEventListener('click', () => openForm(null));
  document.getElementById('tt-form').addEventListener('submit', save);
  document.getElementById('tt-delete').addEventListener('click', remove);
  document.getElementById('tt-print').addEventListener('click', () => window.print());
  document.getElementById('tt-print-head').innerHTML = brandHeaderHTML(settings, 'Weekly Timetable', [settings.institution.teacher, settings.activeTerm].filter(Boolean).join(' · '));
  render();
});

function render() {
  const valid = timetableSlots({ timetable: slots });
  document.getElementById('tt-count').textContent = valid.length ? `${valid.length} class${valid.length === 1 ? '' : 'es'} a week` : '';
  const days = DAY_ORDER.filter(d => d !== 0 || valid.some(s => Number(s.day) === 0));
  const today = new Date().getDay();
  const grid = document.getElementById('tt-grid');
  if (!valid.length) { grid.innerHTML = '<div class="panel" style="grid-column:1/-1;"><div class="empty-state">No classes yet. Click <b>+ Add class</b> — you can choose several days at once (e.g. Mon, Wed, Fri at 09:00).</div></div>'; return; }
  grid.innerHTML = days.map(d => {
    const mine = valid.filter(s => Number(s.day) === d);
    return `<div class="tt-col${d === today ? ' today' : ''}"><h3>${TT_DAYS[d]}${d === today ? ' <span class="badge brass">Today</span>' : ''}</h3>
      ${mine.map(s => { const c = courses.find(x => x.id === s.courseCode) || {};
        return `<button type="button" class="tt-slot" data-id="${h(s.id)}" aria-label="Edit ${h(s.courseCode)} ${TT_DAYS[d]} ${s.start}"><b>${s.start}–${s.end} · ${h(s.courseCode)}</b><span>${h(c.title || '')}${s.room ? ' · ' + h(s.room) : ''}${s.note ? ' · ' + h(s.note) : ''}</span></button>`; }).join('') || '<div class="muted small">Free</div>'}</div>`;
  }).join('');
  grid.querySelectorAll('.tt-slot').forEach(b => b.addEventListener('click', () => openForm(slots.find(s => s.id === b.dataset.id))));
}

function openForm(s) {
  document.getElementById('tt-modal-title').textContent = s ? 'Edit class' : 'Add class';
  document.getElementById('tt-id').value = s ? s.id : '';
  if (s) document.getElementById('tt-course').value = s.courseCode;
  document.querySelectorAll('#tt-days input').forEach(x => { x.checked = s ? Number(x.value) === Number(s.day) : false; x.type = 'checkbox'; });
  document.getElementById('tt-start').value = s ? s.start : '09:00';
  document.getElementById('tt-end').value = s ? s.end : '10:30';
  document.getElementById('tt-room').value = s ? s.room || '' : '';
  document.getElementById('tt-note').value = s ? s.note || '' : '';
  document.getElementById('tt-delete').classList.toggle('hidden', !s);
  setMsg('tt-msg', '');
  openModal('tt-modal');
}

async function persist(next, action, detail) {
  const btns = document.querySelectorAll('#tt-form button'); btns.forEach(b => { b.disabled = true; });
  try {
    settings = await saveSettings({ timetable: next });
    slots = next;
    logChange(action, detail);
    closeModal('tt-modal');
    render();
    toast('Timetable saved.', 'ok');
  } catch (e) { setMsg('tt-msg', 'Could not save: ' + e.message, 'error'); }
  finally { btns.forEach(b => { b.disabled = false; }); }
}

async function save(e) {
  e.preventDefault();
  const id = document.getElementById('tt-id').value;
  const courseCode = document.getElementById('tt-course').value;
  const days = [...document.querySelectorAll('#tt-days input:checked')].map(x => Number(x.value));
  const start = document.getElementById('tt-start').value, end = document.getElementById('tt-end').value;
  const room = document.getElementById('tt-room').value.trim(), note = document.getElementById('tt-note').value.trim();
  if (!courseCode) return setMsg('tt-msg', 'Choose a course.', 'error');
  if (!days.length) return setMsg('tt-msg', 'Tick at least one day.', 'error');
  if (!/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end) || end <= start) return setMsg('tt-msg', 'The end time must be after the start time.', 'error');
  const others = slots.filter(s => s.id !== id);
  const clash = others.filter(s => days.includes(Number(s.day)) && s.start < end && start < s.end);
  if (clash.length && !confirm(`This overlaps with ${clash.map(s => `${s.courseCode} (${TT_DAYS[s.day].slice(0, 3)} ${s.start}–${s.end})`).join(', ')}. Save anyway?`)) return;
  let next;
  if (id) {
    next = slots.map(s => s.id === id ? { ...s, courseCode, day: days[0], start, end, room, note } : s);
    days.slice(1).forEach(d => next.push({ id: 'tt_' + uid(), courseCode, day: d, start, end, room, note }));
  } else {
    next = [...slots, ...days.map(d => ({ id: 'tt_' + uid(), courseCode, day: d, start, end, room, note }))];
  }
  await persist(next, id ? 'Timetable changed' : 'Timetable class added', `${courseCode} ${days.map(d => TT_DAYS[d].slice(0, 3)).join('/')} ${start}–${end}${room ? ' ' + room : ''}`);
}

async function remove() {
  const id = document.getElementById('tt-id').value;
  const s = slots.find(x => x.id === id); if (!s) return;
  if (!confirm(`Remove ${s.courseCode} on ${TT_DAYS[s.day]} ${s.start}–${s.end}?`)) return;
  await persist(slots.filter(x => x.id !== id), 'Timetable class removed', `${s.courseCode} ${TT_DAYS[s.day]} ${s.start}–${s.end}`);
}
