// ==========================================================================
// GRADING + DATA ENGINE — shared by admin and student pages. Load after core.js.
//
//   • Attendance storage (v2): ONE document per student per course
//       attendanceSummary/{COURSE}__{ROLL} = { courseCode, rollNumber,
//                                              days: { 'YYYY-MM-DD': 'present' | ... } }
//     A whole semester of a student's attendance in a course is 1 read
//     instead of ~60 — this is what keeps the app inside Firebase's free
//     50,000-reads/day limit no matter how much data builds up.
//   • Gradebook engine driven by the rules on the Settings page.
//   • Course plan helpers (generate, stats, Excel in/out).
// ==========================================================================

const ATT_COL = 'attendanceSummary';

/* ---------------- Courses & students ---------------- */

async function loadCoursesAndStudents() {
  const [coursesSnap, studentsSnap] = await Promise.all([
    db.collection('courses').get(),
    db.collection('students').get()
  ]);
  const courses = [];
  coursesSnap.forEach(doc => courses.push({ id: doc.id, ...doc.data() }));
  courses.sort((a, b) => (a.title || a.id).localeCompare(b.title || b.id));
  const students = [];
  studentsSnap.forEach(doc => students.push({ id: doc.id, ...doc.data() }));
  students.sort((a, b) => (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id));
  return { courses, students };
}

/** <option>s for a course <select>. opts: { settings, activeOnly, selected } */
function courseOptionsHtml(courses, opts) {
  const o = opts || {};
  let list = courses;
  if (o.activeOnly && o.settings) list = courses.filter(c => inActiveTerm(c, o.settings));
  return list.map(c => `<option value="${h(c.id)}"${o.selected === c.id ? ' selected' : ''}>${h(c.id)} — ${h(c.title || '')}${c.term ? ' (' + h(c.term) + ')' : ''}</option>`).join('');
}

function isActiveStudent(s) { return !s.status || String(s.status).trim().toLowerCase() === 'active'; }

/** Students enrolled in a course. Inactive/graduated students are left out unless includeInactive. */
function rosterForCourse(students, courseCode, opts) {
  const inc = opts && opts.includeInactive;
  return students.filter(s => (s.course || []).includes(courseCode) && (inc || isActiveStudent(s)));
}

function appliesTo(item, roll) {
  return !item.assignTo || item.assignTo === 'all' || (Array.isArray(item.assignTo) && item.assignTo.includes(roll));
}
function resolveAssignees(item, roster) {
  return roster.filter(s => appliesTo(item, s.id));
}

/* ---------------- Attendance (v2 storage) ---------------- */

function attDocId(courseCode, roll) { return sanitizeId(`${courseCode}__${roll}`); }

/** { roll: {date: status} } for one course */
async function loadCourseAttendance(courseCode) {
  const snap = await db.collection(ATT_COL).where('courseCode', '==', courseCode).get();
  const out = {};
  snap.forEach(doc => { const d = doc.data(); out[d.rollNumber] = d.days || {}; });
  return out;
}

/** { courseCode: { roll: {date: status} } } for everything (admin dashboard / reports) */
async function loadAllAttendance() {
  const snap = await db.collection(ATT_COL).get();
  const out = {};
  snap.forEach(doc => {
    const d = doc.data();
    (out[d.courseCode] = out[d.courseCode] || {})[d.rollNumber] = d.days || {};
  });
  return out;
}

/** { courseCode: {date: status} } for one student (student pages) */
async function loadStudentAttendance(roll) {
  const snap = await db.collection(ATT_COL).where('rollNumber', '==', roll).get();
  const out = {};
  snap.forEach(doc => { const d = doc.data(); out[d.courseCode] = d.days || {}; });
  return out;
}

