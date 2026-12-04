// v5.1 — grading categories, weights as MARKS (any total), "not marked yet = 0",
// marks typed by hand, bonus/negative in marks. Every number below is worked out by hand.
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const ctx = {
  console, Math, Date, JSON, Object, Array, Number, String, Set, Promise, isNaN, isFinite, setTimeout,
  window: { addEventListener() {} }, navigator: { onLine: true }, location: { protocol: 'file:' },
  document: { querySelector: () => null, getElementById: () => null, addEventListener() {} },
  localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  firebase: { firestore: { FieldValue: { delete: () => '__del' }, FieldPath: { documentId: () => '__id' } } }, db: {}, logout() {}
};
vm.createContext(ctx);
vm.runInContext(['core.js', 'grading.js'].map(f => fs.readFileSync(path.join(__dirname, '..', '..', 'js', f), 'utf8')).join('\n') +
  '\n;Object.assign(globalThis, {DEFAULT_SETTINGS, deepMerge, normalizeSettings, computeGradebook, gradeCategories, countedCategories, courseFullTotal, itemCategory, marksText, weightsFor});', ctx);
const S = over => ctx.normalizeSettings(ctx.deepMerge(ctx.DEFAULT_SETTINGS, over || {}), over || {});
const eq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

// Dr. Sanaullah's pattern: Attendance 10 + Assignments 10 + Presentations 5 + Mid-term 25 = 50 internal;
// External exam 50 listed but not counted.
const PATTERN = {
  grading: {
    categories: [
      { key: 'attendance', label: 'Attendance' }, { key: 'assignment', label: 'Assignments' },
      { key: 'presentation', label: 'Presentations' }, { key: 'mid', label: 'Mid-term' },
      { key: 'external', label: 'External exam', counted: false },
      { key: 'quiz', label: 'Quizzes' }, { key: 'task', label: 'Tasks' }, { key: 'exam', label: 'Internal Exams' }
    ],
    defaultWeights: { attendance: 10, assignment: 10, presentation: 5, mid: 25, external: 50, quiz: 0, task: 0, exam: 0 },
    missingComponent: 'zero'
  }
};
const course = { id: 'FIN301' };
const items = [
  { id: 'a1', type: 'assignment', totalMarks: 10, dueDate: '2026-10-01' },
  { id: 'p1', type: 'presentation', totalMarks: 5, dueDate: '2026-12-20' },      // not marked yet
  { id: 'm1', type: 'exam', category: 'mid', totalMarks: 25, dueDate: '2026-11-01' }
];
const marks = [
  { itemId: 'a1', rollNumber: 'R1', marksObtained: 8, totalMarks: 10 },
  { itemId: 'm1', rollNumber: 'R1', marksObtained: 20, totalMarks: 25 }
];
const att = { R1: { '2026-10-01': 'present', '2026-10-02': 'present', '2026-10-03': 'present', '2026-10-04': 'present', '2026-10-05': 'present',
  '2026-10-06': 'present', '2026-10-07': 'present', '2026-10-08': 'present', '2026-10-09': 'present', '2026-10-10': 'absent' } };   // 90%
const run = (over, adj) => ctx.computeGradebook({ course, roster: [{ id: 'R1', name: 'Ali' }], items, marks, attendance: att, adjustments: adj || {}, settings: S(ctx.deepMerge(PATTERN, over || {})), today: '2026-12-03' })[0];

