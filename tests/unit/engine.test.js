const vm = require('vm'), fs = require('fs'), assert = require('assert');
const ctx = {
  console, Math, Date, JSON, Object, Array, Number, String, Set, Promise, isNaN, isFinite, setTimeout,
  window: { addEventListener() {} }, navigator: { onLine: true }, location: { protocol: 'file:' },
  document: { querySelector: () => null, getElementById: () => null, addEventListener() {} },
  localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  firebase: { firestore: { FieldValue: { delete: () => '__del' }, FieldPath: { documentId: () => '__id' } } }, db: {}, logout() {}
};
vm.createContext(ctx);
const src = ['core.js', 'grading.js', 'quiz-core.js'].map(f => fs.readFileSync(require('path').join(__dirname, '..', '..', 'js', f), 'utf8')).join('\n') +
  '\n;Object.assign(globalThis, {DEFAULT_SETTINGS, deepMerge, normalizeSettings, scoreAttempt, parseQuestionRows, studentView, attFromCode, attCountsText, isCorrect, computeGradebook, attendanceStats, attendanceScore, gradeFor, generatePlanSessions, planStats, excelToISODate, normalizePhone, sheetRowsToSessions, addDays, weekdayOf});';
vm.runInContext(src, ctx);
const S = (over) => ctx.normalizeSettings(ctx.deepMerge(ctx.DEFAULT_SETTINGS, over || {}), over || {});
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

t('attendance rules: leave excluded, late present', () => {
  const st = ctx.attendanceStats({ '2026-01-01': 'present', '2026-01-02': 'absent', '2026-01-03': 'leave', '2026-01-04': 'late' }, S());
  assert.strictEqual(st.counted, 3); assert.strictEqual(st.pct, 66.7);
});
t('attendance rules: late half, leave absent', () => {
  const st = ctx.attendanceStats({ a: 1, '2026-01-01': 'present', '2026-01-02': 'late', '2026-01-03': 'leave' }, S({ attendance: { statusRules: { late: 'half', leave: 'absent' } } }));
  assert.strictEqual(st.pct, 50);
});
t('attendance date range', () => {
  const st = ctx.attendanceStats({ '2026-01-01': 'absent', '2026-02-01': 'present' }, S(), '2026-01-15', '');
  assert.strictEqual(st.pct, 100);
});
t('bands scoring', () => {
  const s = S({ attendance: { scoring: 'bands' } });
  assert.strictEqual(ctx.attendanceScore(92, s), 100); assert.strictEqual(ctx.attendanceScore(77, s), 60); assert.strictEqual(ctx.attendanceScore(50, s), 0);
});
t('grade scale', () => { assert.strictEqual(ctx.gradeFor(85, S()).grade, 'A'); assert.strictEqual(ctx.gradeFor(44.9, S()).grade, 'F'); assert.strictEqual(ctx.gradeFor(70, S()).gp, 3); });

const course = { id: 'C1', gradeWeights: { attendance: 10, quiz: 20, assignment: 20, presentation: 0, task: 0, exam: 50 } };
const items = [
  { id: 'q1', type: 'quiz', totalMarks: 10, dueDate: '2026-01-05' }, { id: 'q2', type: 'quiz', totalMarks: 20, dueDate: '2026-01-10' },
  { id: 'a1', type: 'assignment', totalMarks: 10, dueDate: '2026-01-12' }, { id: 'x', type: 'quiz', totalMarks: 10, countInGrade: false, dueDate: '2026-01-01' }
];
const marks = [
  { itemId: 'q1', rollNumber: 'R', marksObtained: 5, totalMarks: 10 }, { itemId: 'q2', rollNumber: 'R', marksObtained: 20, totalMarks: 20 },
  { itemId: 'x', rollNumber: 'R', marksObtained: 0, totalMarks: 10 }
];
const att = { R: { '2026-01-01': 'present', '2026-01-02': 'absent' } };
const run = (s, extra) => ctx.computeGradebook({ course, roster: [{ id: 'R', name: 'r' }], items, marks, adjustments: {}, attendance: att, settings: s, today: '2026-02-01', ...extra })[0];