function inRange(date, from, to) {
  if (!date) return !from && !to;
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

/** Applies your Settings rules to a {date: status} map. */
function attendanceStats(days, settings, from, to) {
  const st = { present: 0, absent: 0, leave: 0, late: 0, excused: 0, counts: {}, total: 0, counted: 0, attended: 0, pct: null };
  Object.entries(days || {}).forEach(([date, status]) => {
    if (!status || typeof status !== 'string' || !inRange(date, from, to)) return;
    st.counts[status] = (st.counts[status] || 0) + 1;
    if (ATT_STATUSES.includes(status)) st[status]++;
    st.total++;
    const rule = attRule(settings, status);
    if (rule === 'excluded') return;
    st.counted++;
    if (rule === 'present') st.attended += 1;
    else if (rule === 'half') st.attended += 0.5;
  });
  st.pct = st.counted ? round(st.attended / st.counted * 100, 1) : null;
  return st;
}

/** "P 12 · A 2 · L 1" using your option codes (only options that occur, plus switched-on ones). */
function attCountsText(st, settings) {
  const keys = new Set([...attStatuses(settings, true).map(s => s.key), ...Object.keys(st.counts || {})]);
  return [...keys].map(k => `${attCode(settings, k)} ${(st.counts || {})[k] || 0}`).join(' · ');
}

/** Turns attendance % into the score used by the gradebook (proportional or your bands). */
function attendanceScore(pct, settings) {
  if (pct === null || pct === undefined) return null;
  const a = settings.attendance;
  if (a.scoring !== 'bands') return pct;
  const bands = [...(a.bands || [])].sort((x, y) => y.min - x.min);
  const b = bands.find(b => pct >= Number(b.min));
  return b ? Number(b.score) : 0;
}

/** Firestore write ops for one course/date: statusByRoll = { roll: status | null(remove) } */
function attendanceWriteOps(courseCode, date, statusByRoll) {
  const del = firebase.firestore.FieldValue.delete();
  return Object.entries(statusByRoll).map(([roll, status]) => batch => {
    batch.set(db.collection(ATT_COL).doc(attDocId(courseCode, roll)), {
      courseCode, rollNumber: roll, days: { [date]: status ? status : del }
    }, { merge: true });
  });
}

/** Write ops for many dates of one student (bulk monthly upload). daysMap = {date: status} */
function attendanceWriteOpsForStudent(courseCode, roll, daysMap) {
  return batch => batch.set(db.collection(ATT_COL).doc(attDocId(courseCode, roll)), {
    courseCode, rollNumber: roll, days: daysMap
  }, { merge: true });
}

/* ---------------- Letter grades ---------------- */

function gradeFor(pct, settings) {
  if (pct === null || pct === undefined || isNaN(pct)) return { grade: '—', gp: null };
  const scale = [...settings.grading.scale].sort((a, b) => b.min - a.min);
  const row = scale.find(r => pct >= Number(r.min)) || scale[scale.length - 1];
  return { grade: row ? row.grade : '—', gp: row ? Number(row.gp) : null };
}
function letterGrade(pct, settings) { return gradeFor(pct, settings || (typeof _settingsCache !== 'undefined' && _settingsCache) || DEFAULT_SETTINGS).grade; }

/* ---------------- Gradebook engine ---------------- */

/** Everything needed to grade one course (4 queries). */
async function loadCourseGradeData(courseCode) {
  const [itemsSnap, marksSnap, adjSnap, attendance] = await Promise.all([
    db.collection('gradeItems').where('courseCode', '==', courseCode).get(),
    db.collection('gradeMarks').where('courseCode', '==', courseCode).get(),
    db.collection('gradebookAdjustments').where('courseCode', '==', courseCode).get(),
    loadCourseAttendance(courseCode)
  ]);
  const items = itemsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const marks = marksSnap.docs.map(d => d.data());
  const adjustments = {};
  adjSnap.forEach(d => { adjustments[d.data().rollNumber] = d.data(); });
  return { items, marks, adjustments, attendance };
}

function countsInGrade(item) { return item.countInGrade !== false && Number(item.totalMarks) > 0; }

/* ---------------- Grading categories (v5.1) ----------------
// Settings → Grading lists the categories that make up a course total, each
// with its marks (weight). Weights are MARKS: Attendance 10 + Assignments 10
// + Presentations 5 + Mid-term 25 = a total out of 50. Nothing has to add up
// to 100. A category can be kept in the list but switched off ("Count in
// total" unticked), e.g. the external examiner's 50 marks.
//   settings.grading.categories = [{ key, label, counted }]   (order = display order)
//   settings.grading.defaultWeights = { key: marks }          (course.gradeWeights overrides)
// The six built-in categories always exist (they can be switched off or set to 0);
// an assessment counts in its own type's category unless item.category names another.
*/
const BUILTIN_CATEGORIES = ['attendance', ...GRADE_TYPES];
function gradeCategories(settings) {
  const stored = (settings && settings.grading && Array.isArray(settings.grading.categories)) ? settings.grading.categories : [];
  const out = [], seen = new Set();
  stored.forEach(c => {
    if (!c || !c.key || seen.has(c.key)) return;
    seen.add(c.key);
    out.push({ key: String(c.key), label: String(c.label || TYPE_LABEL_PLURAL[c.key] || c.key), counted: c.counted !== false, builtin: BUILTIN_CATEGORIES.includes(c.key) });
  });
  BUILTIN_CATEGORIES.forEach(k => { if (!seen.has(k)) out.push({ key: k, label: TYPE_LABEL_PLURAL[k], counted: true, builtin: true }); });
  return out;
}
function categoryLabel(settings, key) { const c = gradeCategories(settings).find(x => x.key === key); return c ? c.label : (TYPE_LABEL_PLURAL[key] || key); }
/** The category an assessment counts in: its own choice if that category exists, else its type. */
function itemCategory(item, cats) {
  return item.category && cats.some(c => c.key === item.category && c.key !== 'attendance') ? item.category : item.type;
}
/** Categories that count for this course: switched on and given marks > 0. */
function countedCategories(course, settings) {
  const w = weightsFor(course, settings);
  return gradeCategories(settings).filter(c => c.counted && Number(w[c.key]) > 0).map(c => ({ ...c, weight: Number(w[c.key]) }));
}
/** Total marks of the counted categories (e.g. 50). */
function courseFullTotal(course, settings) {
  return round(countedCategories(course, settings).reduce((a, c) => a + c.weight, 0), 4) || 0;
}

/**
 * Computes gradebook rows.
 * args: { course, roster, items, marks, adjustments, attendance:{roll:days}, settings, from, to, today }
 * Per row: comps[key] = category % · compMarks[key] = marks out of the category's weight ·
 *   earned / possible = marks so far / marks assessed so far · totalMarks out of fullTotal ·
 *   total = % (of fullTotal) · grade, gp, passed.
 * Bonus / negative are marks on the full total (with a total of 100, 1 mark = 1%).
 * adjustments[roll].overrides = { categoryKey: marks } replaces the calculated marks for that category.
 */
function computeGradebook(args) {
  const { course, roster, items, marks, settings } = args;
  const adjustments = args.adjustments || {};
  const attendance = args.attendance || {};
  const today = args.today || localToday();
  const from = args.from || '', to = args.to || '';
  const g = settings.grading;
  const dec = Number(g.decimals ?? 1);
  const cats = gradeCategories(settings);
  const counted = countedCategories(course, settings);
  const fullTotal = counted.reduce((a, c) => a + c.weight, 0);
  const itemCats = counted.filter(c => c.key !== 'attendance');

  const countedItems = items.filter(it => countsInGrade(it) && inRange(it.dueDate, from, to));
  const itemsByCat = {};
  itemCats.forEach(c => { itemsByCat[c.key] = []; });
  countedItems.forEach(it => { const k = itemCategory(it, cats); if (itemsByCat[k]) itemsByCat[k].push(it); });
  const markIndex = {};
  marks.forEach(m => { markIndex[m.itemId + '|' + m.rollNumber] = m; });
  const hasMark = m => m && m.marksObtained !== null && m.marksObtained !== undefined && m.marksObtained !== '' && !isNaN(Number(m.marksObtained));

  // A category is "available" once at least one of its items has a mark (or, for attendance, a counted class).
  const available = {};
  itemCats.forEach(c => { available[c.key] = itemsByCat[c.key].some(it => marks.some(m => m.itemId === it.id && hasMark(m))); });
  available.attendance = Object.values(attendance).some(days => attendanceStats(days, settings, from, to).counted > 0);

  return roster.map(s => {
    const att = attendanceStats(attendance[s.id] || {}, settings, from, to);
    const adj = adjustments[s.id] || {};
    const ov = (adj.overrides && typeof adj.overrides === 'object') ? adj.overrides : {};
    const comps = { attendance: attendanceScore(att.pct, settings) };
    const counts = {}, compMarks = {}, overridden = {};
    itemCats.forEach(c => {
      const t = c.key;
      let entries = [];
      itemsByCat[t].forEach(it => {
        if (!appliesTo(it, s.id)) return;
        const m = markIndex[it.id + '|' + s.id];
        const total = Number((m && m.totalMarks) || it.totalMarks);
        if (!(total > 0)) return;
        if (hasMark(m)) entries.push({ obt: Math.max(0, Number(m.marksObtained)), total });
        else if ((g.blankMarks === 'zero' && it.dueDate && it.dueDate < today) || g.blankMarks === 'zeroAlways') entries.push({ obt: 0, total });
      });
      const drop = Number((g.dropLowest || {})[t] || 0);
      if (drop > 0 && entries.length > drop) entries = entries.sort((a, b) => a.obt / a.total - b.obt / b.total).slice(drop);
      counts[t] = entries.length;
      if (!entries.length) { comps[t] = null; return; }
      comps[t] = g.aggregation === 'sum'
        ? entries.reduce((a, e) => a + e.obt, 0) / entries.reduce((a, e) => a + e.total, 0) * 100
        : entries.reduce((a, e) => a + e.obt / e.total * 100, 0) / entries.length;
    });

    let earned = 0, possible = 0;
    counted.forEach(c => {
      const k = c.key, w = c.weight;
      const o = ov[k];
      if (o !== undefined && o !== null && o !== '' && !isNaN(Number(o))) {
        const mk = Math.max(0, Math.min(w, Number(o)));
        overridden[k] = true; comps[k] = mk / w * 100; compMarks[k] = mk;
        possible += w; earned += mk;
        return;
      }
      const v = comps[k];
      compMarks[k] = v === null || v === undefined ? null : w * v / 100;
      if (g.missingComponent === 'zero') {
        possible += w; earned += w * (v || 0) / 100;
        if (compMarks[k] === null) compMarks[k] = 0;
      } else if (available[k] && v !== null && v !== undefined) {
        possible += w; earned += w * v / 100;
      }
    });
    const base = possible > 0 ? earned / possible * 100 : null;
    const bonus = Number(adj.bonusMarks || 0), negative = Number(adj.negativeMarks || 0);
    const adjPct = fullTotal > 0 ? (bonus - negative) / fullTotal * 100 : 0;
    const exact = base === null && !bonus && !negative ? null : Math.max(0, Math.min(100, (base || 0) + adjPct));
    const total = round(exact, dec);
    const gr = gradeFor(total, settings);
    Object.keys(compMarks).forEach(k => { compMarks[k] = round(compMarks[k], dec); });
    return {
      roll: s.id, name: s.name || '', phone: s.phone || '', student: s,
      att, attPct: att.pct, attScore: comps.attendance,
      comps, compMarks, counts, overridden,
      earned: round(earned, dec), possible: round(possible, dec),
      weighted: round(base, dec), bonus, negative,
      fullTotal: round(fullTotal, 4), totalMarks: exact === null ? null : round(exact * fullTotal / 100, dec),
      total, grade: gr.grade, gp: gr.gp,
      passed: total !== null && total >= Number(g.passMark),
      attWarn: att.pct !== null && att.pct < Number(settings.attendance.warningThreshold)
    };
  });
}
/** "38.5 / 50" */
function marksText(r) { return r.totalMarks === null || r.totalMarks === undefined ? '—' : `${r.totalMarks} / ${r.fullTotal}`; }

/* ---------------- Bulk marks template ---------------- */

function downloadMarksTemplate(item, assignees) {
  const header = ['Roll Number', 'Name', `Marks (out of ${item.totalMarks})`, 'Remarks'];
  const rows = assignees.map(s => [s.id, s.name || '', '', '']);
  downloadWorkbook({ Marks: { aoa: [header, ...rows] } }, `marks-template-${sanitizeId(item.title || 'marks')}.xlsx`);
}

async function importMarksFile(file, item) {
  const rows = await readSheet(file, { header: true });
  const ops = [];
  rows.slice(1).forEach(row => {
    const roll = String(row[0] || '').trim();
    if (!roll) return;
    const marksRaw = row[2];
    const remarks = String(row[3] || '').trim();
    const marksObtained = (marksRaw === '' || marksRaw === undefined) ? null : Number(marksRaw);
    if (marksObtained !== null && isNaN(marksObtained)) return;
    ops.push(batch => batch.set(db.collection('gradeMarks').doc(`${item.id}__${roll}`), {
      itemId: item.id, type: item.type, courseCode: item.courseCode,
      rollNumber: roll, marksObtained, totalMarks: item.totalMarks, remarks
    }, { merge: true }));
  });
  const r = await writeInBatches(ops);
  return r.count;
}

/* ---------------- Course plans ---------------- */

const PLAN_TYPES = ['lecture', 'revision', 'midterm', 'final', 'holiday', 'other'];
const PLAN_TYPE_LABEL = { lecture: 'Lecture', revision: 'Revision', midterm: 'Mid-Term', final: 'Final', holiday: 'Holiday', other: 'Other' };
const TEACH_TYPES = ['lecture', 'revision'];

function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }

