// v5.0 — CLO attainment and course-feedback calculations (hand-checked numbers).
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
  '\n;Object.assign(globalThis, {computeAttainment, summarizeFeedback, obeFor, defaultFeedbackQuestions});', ctx);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

const clos = [{ id: 'c1', code: 'CLO1', plo: 'PLO1' }, { id: 'c2', code: 'CLO2', plo: 'PLO1' }, { id: 'c3', code: 'CLO3', plo: 'PLO2' }, { id: 'c4', code: 'CLO4' }];
const items = [
  { id: 'q1', totalMarks: 10, clos: ['c1'], dueDate: '2026-01-05' },
  { id: 'a1', totalMarks: 20, clos: ['c1', 'c2'], dueDate: '2026-01-10' },
  { id: 'm1', totalMarks: 30, clos: ['c2'], dueDate: '2026-02-10' },
  { id: 'x', totalMarks: 10, clos: ['c3'], dueDate: '2026-03-01' },          // c3: nobody marked
  { id: 'z', totalMarks: 0, clos: ['c4'] },                                  // zero marks never counts
  { id: 'only', totalMarks: 10, clos: ['c1'], assignTo: ['R2'], dueDate: '2026-01-06' }
];
const roster = [{ id: 'R1', name: 'A' }, { id: 'R2', name: 'B' }, { id: 'R3', name: 'C' }];
const marks = [
  { itemId: 'q1', rollNumber: 'R1', marksObtained: 8, totalMarks: 10 },
  { itemId: 'a1', rollNumber: 'R1', marksObtained: 10, totalMarks: 20 },
  { itemId: 'm1', rollNumber: 'R1', marksObtained: 12, totalMarks: 30 },
  { itemId: 'q1', rollNumber: 'R2', marksObtained: 3, totalMarks: 10 },
  { itemId: 'only', rollNumber: 'R2', marksObtained: 4, totalMarks: 10 },
  { itemId: 'a1', rollNumber: 'R2', marksObtained: 25, totalMarks: 20 },     // over the total → capped at 20
  { itemId: 'only', rollNumber: 'R1', marksObtained: 10, totalMarks: 10 }    // not assigned to R1 → ignored
];
const r = ctx.computeAttainment({ clos, items, marks, roster, threshold: 50, target: 60, today: '2026-06-01' });
const S = roll => r.students.find(s => s.roll === roll);

t('student CLO % = obtained ÷ available over mapped items', () => {
  assert.strictEqual(S('R1').clo.c1.pct, 60);        // (8+10)/(10+20)
  assert.strictEqual(S('R1').clo.c2.pct, 44);        // (10+12)/(20+30)
  assert.strictEqual(S('R2').clo.c1.pct, 67.5);      // (3+4+20)/(10+10+20) with the cap
  assert.strictEqual(S('R2').clo.c2.pct, 100);       // 20/20 (m1 unmarked, blank ≠ zero)
});
t('attained at or above the threshold', () => {
  assert.strictEqual(S('R1').clo.c1.attained, true);
  assert.strictEqual(S('R1').clo.c2.attained, false);
  assert.strictEqual(S('R3').clo.c1.pct, null);
  assert.strictEqual(S('R3').clo.c1.attained, null);
});
t('class attainment counts only assessed students', () => {
  const c1 = r.clos.find(c => c.id === 'c1'), c2 = r.clos.find(c => c.id === 'c2');
  assert.strictEqual(c1.assessed, 2); assert.strictEqual(c1.attained, 2); assert.strictEqual(c1.attainPct, 100); assert.strictEqual(c1.status, 'achieved');
  assert.strictEqual(c1.avg, 63.8);                  // (60 + 67.5) / 2 = 63.75
  assert.strictEqual(c2.attainPct, 50); assert.strictEqual(c2.status, 'not-achieved');
});
t('CLO with no marks / no mapping is reported, not guessed', () => {
  assert.strictEqual(r.clos.find(c => c.id === 'c3').status, 'no-data');
  assert.strictEqual(r.clos.find(c => c.id === 'c4').status, 'unmapped');
});
t('PLO roll-up = average of its CLOs with data', () => {
  const p1 = r.plos.find(p => p.plo === 'PLO1');
  assert.strictEqual(p1.attainPct, 75); assert.strictEqual(p1.status, 'achieved');
  assert.strictEqual(r.plos.find(p => p.plo === 'PLO2').status, 'no-data');
  assert.strictEqual(r.plos.length, 2);
});
t('blank marks as zero after the due date (if the gradebook rule says so)', () => {
  const r2 = ctx.computeAttainment({ clos, items, marks, roster, threshold: 50, target: 60, blankZero: true, today: '2026-06-01' });
  assert.strictEqual(r2.students.find(s => s.roll === 'R3').clo.c1.pct, 0);
  assert.strictEqual(r2.students.find(s => s.roll === 'R2').clo.c2.pct, 40);  // 20/(20+30)
});
t('threshold exactly met counts as attained', () => {
  const r3 = ctx.computeAttainment({ clos: [clos[0]], items: [items[0]], marks: [{ itemId: 'q1', rollNumber: 'R1', marksObtained: 5 }], roster: [roster[0]], threshold: 50, target: 100 });
  assert.strictEqual(r3.students[0].clo.c1.attained, true); assert.strictEqual(r3.clos[0].status, 'achieved');
});
t('obeFor: defaults and limits', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ctx.obeFor({}))), { threshold: 50, target: 60 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ctx.obeFor({ obe: { threshold: '40', target: 150 } }))), { threshold: 40, target: 100 });
});
t('feedback summary: averages, distribution, invalid answers ignored', () => {
  const qs = ctx.defaultFeedbackQuestions();
  assert.strictEqual(qs.length, 12); assert.strictEqual(qs[10].type, 'text');
  const survey = { questions: [{ id: 'a', type: 'rating' }, { id: 'b', type: 'rating' }, { id: 'c', type: 'text' }] };
  const s = ctx.summarizeFeedback(survey, [
    { answers: { a: 5, b: 4, c: 'Great' } }, { answers: { a: 4, b: 2, c: '  ' } }, { answers: { a: 3, b: 9 } }, { answers: { a: '5' } }
  ]);
  assert.strictEqual(s.responses, 4);
  assert.deepStrictEqual(Array.from(s.questions[0].dist), [0, 0, 1, 1, 2]);
  assert.strictEqual(s.questions[0].avg, 4.25);
  assert.strictEqual(s.questions[1].n, 2); assert.strictEqual(s.questions[1].avg, 3);
  assert.deepStrictEqual(Array.from(s.questions[2].comments), ['Great']);
  assert.strictEqual(s.overall, 3.63);                    // (4.25 + 3) / 2 = 3.625
  assert.strictEqual(s.questions[0].pct, 81.3);           // (4.25-1)/4
});
console.log(`\n${n} passed`);