t('rescale ignores missing exam & blank assignment; skips not-counted item', () => {
  const r = run(S());
  assert.strictEqual(r.comps.quiz, 75);            // avg(50,100)
  assert.strictEqual(r.comps.assignment, null);
  assert.strictEqual(r.possible, 30);              // att 10 + quiz 20
  assert.strictEqual(r.total, round2((10 * 50 + 20 * 75) / 30));
});
function round2(v) { return Math.round(v * 10) / 10; }
t('sum aggregation', () => { assert.ok(Math.abs(run(S({ grading: { aggregation: 'sum' } })).comps.quiz - 25 / 30 * 100) < 1e-9); });
t('drop lowest quiz', () => { assert.strictEqual(run(S({ grading: { dropLowest: { quiz: 1 } } })).comps.quiz, 100); });
t('blank = zero after due date', () => { assert.strictEqual(run(S({ grading: { blankMarks: 'zero' } })).comps.assignment, 0); });
t('missing component zero', () => {
  const r = run(S({ grading: { missingComponent: 'zero' } }));
  assert.strictEqual(r.possible, 100); assert.strictEqual(r.total, round2((10 * 50 + 20 * 75) / 100));
});
t('bonus & clamp', () => {
  const r = ctx.computeGradebook({ course, roster: [{ id: 'R' }], items, marks, adjustments: { R: { bonusMarks: 100 } }, attendance: att, settings: S() })[0];
  assert.strictEqual(r.total, 100);
});
t('date range excludes items', () => { assert.strictEqual(run(S(), { from: '2026-01-06' }).comps.quiz, 100); });
t('assignTo selected excludes others', () => {
  const r = ctx.computeGradebook({ course, roster: [{ id: 'Z' }], items: [{ id: 'q1', type: 'quiz', totalMarks: 10, assignTo: ['R'] }], marks, settings: S({ grading: { blankMarks: 'zero' } }) })[0];
  assert.strictEqual(r.comps.quiz, null);
});