/** Builds an empty semester skeleton: weeks × meeting days, with exam weeks marked. */
function generatePlanSessions(cfg) {
  const start = cfg.startDate;
  const startDow = weekdayOf(start);
  const days = [...(cfg.meetingDays || [])].map(Number)
    .sort((a, b) => ((a - startDow + 7) % 7) - ((b - startDow + 7) % 7));
  const sessions = [];
  for (let w = 1; w <= Number(cfg.weeks); w++) {
    const weekStart = addDays(start, (w - 1) * 7);
    days.forEach((dow, i) => {
      const date = addDays(weekStart, (dow - startDow + 7) % 7);
      let type = 'lecture', topic = '';
      if (w === Number(cfg.midtermWeek)) { type = 'midterm'; topic = 'Mid-Semester Examination'; }
      if (w === Number(cfg.finalWeek)) { type = 'final'; topic = 'Final-Semester Examination'; }
      sessions.push({ id: uid(), week: w, session: i + 1, plannedDate: date, type, topic, details: '', covered: false, coveredOn: null });
    });
  }
  return sessions;
}

function sortSessions(sessions) {
  return [...sessions].sort((a, b) => (a.week - b.week) || ((a.plannedDate || '').localeCompare(b.plannedDate || '')) || ((a.session || 0) - (b.session || 0)));
}

