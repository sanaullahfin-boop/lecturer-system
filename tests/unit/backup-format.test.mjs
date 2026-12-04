// Checks that the weekly automatic backup writes the same format the app restores.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupCollections, toPlain, buildBackup, filesToPrune } from '../../tools/backup/weekly-backup.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let n = 0;
const cols = backupCollections();
assert.ok(cols.includes('students') && cols.includes('attendanceSummary') && cols.includes('settings')); n++;
assert.ok(!cols.includes('fileChunks')); n++;

class FakeTs { constructor(s, ns) { this.seconds = s; this.nanoseconds = ns; } toDate() { return new Date(this.seconds * 1000); } }
assert.deepStrictEqual(toPlain({ a: new FakeTs(5, 7), b: [1, { c: new FakeTs(1, 0) }] }), { a: { seconds: 5, nanoseconds: 7 }, b: [1, { c: { seconds: 1, nanoseconds: 0 } }] }); n++;
assert.deepStrictEqual(toPlain({ d: new Uint8Array([1, 2, 3]) }), { d: { __bytes: 'AQID' } }); n++;
assert.deepStrictEqual(toPlain({ x: null, y: 'text', z: 3, w: true }), { x: null, y: 'text', z: 3, w: true }); n++;

const data = { students: { 'BSF-1': { name: 'Ali', at: new FakeTs(10, 0) } }, fileChunks: { f__0: { data: new Uint8Array([9]) } } };
const fakeDb = { collection: name => ({ get: async () => ({ docs: Object.entries(data[name] || {}).map(([id, v]) => ({ id, data: () => v })) }) }) };
const b = await buildBackup(fakeDb, cols, { now: new Date('2026-11-18T00:00:00Z') });
assert.strictEqual(b.exportedAt, '2026-11-18T00:00:00.000Z'); n++;
assert.deepStrictEqual(b.collections.students, [{ id: 'BSF-1', data: { name: 'Ali', at: { seconds: 10, nanoseconds: 0 } } }]); n++;
assert.ok(!('fileChunks' in b.collections)); n++;
const bf = await buildBackup(fakeDb, cols, { withFiles: true });
assert.deepStrictEqual(bf.collections.fileChunks, [{ id: 'f__0', data: { data: { __bytes: 'CQ==' } } }]); n++;

const names = Array.from({ length: 15 }, (_, i) => `backup-2026-${String(i + 1).padStart(2, '0')}-01.json`).concat(['README.md']);
assert.deepStrictEqual(filesToPrune(names).sort(), ['backup-2026-01-01.json', 'backup-2026-02-01.json', 'backup-2026-03-01.json']); n++;
console.log(`${n} backup-format tests passed`);
