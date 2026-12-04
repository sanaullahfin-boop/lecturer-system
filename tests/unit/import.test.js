const vm = require('vm'), fs = require('fs'), assert = require('assert');
const ctx = { console, Math, Date, JSON, Object, Array, Number, String, Set, Promise, isNaN, isFinite, setTimeout, Uint8Array, Uint32Array,
  window: { addEventListener() {} }, navigator: { onLine: true }, location: { protocol: 'file:' }, crypto: require('crypto').webcrypto,
  document: { querySelector: () => null, getElementById: () => null, addEventListener() {} },
  localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  firebase: { firestore: { FieldValue: { delete: () => 0 }, FieldPath: { documentId: () => 0 } } }, db: {}, logout() {} };
vm.createContext(ctx);
vm.runInContext(['core.js', 'grading.js', 'plan-import.js'].map(f => fs.readFileSync(require('path').join(__dirname, '..', '..', 'js', f), 'utf8')).join('\n') + '\n;globalThis.PI = PlanImport;', ctx);
const PI = ctx.PI;
const cfg = { startDate: '2026-09-07', meetingDays: [1, 3, 5], midtermWeek: 8, finalWeek: 16, addExams: true };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const show = items => items.map(x => `W${x.week}/${x.session} ${x.date} ${x.type} ${x.topic}`);

t('long table with title rows, carried weeks, exam row, reading column', () => {
  const aoa = [['Kohat University of Science & Technology'], ['Course Plan — FIN301 Financial Management'], [],
    ['Week', 'Lecture', 'Topic', 'Reading'],
    [1, 1, 'Introduction to finance', 'Ch 1'], ['', 2, 'Financial statements', 'Ch 2'], ['', 3, 'Cash flows', ''],
    [2, 4, 'Ratio analysis', 'Ch 3'], ['', 5, 'Liquidity ratios', ''], ['', '', '', ''],
    ['Week 8', '', 'Mid Term Examination', ''], [9, 6, 'Time value of money', 'Ch 5']];
  const r = PI.parseGrid(aoa, {});
  assert.strictEqual(r.items.length, 7, show(r.items).join('\n'));
  const s = PI.assignSchedule(r.items, cfg);
  const mid = s.find(x => x.type === 'midterm');
  assert.ok(mid && mid.week === 8, 'midterm week 8');
  assert.strictEqual(s.filter(x => x.type === 'final').length, 1, 'final added');
  const w1 = s.filter(x => x.week === 1).map(x => x.date);
  assert.strictEqual(JSON.stringify([...w1]), JSON.stringify(['2026-09-07', '2026-09-09', '2026-09-11']));
  assert.strictEqual(s.find(x => x.topic === 'Introduction to finance').details, 'Ch 1');
});

t('wide table: one row per week with Day 1..3 columns', () => {
  const aoa = [['Week', 'Day 1', 'Day 2', 'Day 3'], [1, 'Intro', 'Scope', 'Goals'], [2, 'Ratios', 'Liquidity', ''], [3, '', '', ''], [4, 'Bonds', 'Stocks', 'Risk']];
  const r = PI.parseGrid(aoa, {});
  assert.strictEqual(r.items.length, 8);
  const s = PI.assignSchedule(r.items, cfg);
  assert.strictEqual(s.find(x => x.topic === 'Liquidity').date, '2026-09-16');
  assert.strictEqual(s.find(x => x.topic === 'Bonds').week, 4);
});

t('wide table with weekday headers and multi-line cells split', () => {
  const aoa = [['Week No.', 'Monday', 'Wednesday'], ['Week 1', 'Intro\nHistory of finance', 'Goals'], ['Week 2', 'NPV', 'IRR']];
  const r = PI.parseGrid(aoa, { split: true });
  assert.strictEqual(r.items.length, 5);
  const s = PI.assignSchedule(r.items, { ...cfg, meetingDays: [1, 3] });
  assert.strictEqual(s.find(x => x.topic === 'Goals').date, '2026-09-09');
});