/** Coverage numbers for meters/graphs. */
function planStats(plan, today) {
  const t = today || localToday();
  const sessions = sortSessions(plan.sessions || []);
  const teach = sessions.filter(s => TEACH_TYPES.includes(s.type));
  const covered = teach.filter(s => s.covered).length;
  const expected = teach.filter(s => s.plannedDate && s.plannedDate <= t).length;
  const total = teach.length;
  const weeks = Math.max(Number(plan.weeks || 0), ...sessions.map(s => s.week || 0), 1);
  const next = teach.find(s => !s.covered) || null;
  const upcoming = sessions.find(s => s.plannedDate && s.plannedDate >= t);
  const currentWeek = upcoming ? upcoming.week : (sessions.length ? sessions[sessions.length - 1].week : 1);
  const exams = sessions.filter(s => s.type === 'midterm' || s.type === 'final');
  const nextExam = exams.find(s => s.plannedDate && s.plannedDate >= t) || null;

  // Burn-up: cumulative % planned vs actually covered, per week
  const plannedCum = [], actualCum = [];
  const startDate = plan.startDate || (sessions[0] && sessions[0].plannedDate);
  const weekOfDate = d => startDate && d ? Math.floor(daysBetween(startDate, d) / 7) + 1 : null;
  for (let w = 1; w <= weeks; w++) {
    const p = teach.filter(s => s.week <= w).length;
    plannedCum.push(total ? round(p / total * 100, 1) : 0);
  }
  const lastActualWeek = Math.min(weeks, Math.max(1, weekOfDate(t) || currentWeek));
  for (let w = 1; w <= weeks; w++) {
    if (w > lastActualWeek) { actualCum.push(null); continue; }
    const c = teach.filter(s => s.covered && (weekOfDate(s.coveredOn) || s.week) <= w).length;
    actualCum.push(total ? round(c / total * 100, 1) : 0);
  }
  return {
    total, covered, expected, remaining: total - covered,
    pct: total ? round(covered / total * 100, 1) : 0,
    expectedPct: total ? round(expected / total * 100, 1) : 0,
    pace: covered - expected,
    next, nextExam, currentWeek, weeks, plannedCum, actualCum,
    midtermWeek: Number(plan.midtermWeek) || null, finalWeek: Number(plan.finalWeek) || null
  };
}