t('plan generation: start Wed, Mon/Wed/Fri', () => {
  const s = ctx.generatePlanSessions({ startDate: '2026-09-02', meetingDays: [1, 3, 5], weeks: 16, midtermWeek: 8, finalWeek: 16 });
  assert.strictEqual(s.length, 48);
  assert.strictEqual(JSON.stringify(s.slice(0, 3).map(x => x.plannedDate)), JSON.stringify(['2026-09-02', '2026-09-04', '2026-09-07']));
  assert.ok(s.filter(x => x.week === 8).every(x => x.type === 'midterm'));
});
t('plan stats & pace', () => {
  const s = ctx.generatePlanSessions({ startDate: '2026-09-07', meetingDays: [1, 3], weeks: 4, midtermWeek: 3, finalWeek: 0 });
  s[0].covered = true; s[0].coveredOn = '2026-09-07';
  const st = ctx.planStats({ startDate: '2026-09-07', weeks: 4, sessions: s }, '2026-09-16');
  assert.strictEqual(st.total, 6); assert.strictEqual(st.covered, 1); assert.strictEqual(st.expected, 4); assert.strictEqual(st.pace, -3);
  assert.strictEqual(st.currentWeek, 2); assert.strictEqual(st.plannedCum.length, 4);
});
t('excel dates', () => {
  assert.strictEqual(ctx.excelToISODate(46000), '2025-12-09');
  assert.strictEqual(ctx.excelToISODate('25/12/2026'), '2026-12-25');
  assert.strictEqual(ctx.excelToISODate('2026-1-5'), '2026-01-05');
});
t('phones', () => {
  assert.strictEqual(ctx.normalizePhone('0300 1234567'), '923001234567');
  assert.strictEqual(ctx.normalizePhone('+92-300-1234567'), '923001234567');
  assert.strictEqual(ctx.normalizePhone('3001234567'), '923001234567');
});
t('addDays across month', () => { assert.strictEqual(ctx.addDays('2026-10-30', 3), '2026-11-02'); });
t('custom status counts + code lookup', () => {
  const s = S({ attendance: { statuses: [
    { key: 'present', label: 'Present', code: 'P', rule: 'present', color: 'ok', enabled: true },
    { key: 'absent', label: 'Absent', code: 'A', rule: 'absent', color: 'danger', enabled: true },
    { key: 'c_med', label: 'Medical', code: 'M', rule: 'excluded', color: 'info', enabled: true }] } });
  const st = ctx.attendanceStats({ '2026-01-01': 'present', '2026-01-02': 'c_med', '2026-01-03': 'absent', '2026-01-04': 'excused' }, s);
  assert.strictEqual(st.counted, 2); assert.strictEqual(st.pct, 50); assert.strictEqual(st.counts.c_med, 1);
  assert.strictEqual(ctx.attFromCode(s, 'm'), 'c_med'); assert.strictEqual(ctx.attFromCode(s, 'medical'), 'c_med'); assert.strictEqual(ctx.attFromCode(s, 'P'), 'present');
});
t('quiz scoring with negative marking', () => {
  const qs = [{ id: 'a', type: 'mcq', marks: 1, options: ['x', 'y'] }, { id: 'b', type: 'multi', marks: 2, options: ['x', 'y', 'z'] },
    { id: 'c', type: 'tf', marks: 1 }, { id: 'd', type: 'short', marks: 1 }, { id: 'e', type: 'mcq', marks: 1, options: ['x', 'y'] }];
  const key = { a: 1, b: [0, 2], c: 'false', d: ['Net Present Value', 'NPV'], e: 0 };
  const r = ctx.scoreAttempt(qs, key, { a: 1, b: [2, 0], c: 'true', d: '  npv ' }, 0.25);
  assert.strictEqual(r.score, 3.75); assert.strictEqual(r.max, 6);
  assert.strictEqual(ctx.scoreAttempt(qs, key, { a: 0 }, 1).score, 0);
});
t('excel question parsing', () => {
  const rows = [{ Type: '', Question: 'Q1', 'Option A': 'a', 'Option B': 'b', Correct: 'b', Marks: 2 },
    { Type: 'Multiple', Question: 'Q2', 'Option A': 'a', 'Option B': 'b', 'Option C': 'c', Correct: 'A, C' },
    { Type: '', Question: 'Q3', Correct: 'True' }, { Type: '', Question: 'Q4', Correct: 'Islamabad|Isb' },
    { Type: 'MCQ', Question: 'Bad', 'Option A': 'a', 'Option B': 'b', Correct: 'E' }];
  const r = ctx.parseQuestionRows(rows);
  assert.strictEqual(r.questions.map(q => q.type).join(','), 'mcq,multi,tf,short,mcq');
  assert.strictEqual(JSON.stringify(Object.values(r.answers).slice(0, 4)), JSON.stringify([1, [0, 2], 'true', ['Islamabad', 'Isb']]));
  assert.strictEqual(r.errors.length, 1);
});
t('shuffle is stable per student and differs between students', () => {
  const qs = Array.from({ length: 10 }, (_, i) => ({ id: 'q' + i, type: 'mcq', options: ['a', 'b', 'c', 'd'] }));
  const on = { shuffleQuestions: true, shuffleOptions: true };
  const a1 = ctx.studentView(qs, on, 'R1', 'X').map(v => v.q.id).join(), a2 = ctx.studentView(qs, on, 'R1', 'X').map(v => v.q.id).join();
  const b = ctx.studentView(qs, on, 'R2', 'X').map(v => v.q.id).join();
  assert.strictEqual(a1, a2); assert.notStrictEqual(a1, b);
});
console.log(n, 'engine tests passed');