t('free text with Week headings, lecture prefixes, bullets, inline topics', () => {
  const lines = ['Course Plan — FIN301', 'Instructor: Dr. Sanaullah', '', 'Week 1', 'Lecture 1: Introduction to finance', 'Lecture 2: Financial statements',
    'Week-02: Ratio analysis; Liquidity ratios', '• Profitability ratios', 'WEEK 8 – Mid Term Examination', 'Week Nine', '1. Time value of money', '2) Annuities', 'Page 2 of 3'];
  const r = PI.parseGrid(lines.map(l => [l]), { source: 'pdf' });
  assert.strictEqual(JSON.stringify(r.items.map(x => x.topic)), JSON.stringify(['Introduction to finance', 'Financial statements', 'Ratio analysis', 'Liquidity ratios', 'Profitability ratios', 'Mid Term Examination', 'Time value of money', 'Annuities']));
  assert.strictEqual(JSON.stringify(r.items.map(x => x.week)), JSON.stringify([1, 1, 2, 2, 2, 8, 9, 9]));
  assert.strictEqual(r.items[5].type, 'midterm');
});

t('plain list without weeks is spread over class days, skipping exam weeks', () => {
  const topics = Array.from({ length: 24 }, (_, i) => ['Finance concept number ' + (i + 1)]);
  const s = PI.assignSchedule(PI.parseGrid(topics, {}).items, cfg);
  const lectures = s.filter(x => x.type === 'lecture');
  assert.strictEqual(lectures.length, 24);
  assert.ok(!lectures.some(x => x.week === 8), 'no lecture in midterm week');
  assert.strictEqual(lectures[21].week, 9, 'topic 22 moved past week 8');
  assert.strictEqual(s.filter(x => x.type === 'midterm').length, 1);
});

t("the app's own template (round trip with Covered column)", () => {
  const aoa = [['Week', 'Session', 'Lecture No.', 'Date', 'Day', 'Type', 'Topic', 'Details', 'Covered', 'Covered On'],
    [1, 1, 1, '2026-09-07', 'Mon', 'Lecture', 'Intro', '', 'Yes', '2026-09-07'], [1, 2, 2, '2026-09-09', 'Wed', 'Lecture', 'Scope', '', 'No', ''],
    [8, 1, '', '2026-10-26', 'Mon', 'Mid-Term', 'Mid-Semester Examination', '', 'No', '']];
  const r = PI.parseGrid(aoa, {});
  assert.strictEqual(r.items.length, 3);
  assert.strictEqual(r.items[0].covered, true);
  assert.strictEqual(r.items[2].type, 'midterm');
  const sess = PI.toSessions(PI.assignSchedule(r.items, cfg), []);
  assert.strictEqual(sess[0].coveredOn, '2026-09-07');
  assert.strictEqual(sess[1].plannedDate, '2026-09-09');
});

t('dates only (no week column) → weeks from dates; Excel serial dates', () => {
  const aoa = [['Date', 'Topic'], [46272, 'Intro'], ['14/09/2026', 'Ratios'], ['2026-09-16', 'Leverage']];
  const s = PI.assignSchedule(PI.parseGrid(aoa, {}).items, cfg);
  const intro = s.find(x => x.topic === 'Intro');
  assert.strictEqual(intro.date, '2026-09-07'); assert.strictEqual(intro.week, 1);
  assert.strictEqual(s.find(x => x.topic === 'Ratios').week, 2);
});

t('PDF table continuation lines are joined', () => {
  const aoa = [['Week', 'Topic', 'Reading'], ['1', 'Introduction to corporate', 'Ch 1'], ['', 'finance and its goals', ''], ['', 'Agency problem', 'Ch 1']];
  const r = PI.parseGrid(aoa, { source: 'pdf' });
  assert.strictEqual(JSON.stringify(r.items.map(x => x.topic)), JSON.stringify(['Introduction to corporate finance and its goals', 'Agency problem']));
});

t('ticks kept when replacing', () => {
  const s = PI.toSessions([{ week: 1, session: 1, date: '2026-09-07', type: 'lecture', topic: 'intro ', details: '' }],
    [{ topic: 'Intro', covered: true, coveredOn: '2026-09-08' }]);
  assert.strictEqual(s[0].covered, true); assert.strictEqual(s[0].coveredOn, '2026-09-08');
});
console.log(n, 'import tests passed');