function paceInfo(stats) {
  if (!stats.total) return { label: 'No topics yet', cls: 'neutral' };
  if (stats.covered >= stats.total) return { label: 'Course complete', cls: 'ok' };
  if (stats.pace >= 0) return { label: stats.pace === 0 ? 'On track' : `${stats.pace} ahead`, cls: 'ok' };
  if (stats.pace >= -2) return { label: `${-stats.pace} behind`, cls: 'warn' };
  return { label: `${-stats.pace} behind`, cls: 'danger' };
}

async function loadPlans(codes) {
  const out = {};
  if (codes) {
    const docs = await getWhereIn('coursePlans', firebase.firestore.FieldPath.documentId(), codes);
    docs.forEach(d => { out[d.id] = { id: d.id, ...d.data() }; });
  } else {
    const snap = await db.collection('coursePlans').get();
    snap.forEach(d => { out[d.id] = { id: d.id, ...d.data() }; });
  }
  return out;
}

function planToSheetRows(plan) {
  let lec = 0;
  return sortSessions(plan.sessions || []).map(s => {
    const isTeach = TEACH_TYPES.includes(s.type);
    if (isTeach) lec++;
    return {
      'Week': s.week, 'Session': s.session || '', 'Lecture No.': isTeach ? lec : '',
      'Date': s.plannedDate || '', 'Day': s.plannedDate ? WEEKDAY_SHORT[weekdayOf(s.plannedDate)] : '',
      'Type': PLAN_TYPE_LABEL[s.type] || s.type, 'Topic': s.topic || '', 'Details': s.details || '',
      'Covered': s.covered ? 'Yes' : 'No', 'Covered On': s.coveredOn || ''
    };
  });
}

function parsePlanType(v) {
  const s = String(v || '').toLowerCase();
  if (!s) return 'lecture';
  if (s.includes('mid')) return 'midterm';
  if (s.includes('final')) return 'final';
  if (s.includes('holi') || s.includes('off') || s.includes('break') || s.includes('vacat')) return 'holiday';
  if (s.includes('revis') || s.includes('review')) return 'revision';
  if (s.includes('lect') || s.includes('class') || s.includes('teach')) return 'lecture';
  return 'other';
}
function parseYes(v) { return /^(y|yes|true|1|✓|✔|done|covered|taught)$/i.test(String(v || '').trim()); }

/** Rows from an uploaded Excel plan → sessions (keeps coverage of matching old topics). */
function sheetRowsToSessions(rows, oldSessions) {
  const old = oldSessions || [];
  const sessions = [];
  const perWeek = {};
  rows.forEach(r => {
    const topic = String(pickCol(r, ['Topic', 'Topics', 'Lecture Topic', 'Content', 'Title']) || '').trim();
    const week = Number(pickCol(r, ['Week', 'Week No', 'Week #', 'Wk'])) || 0;
    const date = excelToISODate(pickCol(r, ['Date', 'Planned Date', 'Lecture Date']));
    const type = parsePlanType(pickCol(r, ['Type', 'Kind', 'Category']));
    const details = String(pickCol(r, ['Details', 'Subtopics', 'Sub Topics', 'Description', 'Notes', 'Reading']) || '').trim();
    if (!topic && !date && !week) return;
    const w = week || (sessions.length ? sessions[sessions.length - 1].week : 1);
    perWeek[w] = (perWeek[w] || 0) + 1;
    const sess = Number(pickCol(r, ['Session', 'Day No', 'Class', 'Lecture in Week'])) || perWeek[w];
    const coveredRaw = pickCol(r, ['Covered', 'Done', 'Taught', 'Status']);
    let covered = parseYes(coveredRaw);
    let coveredOn = excelToISODate(pickCol(r, ['Covered On', 'Taught On', 'Completed On'])) || null;
    if (coveredRaw === '' && topic) {
      const match = old.find(o => o.covered && o.week === w && (o.topic || '').trim().toLowerCase() === topic.toLowerCase());
      if (match) { covered = true; coveredOn = coveredOn || match.coveredOn; }
    }
    if (covered && !coveredOn) coveredOn = date || localToday();
    sessions.push({ id: uid(), week: w, session: sess, plannedDate: date, type, topic, details, covered, coveredOn: covered ? coveredOn : null });
  });
  return sortSessions(sessions);
}

function planTemplateWorkbook(plan, course) {
  const rows = planToSheetRows(plan);
  const info = [
    ['How to use this course plan template'],
    [''],
    ['1. Fill the "Topic" column for every Lecture row (and "Details" for subtopics/readings if you like).'],
    ['2. Type can be: Lecture, Revision, Mid-Term, Final, Holiday, Other. Only Lecture and Revision rows count toward "% course covered".'],
    ['3. You can change Dates, add rows, delete rows, or move topics between weeks — the app re-reads everything on upload.'],
    ['4. Dates can be typed as YYYY-MM-DD or DD/MM/YYYY.'],
    ['5. "Covered" = Yes/No. Usually leave it — you will tick topics in the app after each lecture.'],
    ['6. Upload this file back on the Course Plans page → "Upload Excel".'],
    [''],
    ['Course', `${course.id} — ${course.title || ''}`],
    ['Semester start', plan.startDate || ''],
    ['Mid-term week', plan.midtermWeek || ''],
    ['Final week', plan.finalWeek || '']
  ];
  return { 'Course Plan': rows, 'Instructions': { aoa: info } };
}