// ---- timetable "next class" (v5.0) ----
vm.runInContext('Object.assign(globalThis, {timetableSlots, nextClasses, classWhenText});', ctx);
const tt = { timetable: [
  { id: 'a', day: 1, start: '09:00', end: '10:30', courseCode: 'FIN301' },   // Monday
  { id: 'b', day: 3, start: '11:00', end: '12:00', courseCode: 'FIN405' },   // Wednesday
  { id: 'c', day: 1, start: '14:00', end: '13:00', courseCode: 'BAD' },      // end before start → ignored
  { id: 'd', day: 1, start: '9:00', end: '10:00', courseCode: 'BAD2' }       // bad time format → ignored
] };
t('timetable: invalid slots ignored, sorted Monday first', () => {
  assert.deepStrictEqual(ctx.timetableSlots(tt).map(s => s.id), ['a', 'b']);
  assert.deepStrictEqual(ctx.timetableSlots(tt, ['FIN405']).map(s => s.id), ['b']);
});
t('next class: Monday 08:00 → FIN301 at 09:00 today', () => {
  const now = new Date(2026, 10, 16, 8, 0);   // Mon 16 Nov 2026
  const n1 = ctx.nextClasses(ctx.timetableSlots(tt), now, 2);
  assert.strictEqual(n1[0].slot.id, 'a'); assert.strictEqual(n1[0].ongoing, false); assert.strictEqual(n1[1].slot.id, 'b');
  assert.strictEqual(ctx.classWhenText(n1[0], now), 'Today 09:00 (in 1 h 0 min)');
});
t('next class: during the class it says "Now"', () => {
  const now = new Date(2026, 10, 16, 10, 0);
  const n1 = ctx.nextClasses(ctx.timetableSlots(tt), now, 1);
  assert.strictEqual(n1[0].ongoing, true); assert.strictEqual(ctx.classWhenText(n1[0], now), 'Now (until 10:30)');
});
t('next class: after Wednesday\'s class → next Monday', () => {
  const now = new Date(2026, 10, 18, 12, 30);  // Wed after 12:00
  const n1 = ctx.nextClasses(ctx.timetableSlots(tt), now, 1);
  assert.strictEqual(n1[0].slot.id, 'a'); assert.strictEqual(n1[0].start.getDate(), 23); assert.strictEqual(ctx.classWhenText(n1[0], now), 'Monday 09:00');
  const tue = new Date(2026, 10, 17, 18, 0);
  assert.strictEqual(ctx.classWhenText(ctx.nextClasses(ctx.timetableSlots(tt), tue, 1)[0], tue), 'Tomorrow 11:00');
});
t('next class: 15 minutes before', () => {
  const now = new Date(2026, 10, 16, 8, 45);
  assert.strictEqual(ctx.classWhenText(ctx.nextClasses(ctx.timetableSlots(tt), now, 1)[0], now), 'In 15 min (09:00)');
});
console.log(`\n${n} passed (incl. timetable)`);