t('categories: stored order kept, built-ins always present, external listed but off', () => {
  const cats = ctx.gradeCategories(S(PATTERN));
  eq(cats.map(c => c.key), ['attendance', 'assignment', 'presentation', 'mid', 'external', 'quiz', 'task', 'exam']);
  assert.strictEqual(cats.find(c => c.key === 'external').counted, false);
  eq(ctx.gradeCategories(S()).map(c => c.key), ['attendance', 'quiz', 'assignment', 'presentation', 'task', 'exam']);
});
t('internal total = 50 (switched-off and zero-mark categories left out)', () => {
  assert.strictEqual(ctx.courseFullTotal(course, S(PATTERN)), 50);
  eq(ctx.countedCategories(course, S(PATTERN)).map(c => c.key), ['attendance', 'assignment', 'presentation', 'mid']);
});
t('an exam can count in "Mid-term"; unknown category falls back to its type', () => {
  const cats = ctx.gradeCategories(S(PATTERN));
  assert.strictEqual(ctx.itemCategory(items[2], cats), 'mid');
  assert.strictEqual(ctx.itemCategory({ type: 'quiz', category: 'gone' }, cats), 'quiz');
  assert.strictEqual(ctx.itemCategory({ type: 'quiz', category: 'attendance' }, cats), 'quiz');
});
t('marks: Att 9/10 + Assign 8/10 + Pres 0/5 (not marked) + Mid 20/25 = 37/50 = 74% → B', () => {
  const r = run();
  assert.strictEqual(r.compMarks.attendance, 9); assert.strictEqual(r.compMarks.assignment, 8);
  assert.strictEqual(r.compMarks.presentation, 0); assert.strictEqual(r.compMarks.mid, 20);
  assert.strictEqual(r.totalMarks, 37); assert.strictEqual(r.fullTotal, 50); assert.strictEqual(r.total, 74);
  assert.strictEqual(r.grade, 'B'); assert.strictEqual(ctx.marksText(r), '37 / 50');
  assert.ok(!('external' in r.compMarks));
});
t('"leave out until marked": 37 of 45 assessed = 82.2% → shown as 41.1 / 50', () => {
  const r = run({ grading: { missingComponent: 'rescale' } });
  assert.strictEqual(r.earned, 37); assert.strictEqual(r.possible, 45);
  assert.strictEqual(r.total, 82.2); assert.strictEqual(r.totalMarks, 41.1); assert.strictEqual(r.compMarks.presentation, null);
});
t('bonus and negative are marks: +2 bonus → 39/50 = 78%; −40 never goes below 0', () => {
  assert.strictEqual(run({}, { R1: { bonusMarks: 2 } }).totalMarks, 39);
  assert.strictEqual(run({}, { R1: { bonusMarks: 2 } }).total, 78);
  assert.strictEqual(run({}, { R1: { negativeMarks: 40 } }).totalMarks, 0);
  assert.strictEqual(run({}, { R1: { bonusMarks: 99 } }).totalMarks, 50);
});
t('marks typed by hand replace the calculated ones (and are capped at the category marks)', () => {
  const r = run({}, { R1: { overrides: { attendance: 10, presentation: 4 } } });
  assert.strictEqual(r.compMarks.attendance, 10); assert.strictEqual(r.compMarks.presentation, 4);
  assert.strictEqual(r.totalMarks, 42); assert.ok(r.overridden.attendance && r.overridden.presentation);
  assert.strictEqual(run({}, { R1: { overrides: { mid: 99 } } }).compMarks.mid, 25);
  assert.strictEqual(run({}, { R1: { overrides: { mid: '' } } }).compMarks.mid, 20);   // blank = no override
});
t('blank marks: "zero always" counts an unmarked assessment as 0 even before its date', () => {
  const twoAssign = [...items, { id: 'a2', type: 'assignment', totalMarks: 10, dueDate: '2027-01-30' }];
  const go = bm => ctx.computeGradebook({ course, roster: [{ id: 'R1' }], items: twoAssign, marks, attendance: att, settings: S(ctx.deepMerge(PATTERN, { grading: { blankMarks: bm } })), today: '2026-12-03' })[0];
  assert.strictEqual(go('ignore').compMarks.assignment, 8);       // a2 not counted yet
  assert.strictEqual(go('zero').compMarks.assignment, 8);         // a2 not due yet
  assert.strictEqual(go('zeroAlways').compMarks.assignment, 4);   // (8 + 0) / 20 → 4 of 10
});
t('per-course weights: any total (here 30) without touching the defaults', () => {
  const c2 = { id: 'X', gradeWeights: { attendance: 5, assignment: 5, presentation: 0, mid: 20 } };
  const s = S(PATTERN);
  assert.strictEqual(ctx.courseFullTotal(c2, s), 30);
  const r = ctx.computeGradebook({ course: c2, roster: [{ id: 'R1' }], items, marks, attendance: att, settings: s, today: '2026-12-03' })[0];
  assert.strictEqual(r.totalMarks, 4.5 + 4 + 16); assert.strictEqual(r.total, 81.7);
});
t('old settings (weights add to 100, no categories): identical to before', () => {
  const s = S({ grading: { defaultWeights: { attendance: 10, quiz: 0, assignment: 40, presentation: 0, task: 0, exam: 50 } } });
  const r = ctx.computeGradebook({ course, roster: [{ id: 'R1' }], items, marks, attendance: att, adjustments: { R1: { bonusMarks: 3 } }, settings: s, today: '2026-12-03' })[0];
  // rescale: att 9 + assign 32 + exam 40 (m1 is an exam) = 81 of 100 → 81% + 3 bonus = 84%
  assert.strictEqual(r.fullTotal, 100); assert.strictEqual(r.total, 84); assert.strictEqual(r.totalMarks, 84);
});
t('nothing marked and no bonus → no total (not 0, not NaN)', () => {
  const r = ctx.computeGradebook({ course, roster: [{ id: 'R9' }], items, marks, attendance: {}, settings: S({ grading: { defaultWeights: { attendance: 10, quiz: 15, assignment: 20, presentation: 10, task: 5, exam: 40 } } }) })[0];
  assert.strictEqual(r.total, null); assert.strictEqual(r.totalMarks, null); assert.strictEqual(ctx.marksText(r), '—');
});
t('a course whose categories are all off → total 0 marks possible, no crash', () => {
  const s = S({ grading: { categories: [{ key: 'attendance', counted: false }], defaultWeights: { attendance: 10, quiz: 0, assignment: 0, presentation: 0, task: 0, exam: 0 } } });
  const r = ctx.computeGradebook({ course, roster: [{ id: 'R1' }], items, marks, attendance: att, settings: s })[0];
  assert.strictEqual(r.fullTotal, 0); assert.strictEqual(r.total, null);
});
console.log(`\n${n} passed`);