/* ==========================================================================
   OBE — CLO attainment (v5.0)
   A CLO score for a student = marks obtained ÷ marks available, over every
   assessment mapped to that CLO (an assessment mapped to two CLOs counts
   fully for both). A student "attains" a CLO at or above the threshold
   (default 50%). A CLO is "achieved" by the class when at least the target
   share of assessed students attain it (default 60%).
   ========================================================================== */
const OBE_DEFAULTS = { threshold: 50, target: 60 };
const BLOOM_LEVELS = ['', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'A1', 'A2', 'A3', 'A4', 'A5'];

function obeFor(course) {
  const o = (course && course.obe) || {};
  const num = (v, d) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? d : Math.max(0, Math.min(100, Number(v))));
  return { threshold: num(o.threshold, OBE_DEFAULTS.threshold), target: num(o.target, OBE_DEFAULTS.target) };
}

/**
 * args: { clos:[{id,code,text,plo,level}], items, marks, roster, threshold, target, blankZero, today }
 * returns { students:[{roll,name,clo:{id:{pct,attained,obt,total}}, attainedCount, assessedCount}],
 *           clos:[{...clo, items, assessed, attained, avg, attainPct, status}], plos:[{plo, clos, attainPct, status}] }
 */
function computeAttainment(args) {
  const clos = (args.clos || []).filter(c => c && c.id);
  const roster = args.roster || [];
  const threshold = Number(args.threshold ?? OBE_DEFAULTS.threshold);
  const target = Number(args.target ?? OBE_DEFAULTS.target);
  const today = args.today || localToday();
  const markIndex = {};
  (args.marks || []).forEach(m => { markIndex[m.itemId + '|' + m.rollNumber] = m; });
  const mapped = {};
  clos.forEach(c => { mapped[c.id] = (args.items || []).filter(it => Array.isArray(it.clos) && it.clos.includes(c.id) && Number(it.totalMarks) > 0); });

  const students = roster.map(s => {
    const res = {};
    let attainedCount = 0, assessedCount = 0;
    clos.forEach(c => {
      let obt = 0, total = 0, n = 0;
      mapped[c.id].forEach(it => {
        if (!appliesTo(it, s.id)) return;
        const m = markIndex[it.id + '|' + s.id];
        const tot = Number((m && m.totalMarks) || it.totalMarks);
        if (!(tot > 0)) return;
        if (m && m.marksObtained !== null && m.marksObtained !== undefined && m.marksObtained !== '' && !isNaN(Number(m.marksObtained))) {
          obt += Math.max(0, Math.min(tot, Number(m.marksObtained))); total += tot; n++;
        } else if (args.blankZero && it.dueDate && it.dueDate < today) {
          total += tot; n++;
        }
      });
      const pct = n && total > 0 ? obt / total * 100 : null;
      const attained = pct === null ? null : pct >= threshold - 1e-9;
      if (pct !== null) { assessedCount++; if (attained) attainedCount++; }
      res[c.id] = { pct: round(pct, 1), attained, obt: round(obt, 2), total: round(total, 2) };
    });
    return { roll: s.id, name: s.name || '', clo: res, attainedCount, assessedCount };
  });

  const cloRows = clos.map(c => {
    const vals = students.map(s => s.clo[c.id]).filter(v => v.pct !== null);
    const attained = vals.filter(v => v.attained).length;
    const avg = vals.length ? vals.reduce((a, v) => a + v.pct, 0) / vals.length : null;
    const attainPct = vals.length ? attained / vals.length * 100 : null;
    const status = !mapped[c.id].length ? 'unmapped' : attainPct === null ? 'no-data' : attainPct >= target - 1e-9 ? 'achieved' : 'not-achieved';
    return { ...c, items: mapped[c.id].map(it => it.id), assessed: vals.length, attained, avg: round(avg, 1), attainPct: round(attainPct, 1), status };
  });

  const ploMap = {};
  cloRows.forEach(c => { const p = String(c.plo || '').trim(); if (p) (ploMap[p] = ploMap[p] || []).push(c); });
  const plos = Object.keys(ploMap).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(p => {
    const withData = ploMap[p].filter(c => c.attainPct !== null);
    const attainPct = withData.length ? withData.reduce((a, c) => a + c.attainPct, 0) / withData.length : null;
    return { plo: p, clos: ploMap[p].map(c => c.code), attainPct: round(attainPct, 1), status: attainPct === null ? 'no-data' : attainPct >= target - 1e-9 ? 'achieved' : 'not-achieved' };
  });
  return { students, clos: cloRows, plos, threshold, target };
}

/* ---- shared report HTML (Outcomes page + Course File) ---- */
const OBE_STATUS = { achieved: ['Achieved', 'ok'], 'not-achieved': ['Not achieved', 'danger'], 'no-data': ['No marks yet', 'neutral'], unmapped: ['No assessment mapped', 'warn'] };
function obeBadge(st) { const [t, c] = OBE_STATUS[st] || ['—', 'neutral']; return `<span class="badge ${c}">${t}</span>`; }
function obePctCell(v, attained) { return v === null ? '<span class="muted">—</span>' : `<span class="${attained ? 'cell-ok' : 'cell-danger'}">${v}%</span>`; }