// ---- classroom tools: groups (v5.0) ----
vm.runInContext('Object.assign(globalThis, {makeGroups});', ctx);
const people = Array.from({ length: 25 }, (_, i) => ({ id: 'R' + (i + 1) }));
t('groups of 4 from 25: 7 groups, sizes 4/3, everyone once', () => {
  for (let k = 0; k < 20; k++) {
    const g = ctx.makeGroups(people, { size: 4 });
    assert.strictEqual(g.length, 7);
    const sizes = g.map(x => x.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1 && Math.max(...sizes) <= 4, sizes);
    assert.deepStrictEqual(g.flat().map(p => p.id).sort(), people.map(p => p.id).sort());
  }
});
t('5 groups from 25 = 5 each; more groups than students is capped', () => {
  assert.deepStrictEqual(ctx.makeGroups(people, { count: 5 }).map(x => x.length), [5, 5, 5, 5, 5]);
  assert.strictEqual(ctx.makeGroups(people.slice(0, 3), { count: 10 }).length, 3);
  assert.deepStrictEqual(Array.from(ctx.makeGroups([], { size: 3 })), []);
});
t('mixed ability: each group gets one of the top students, totals close', () => {
  const scores = {}; people.forEach((p, i) => { scores[p.id] = 100 - i * 3; });   // R1 best
  const g = ctx.makeGroups(people.slice(0, 20), { count: 5, scores });
  const top5 = ['R1', 'R2', 'R3', 'R4', 'R5'];
  g.forEach(x => assert.strictEqual(x.filter(p => top5.includes(p.id)).length, 1));
  const sums = g.map(x => x.reduce((a, p) => a + scores[p.id], 0));
  assert.ok(Math.max(...sums) - Math.min(...sums) <= 12, sums);
});
console.log(`\n${n} passed (incl. groups)`);

// ---- merit list (v5.0) ----
vm.runInContext('Object.assign(globalThis, {rankRows, termGPA, ordinal});', ctx);
t('positions with ties: 1, 1, 3; blanks left out', () => {
  const r = ctx.rankRows([{ id: 'a', s: 80 }, { id: 'b', s: 92 }, { id: 'c', s: 92 }, { id: 'd', s: null }, { id: 'e', s: 70 }], x => x.s);
  assert.deepStrictEqual(r.map(x => x.id + x.position), ['b1', 'c1', 'a3', 'e4']);
});
t('term GPA weighted by credit hours', () => {
  assert.strictEqual(ctx.termGPA([{ gp: 4, creditHours: 3, total: 90 }, { gp: 3, creditHours: 2, total: 72 }, { gp: 2, creditHours: 3, total: null }]), 3.6);
  assert.strictEqual(ctx.termGPA([]), null);
});
t('ordinals', () => { assert.deepStrictEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ctx.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st']); });
console.log(`\n${n} passed (all)`);

// ---- rubrics (v5.0) ----
vm.runInContext('Object.assign(globalThis, {parseRubric, rubricTotal, rubricText});', ctx);
t('rubric lines parsed; bad lines reported', () => {
  const r = ctx.parseRubric('Content | 10\nPresentation: 5\n\nReferences\t2.5');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.criteria)), [{ name: 'Content', max: 10 }, { name: 'Presentation', max: 5 }, { name: 'References', max: 2.5 }]);
  assert.strictEqual(r.total, 17.5); assert.strictEqual(r.errors.length, 0);
  assert.strictEqual(ctx.parseRubric('Content 10\nX | 0').errors.length, 2);
});
t('rubric total: sum of entered scores, out-of-range flagged, empty = no mark', () => {
  const rub = [{ name: 'A', max: 10 }, { name: 'B', max: 5 }];
  assert.strictEqual(ctx.rubricTotal(rub, [8, 4.5]).total, 12.5);
  assert.strictEqual(ctx.rubricTotal(rub, [8, '']).total, 8);
  assert.strictEqual(ctx.rubricTotal(rub, ['', null]).total, null);
  assert.deepStrictEqual(Array.from(ctx.rubricTotal(rub, [11, -1]).bad), [0, 1]);
  assert.strictEqual(ctx.rubricText(rub, [8, null]), 'A 8/10 · B —/5');
});
console.log(`\n${n} passed (all)`);