function attainmentHTML(r, opts) {
  const achieved = r.clos.filter(x => x.status === 'achieved').length;
  const withData = r.clos.filter(x => x.status === 'achieved' || x.status === 'not-achieved').length;
  let html = `<div class="stat-grid">
    <div class="stat-card"><div class="stat-label">CLOs achieved</div><div class="stat-value ${withData && achieved === withData ? 'ok' : withData ? 'warn' : ''}">${achieved} / ${r.clos.length}</div></div>
    <div class="stat-card"><div class="stat-label">Students</div><div class="stat-value">${r.students.length}</div></div>
    <div class="stat-card"><div class="stat-label">Attain at</div><div class="stat-value">${r.threshold}%</div></div>
    <div class="stat-card"><div class="stat-label">Class target</div><div class="stat-value">${r.target}%</div></div></div>
  <div class="table-panel" style="margin-top:14px;"><table class="data-table compact">
    <thead><tr><th>CLO</th><th>Statement</th><th>Level</th><th>PLO</th><th class="c">Assessments</th><th class="c">Assessed</th><th class="r">Class average</th><th class="r">Students attaining</th><th>Result</th></tr></thead><tbody>
    ${r.clos.map(x => `<tr><td class="mono"><b>${h(x.code)}</b></td><td>${h(x.text)}</td><td>${h(x.level || '—')}</td><td>${h(x.plo || '—')}</td>
      <td class="c">${x.items.length}</td><td class="c">${x.assessed}</td><td class="r num">${x.avg === null ? '—' : x.avg + '%'}</td>
      <td class="r num">${x.attainPct === null ? '—' : `${x.attained} of ${x.assessed} (${x.attainPct}%)`}</td><td>${obeBadge(x.status)}</td></tr>`).join('')}
    </tbody></table></div>`;
  const chartVals = r.clos.map(x => x.attainPct === null ? 0 : x.attainPct);
  if (r.clos.some(x => x.attainPct !== null)) {
    html += `<div class="panel" style="margin-top:14px;"><h3>% of students attaining each CLO <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— target ${r.target}%</span></h3>
      ${columnChartSVG({ labels: r.clos.map(x => x.code), values: chartVals.map(v => Math.round(v)), colors: r.clos.map(x => x.status === 'achieved' ? 'var(--success)' : x.status === 'not-achieved' ? 'var(--danger)' : 'var(--hairline)'), max: 100, line: r.target, lineLabel: 'Target ' + r.target + '%', label: '% of students attaining each CLO' })}</div>`;
  }
  if (r.plos.length) {
    html += `<div class="table-panel" style="margin-top:14px;"><table class="data-table compact"><thead><tr><th>PLO</th><th>Supported by</th><th class="r">Attainment (average of its CLOs)</th><th>Result</th></tr></thead><tbody>
      ${r.plos.map(p => `<tr><td class="mono"><b>${h(p.plo)}</b></td><td>${h(p.clos.join(', '))}</td><td class="r num">${p.attainPct === null ? '—' : p.attainPct + '%'}</td><td>${obeBadge(p.status)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (!opts || opts.students !== false) {
    html += `<div class="table-panel" style="margin-top:14px;"><table class="data-table compact"><thead><tr><th>Roll No.</th><th>Name</th>
      ${r.clos.map(x => `<th class="r">${h(x.code)}</th>`).join('')}<th class="c">Attained</th></tr></thead><tbody>
      ${r.students.length ? r.students.map(s => `<tr><td class="mono">${h(s.roll)}</td><td>${h(s.name)}</td>
        ${r.clos.map(x => `<td class="r num">${obePctCell(s.clo[x.id].pct, s.clo[x.id].attained)}</td>`).join('')}
        <td class="c">${s.assessedCount ? `${s.attainedCount} / ${s.assessedCount}` : '—'}</td></tr>`).join('')
        : `<tr><td colspan="${r.clos.length + 3}"><div class="empty-state">No active students enrolled in this course.</div></td></tr>`}
      </tbody></table></div>
      <p class="help" style="margin-top:8px;">Green = attained (at or above ${r.threshold}%), red = not yet. "—" = no mapped assessment marked for that student. CLO score = marks obtained ÷ marks available on every assessment ticked for that CLO.</p>`;
  }
  return html;
}


/* ==========================================================================
   Course feedback (v5.0) — anonymous surveys
   ========================================================================== */
const FEEDBACK_SCALE = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];
const DEFAULT_FEEDBACK_QUESTIONS = [
  ['rating', 'The course objectives and outcomes were made clear at the start.'],
  ['rating', 'The course was well organised and followed the plan.'],
  ['rating', 'The teacher explained the topics clearly.'],
  ['rating', 'The teacher came to class prepared and on time.'],
  ['rating', 'The teacher encouraged questions and participation.'],
  ['rating', 'Quizzes, assignments and exams matched what was taught.'],
  ['rating', 'Marks and feedback on my work were fair and timely.'],
  ['rating', 'Course materials (notes, slides, books) were useful.'],
  ['rating', 'The workload was reasonable for the credit hours.'],
  ['rating', 'Overall, I am satisfied with this course.'],
  ['text', 'What did you like most about this course?'],
  ['text', 'What should be improved?']
];
function defaultFeedbackQuestions() {
  return DEFAULT_FEEDBACK_QUESTIONS.map(([type, text], i) => ({ id: 'q' + (i + 1), type, text }));
}

/** Per-question averages (1–5), distributions and comments. Ignores invalid answers. */
function summarizeFeedback(survey, responses) {
  const qs = (survey && survey.questions) || [];
  const rs = responses || [];
  const questions = qs.map(q => {
    if (q.type === 'text') {
      const comments = rs.map(r => String(((r.answers || {})[q.id]) ?? '').trim()).filter(Boolean);
      return { ...q, comments, n: comments.length };
    }
    const dist = [0, 0, 0, 0, 0];
    rs.forEach(r => {
      const v = Number((r.answers || {})[q.id]);
      if (Number.isInteger(v) && v >= 1 && v <= 5) dist[v - 1]++;
    });
    const n = dist.reduce((a, b) => a + b, 0);
    const avg = n ? dist.reduce((a, c, i) => a + c * (i + 1), 0) / n : null;
    return { ...q, dist, n, avg: round(avg, 2), pct: avg === null ? null : round((avg - 1) / 4 * 100, 1) };
  });
  const rated = questions.filter(q => q.type !== 'text' && q.avg !== null);
  const overall = rated.length ? rated.reduce((a, q) => a + q.avg, 0) / rated.length : null;
  return { responses: rs.length, questions, overall: round(overall, 2), overallPct: overall === null ? null : round((overall - 1) / 4 * 100, 1) };
}
/** Shuffles a copy (so comments are not shown in the order they arrived). */
function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ==========================================================================
   Classroom tools (v5.0): fair groups
   opts: { size } or { count }, optional scores {id: number} for mixed-ability
   (strongest students spread across groups in a "snake" order).
   Group sizes never differ by more than one.
   ========================================================================== */
function makeGroups(people, opts) {
  const list = people || [], n = list.length, o = opts || {};
  if (!n) return [];
  const count = o.count ? Math.max(1, Math.min(n, Math.floor(Number(o.count)) || 1))
    : Math.max(1, Math.ceil(n / Math.max(1, Math.floor(Number(o.size)) || 1)));
  let order;
  if (o.scores) {
    const sc = p => o.scores[p.id];
    const known = shuffled(list.filter(p => typeof sc(p) === 'number' && !isNaN(sc(p)))).sort((a, b) => sc(b) - sc(a));
    order = [...known, ...shuffled(list.filter(p => !(typeof sc(p) === 'number' && !isNaN(sc(p)))))];
  } else order = shuffled(list);
  const groups = Array.from({ length: count }, () => []);
  order.forEach((p, i) => {
    const round = Math.floor(i / count), pos = i % count;
    groups[o.scores && round % 2 ? count - 1 - pos : pos].push(p);
  });
  return groups;
}

/* ==========================================================================
   Merit list (v5.0): positions with ties ("1, 1, 3" — standard competition
   ranking). Rows without a score are left out.
   ========================================================================== */
function rankRows(rows, scoreOf) {
  const scored = rows.filter(r => { const v = scoreOf(r); return typeof v === 'number' && !isNaN(v); })
    .sort((a, b) => scoreOf(b) - scoreOf(a));
  let last = null, pos = 0;
  return scored.map((r, i) => {
    const v = scoreOf(r);
    if (last === null || Math.abs(v - last) > 1e-9) { pos = i + 1; last = v; }
    return { ...r, position: pos };
  });
}
/** Term GPA from per-course results [{gp, creditHours, total}] (courses without a result are skipped). */
function termGPA(results) {
  const used = results.filter(r => r.total !== null && r.total !== undefined && Number(r.creditHours) > 0 && r.gp !== null && r.gp !== undefined && !isNaN(Number(r.gp)));
  const ch = used.reduce((a, r) => a + Number(r.creditHours), 0);
  return ch ? round(used.reduce((a, r) => a + Number(r.gp) * Number(r.creditHours), 0) / ch, 2) : null;
}
function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

/* ==========================================================================
   Rubrics (v5.0): "Criterion | marks" — one per line. The criteria marks
   must add up to the item's total; the total is then worked out per student.
   ========================================================================== */
function parseRubric(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const criteria = [], errors = [];
  lines.forEach((l, i) => {
    const m = l.match(/^(.*?)\s*[|:\t]\s*([0-9]+(?:\.[0-9]+)?)\s*$/);
    if (!m || !m[1].trim() || !(Number(m[2]) > 0)) errors.push(`line ${i + 1} ("${l.slice(0, 30)}") should look like "Content | 10"`);
    else criteria.push({ name: m[1].trim().slice(0, 60), max: Number(m[2]) });
  });
  if (criteria.length > 12) errors.push('use 12 criteria or fewer');
  return { criteria, errors, total: round(criteria.reduce((a, c) => a + c.max, 0), 2) };
}
/** Rubric scores → total (null when nothing entered). Each score is checked against its maximum. */
function rubricTotal(rubric, scores) {
  const vals = (rubric || []).map((c, i) => (scores || [])[i]);
  if (!vals.some(v => v !== null && v !== undefined && v !== '')) return { total: null, bad: [] };
  const bad = [];
  let sum = 0;
  vals.forEach((v, i) => {
    if (v === null || v === undefined || v === '') return;
    const n = Number(v);
    if (isNaN(n) || n < 0 || n > rubric[i].max) bad.push(i); else sum += n;
  });
  return { total: round(sum, 2), bad };
}
function rubricText(rubric, scores) {
  return (rubric || []).map((c, i) => `${c.name} ${(scores || [])[i] ?? '—'}/${c.max}`).join(' · ');
}
