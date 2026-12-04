// ==========================================================================
// SECURITY-RULE TESTS — run the REAL docs/firestore.rules on Google's free
// Firebase Emulator (an offline copy of Firestore). Nothing touches your
// real database.
//
//   cd tests/rules && npm install && npm test
// (needs Node 18+, Java 21+ and firebase-tools: npm install -g firebase-tools)
// GitHub runs this automatically: .github/workflows/tests.yml
// ==========================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, query, where,
  serverTimestamp, Timestamp, Bytes, deleteField, writeBatch
} from 'firebase/firestore';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RULES = fs.readFileSync(path.join(HERE, '..', '..', 'docs', 'firestore.rules'), 'utf8');

const env = await initializeTestEnvironment({ projectId: 'demo-classroom', firestore: { rules: RULES } });

let passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('PASS', name); }
  catch (e) { failed++; console.log('FAIL', name, '->', e && e.message ? e.message.split('\n')[0] : e); }
}
const ok = p => assertSucceeds(p);
const no = p => assertFails(p);

// ---------------- sample data (written with rules switched off) ----------------
const TODAY = '2026-11-14';
await env.withSecurityRulesDisabled(async ctx => {
  const db = ctx.firestore();
  const put = (p, d) => setDoc(doc(db, p), d);
  await put('admins/admin1', { name: 'Dr. Sanaullah' });
  await put('students/BSF-1', { name: 'Ali', authUid: 's1', course: ['FIN301'], loginPassword: 'abc123' });
  await put('students/BSF-2', { name: 'Sara', authUid: 's2', course: ['FIN301'], loginPassword: 'xyz789' });
  await put('studentLogins/BSF-1', { authEmail: 'bsf1@students.local' });
  await put('studentLogins/BSF-2', { authEmail: 'bsf2@students.local' });
  await put('courses/FIN301', { title: 'Financial Management' });
  await put('settings/app', { institution: { teacher: 'Dr. Sanaullah' } });
  await put('attendanceSummary/FIN301__BSF-1', { courseCode: 'FIN301', rollNumber: 'BSF-1', days: { [TODAY]: 'present' } });
  await put('attendanceSummary/FIN301__BSF-2', { courseCode: 'FIN301', rollNumber: 'BSF-2', days: { [TODAY]: 'absent' } });
  await put('gradeMarks/m1', { rollNumber: 'BSF-1', itemId: 'a1', marks: 8 });
  await put('gradeMarks/m2', { rollNumber: 'BSF-2', itemId: 'a1', marks: 9 });
  await put('gradeItems/q1', { courseCode: 'FIN301', title: 'Quiz 1', online: { status: 'open', durationMin: 10 } });
  await put('gradeItems/q2', { courseCode: 'FIN301', title: 'Quiz 2', online: { status: 'draft', durationMin: 10 } });
  await put('gradeItems/a1', { courseCode: 'FIN301', title: 'Assignment 1', allowSubmission: true });
  await put('gradeItems/a2', { courseCode: 'FIN301', title: 'Assignment 2', allowSubmission: false });
  await put('quizKeys/q1', { answers: { x: 'A' } });
  await put('quizPapers/q1', { questions: [] });
  await put('quizPapers/q2', { questions: [] });
  await put(`checkins/FIN301__${TODAY}`, { code: '123456', expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60000) });
  await put('checkins/FIN301__2026-11-13', { code: '654321', expiresAt: Timestamp.fromMillis(Date.now() - 60000) });
  await put('fileChunks/f1__0', { fileId: 'f1', i: 0, n: 1, data: Bytes.fromUint8Array(new Uint8Array([1, 2, 3])) });
  await put('auditLog/a1', { action: 'Marks changed' });
  await put('errorLog/e1', { message: 'old error' });
  await put('leaveRequests/lr1', { rollNumber: 'BSF-1', authUid: 's1', status: 'pending', from: TODAY, to: TODAY, courseCode: '', reason: 'Sick', studentName: 'Ali' });
  await put('feedbackSurveys/fs1', { courseCode: 'FIN301', title: 'Mid feedback', status: 'open', questions: [{ id: 'q1', type: 'rating', text: 'Clear?' }] });
  await put('feedbackSurveys/fs2', { courseCode: 'FIN301', title: 'Old', status: 'closed', questions: [] });
  await put('feedbackSurveys/fs3', { courseCode: 'ECO101', title: 'Other course', status: 'open', questions: [] });
  await put('leaveRequests/lr2', { rollNumber: 'BSF-1', authUid: 's1', status: 'approved', from: TODAY, to: TODAY, courseCode: '', reason: 'Sick', studentName: 'Ali' });
});

const admin = env.authenticatedContext('admin1').firestore();
const s1 = env.authenticatedContext('s1').firestore();          // student BSF-1
const s2 = env.authenticatedContext('s2').firestore();          // student BSF-2
const stranger = env.authenticatedContext('nobody').firestore(); // signed in, but not a student
const anon = env.unauthenticatedContext().firestore();           // not signed in

// ---------------- admin ----------------
await t('admin can read and write students', async () => {
  await ok(getDoc(doc(admin, 'students/BSF-2')));
  await ok(updateDoc(doc(admin, 'students/BSF-2'), { name: 'Sara A.' }));
});
await t('nobody can create admin accounts from the app', () => no(setDoc(doc(s1, 'admins/s1'), { name: 'me' })));
await t('admin can read the answer key', () => ok(getDoc(doc(admin, 'quizKeys/q1'))));

// ---------------- students & logins ----------------
await t('student reads own record', () => ok(getDoc(doc(s1, 'students/BSF-1'))));
await t("student cannot read another student's record", () => no(getDoc(doc(s1, 'students/BSF-2'))));
// v4.4: passwords are private — never written into the database
await t('student cannot store a password in the database', () => no(updateDoc(doc(s1, 'students/BSF-1'), { loginPassword: 'newpass1' })));
await t('student can remove an old stored password', () => ok(updateDoc(doc(s1, 'students/BSF-1'), { loginPassword: deleteField(), mustChangePassword: false, passwordChangedAt: '2026-11-18T10:00:00Z' })));
await t('student cannot switch "must change password" back on', () => no(updateDoc(doc(s1, 'students/BSF-1'), { mustChangePassword: true })));
await t('student cannot change own name or courses', () => no(updateDoc(doc(s1, 'students/BSF-1'), { name: 'Hacker' })));
await t('student cannot change which login is theirs', () => no(updateDoc(doc(s1, 'students/BSF-1'), { authUid: 'someoneElse' })));
await t('recovery email must be the email they really sign in with', async () => {
  const s1mail = env.authenticatedContext('s1', { email: 'ali@gmail.com' }).firestore();
  await no(updateDoc(doc(s1mail, 'students/BSF-1'), { recoveryEmail: 'other@gmail.com' }));
  await ok(updateDoc(doc(s1mail, 'students/BSF-1'), { recoveryEmail: 'ali@gmail.com' }));
});
await t('student marks own sign-in hint "email linked"', () => ok(updateDoc(doc(s1, 'studentLogins/BSF-1'), { emailLinked: true })));
await t("student cannot change another student's sign-in entry", () => no(updateDoc(doc(s1, 'studentLogins/BSF-2'), { emailLinked: true })));
await t('student cannot change where their roll number signs in', () => no(updateDoc(doc(s1, 'studentLogins/BSF-1'), { authEmail: 'evil@x.com' })));
await t('login page can look up one roll number (signed out)', () => ok(getDoc(doc(anon, 'studentLogins/BSF-1'))));
await t('signed-out visitors cannot list all roll numbers', () => no(getDocs(collection(anon, 'studentLogins'))));
await t('students cannot change login lookups', () => no(setDoc(doc(s1, 'studentLogins/BSF-9'), { authEmail: 'x' })));

// ---------------- attendance & marks ----------------
await t('student reads own attendance', () => ok(getDoc(doc(s1, 'attendanceSummary/FIN301__BSF-1'))));
await t("student cannot read another's attendance", () => no(getDoc(doc(s1, 'attendanceSummary/FIN301__BSF-2'))));
await t('student cannot change attendance', () => no(updateDoc(doc(s1, 'attendanceSummary/FIN301__BSF-1'), { days: { [TODAY]: 'present' } })));
await t('student reads own marks', () => ok(getDoc(doc(s1, 'gradeMarks/m1'))));
await t("student cannot read another's marks", () => no(getDoc(doc(s1, 'gradeMarks/m2'))));
await t('student cannot change marks', () => no(updateDoc(doc(s1, 'gradeMarks/m1'), { marks: 10 })));
await t('signed-out visitors read nothing', async () => {
  await no(getDoc(doc(anon, 'courses/FIN301')));
  await no(getDoc(doc(anon, 'attendanceSummary/FIN301__BSF-1')));
});

// ---------------- quizzes ----------------
await t('students can never read the answer key', () => no(getDoc(doc(s1, 'quizKeys/q1'))));
await t('students read the paper of an open quiz', () => ok(getDoc(doc(s1, 'quizPapers/q1'))));
await t('students cannot read a draft quiz paper', () => no(getDoc(doc(s1, 'quizPapers/q2'))));
const attempt = (roll, item, extra = {}) => ({ itemId: item, rollNumber: roll, courseCode: 'FIN301', status: 'started', startedAt: serverTimestamp(), answers: {}, tabSwitches: 0, ...extra });
await t('student starts own attempt on an open quiz', () => ok(setDoc(doc(s1, 'quizAttempts/q1__BSF-1'), attempt('BSF-1', 'q1'))));
await t('student cannot start an attempt for someone else', () => no(setDoc(doc(s1, 'quizAttempts/q1__BSF-2'), attempt('BSF-2', 'q1'))));
await t('student cannot start a draft quiz', () => no(setDoc(doc(s1, 'quizAttempts/q2__BSF-1'), attempt('BSF-1', 'q2'))));
await t('student cannot fake the start time', () => no(setDoc(doc(s2, 'quizAttempts/q1__BSF-2'), attempt('BSF-2', 'q1', { startedAt: Timestamp.fromMillis(Date.now() + 3600000) }))));
await t('student saves answers and submits within time', async () => {
  await ok(updateDoc(doc(s1, 'quizAttempts/q1__BSF-1'), { answers: { x: 'A' } }));
  await ok(updateDoc(doc(s1, 'quizAttempts/q1__BSF-1'), { status: 'submitted', submittedAt: serverTimestamp() }));
});
await t('student cannot change answers after submitting', () => no(updateDoc(doc(s1, 'quizAttempts/q1__BSF-1'), { answers: { x: 'B' } })));
await t('student cannot give themselves a score', () => no(updateDoc(doc(s2, 'quizAttempts/q1__BSF-1'), { score: 10 })));

// ---------------- check-in ----------------
const ci = (roll, code, date = TODAY) => ({ courseCode: 'FIN301', date, rollNumber: roll, code, at: serverTimestamp() });
await t('students cannot read the check-in code', () => no(getDoc(doc(s1, `checkins/FIN301__${TODAY}`))));
await t('check-in with the right code works', () => ok(setDoc(doc(s1, `checkinResponses/FIN301__${TODAY}__BSF-1`), ci('BSF-1', '123456'))));
await t('check-in with a wrong code is refused', () => no(setDoc(doc(s2, `checkinResponses/FIN301__${TODAY}__BSF-2`), ci('BSF-2', '000000'))));
await t('check-in after the code expired is refused', () => no(setDoc(doc(s2, 'checkinResponses/FIN301__2026-11-13__BSF-2'), ci('BSF-2', '654321', '2026-11-13'))));
await t('cannot check in for another student', () => no(setDoc(doc(s1, `checkinResponses/FIN301__${TODAY}__BSF-2`), ci('BSF-2', '123456'))));

// ---------------- submissions ----------------
const sub = (roll, item, url = 'https://drive.google.com/x') => ({ itemId: item, rollNumber: roll, courseCode: 'FIN301', url, note: '', submittedAt: serverTimestamp() });
await t('student submits own assignment link', () => ok(setDoc(doc(s1, 'submissions/a1__BSF-1'), sub('BSF-1', 'a1'))));
await t('submission refused when online submission is off', () => no(setDoc(doc(s1, 'submissions/a2__BSF-1'), sub('BSF-1', 'a2'))));
await t('only https links accepted', () => no(setDoc(doc(s2, 'submissions/a1__BSF-2'), sub('BSF-2', 'a1', 'javascript:alert(1)'))));

// ---------------- files, history, error log ----------------
await t('students can open uploaded file pieces', () => ok(getDoc(doc(s1, 'fileChunks/f1__0'))));
await t('students cannot upload or delete file pieces', async () => {
  await no(setDoc(doc(s1, 'fileChunks/x__0'), { data: Bytes.fromUint8Array(new Uint8Array([1])) }));
  await no(deleteDoc(doc(s1, 'fileChunks/f1__0')));
});
await t('change history is admin-only', async () => {
  await no(getDoc(doc(s1, 'auditLog/a1')));
  await no(addDoc(collection(s1, 'auditLog'), { action: 'x' }));
  await ok(getDoc(doc(admin, 'auditLog/a1')));
});
await t('history entries can never be edited', () => no(updateDoc(doc(admin, 'auditLog/a1'), { action: 'changed' })));
const err = (extra = {}) => ({ at: serverTimestamp(), atLocal: new Date().toISOString(), page: 'student-dashboard.html', message: 'boom', where: 'js/x.js:1', version: '4.2', role: 'student', ua: 'Mozilla/5.0', ...extra });
await t('a signed-in app can add an error note', () => ok(addDoc(collection(s1, 'errorLog'), err())));
await t('signed-out visitors cannot add error notes', () => no(addDoc(collection(anon, 'errorLog'), err())));
await t('error notes with extra fields are refused', () => no(addDoc(collection(s1, 'errorLog'), err({ rollNumber: 'BSF-1' }))));
await t('very long error notes are refused', () => no(addDoc(collection(s1, 'errorLog'), err({ message: 'x'.repeat(301) }))));
await t('students cannot read or delete error notes', async () => {
  await no(getDoc(doc(s1, 'errorLog/e1')));
  await no(deleteDoc(doc(s1, 'errorLog/e1')));
});
await t('admin reads and clears error notes', async () => {
  await ok(getDoc(doc(admin, 'errorLog/e1')));
  await ok(deleteDoc(doc(admin, 'errorLog/e1')));
});

// ---------------- leave requests ----------------
const leave = (roll, uid, extra = {}) => ({ rollNumber: roll, studentName: 'Ali', authUid: uid, courseCode: 'FIN301', from: TODAY, to: TODAY, reason: 'Fever', status: 'pending', createdAt: serverTimestamp(), ...extra });
await t('student sends own pending leave request', () => ok(addDoc(collection(s1, 'leaveRequests'), leave('BSF-1', 's1'))));
await t('student cannot send an already-approved request', () => no(addDoc(collection(s1, 'leaveRequests'), leave('BSF-1', 's1', { status: 'approved' }))));
await t('student cannot request leave for someone else', () => no(addDoc(collection(s1, 'leaveRequests'), leave('BSF-2', 's1'))));
await t("'To' date before 'From' is refused", () => no(addDoc(collection(s1, 'leaveRequests'), leave('BSF-1', 's1', { to: '2026-11-01' }))));
await t('student lists only own requests', () => ok(getDocs(query(collection(s1, 'leaveRequests'), where('authUid', '==', 's1')))));
await t("student cannot read another student's requests", () => no(getDocs(query(collection(s2, 'leaveRequests'), where('authUid', '==', 's1')))));
await t('student cannot approve own request', () => no(updateDoc(doc(s1, 'leaveRequests/lr1'), { status: 'approved' })));
await t('student withdraws a pending request', () => ok(deleteDoc(doc(s1, 'leaveRequests/lr1'))));
await t('student cannot delete a decided request', () => no(deleteDoc(doc(s1, 'leaveRequests/lr2'))));

// ---------------- feature switches (v5.0) ----------------
const setFeatures = f => env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'settings/app'), { features: f }));
await t('students cannot switch features on or off', () => no(updateDoc(doc(s1, 'settings/app'), { features: { leave: true } })));
await t('admin can switch features', () => ok(updateDoc(doc(admin, 'settings/app'), { features: { leave: true } })));
await setFeatures({ leave: false, checkin: false, submissions: false, onlineQuizzes: false });
await t('leave switched off: leave requests refused', () => no(addDoc(collection(s1, 'leaveRequests'), leave('BSF-1', 's1'))));
await t('check-in switched off: check-in refused even with the right code', () => no(setDoc(doc(s2, `checkinResponses/FIN301__${TODAY}__BSF-2`), ci('BSF-2', '123456'))));
await t('submissions switched off: links refused', () => no(setDoc(doc(s2, 'submissions/a1__BSF-2'), sub('BSF-2', 'a1'))));
await t('online quizzes switched off: new attempts refused', () => no(setDoc(doc(s2, 'quizAttempts/q1__BSF-2'), attempt('BSF-2', 'q1'))));
await t('switches never block the lecturer', () => ok(getDoc(doc(admin, 'leaveRequests/lr2'))));
await setFeatures({ leave: true });  // others missing = on
await t('switched back on: leave requests work again', () => ok(addDoc(collection(s1, 'leaveRequests'), leave('BSF-1', 's1'))));
await t('a missing switch counts as on', () => ok(setDoc(doc(s2, `checkinResponses/FIN301__${TODAY}__BSF-2`), ci('BSF-2', '123456'))));

// ---------------- course feedback (v5.0, anonymous) ----------------
const answer = (dbx, sid, roll, uid, course = 'FIN301', extra = {}) => {
  const b = writeBatch(dbx);
  b.set(doc(dbx, 'feedbackMarkers/' + sid + '__' + uid), { surveyId: sid, rollNumber: roll, courseCode: course });
  b.set(doc(collection(dbx, 'feedbackResponses')), { surveyId: sid, courseCode: course, answers: { q1: 4 }, ...extra });
  return b.commit();
};
await t('student reads an open survey', () => ok(getDoc(doc(s1, 'feedbackSurveys/fs1'))));
await t('students cannot create or change surveys', () => no(updateDoc(doc(s1, 'feedbackSurveys/fs1'), { status: 'closed' })));
await t('a response alone (without the "answered" marker) is refused', () => no(addDoc(collection(s1, 'feedbackResponses'), { surveyId: 'fs1', courseCode: 'FIN301', answers: { q1: 5 } })));
await t('a response carrying a name or roll number is refused', () => no(answer(s1, 'fs1', 'BSF-1', 's1', 'FIN301', { rollNumber: 'BSF-1' })));
await t('student answers an open survey once', () => ok(answer(s1, 'fs1', 'BSF-1', 's1')));
await t('…and cannot answer it a second time', () => no(answer(s1, 'fs1', 'BSF-1', 's1')));
await t('…nor send a second response on its own', () => no(addDoc(collection(s1, 'feedbackResponses'), { surveyId: 'fs1', courseCode: 'FIN301', answers: { q1: 1 } })));
await t('student sees that they have answered', () => ok(getDoc(doc(s1, 'feedbackMarkers/fs1__s1'))));
await t("student cannot see whether others answered", () => no(getDoc(doc(s2, 'feedbackMarkers/fs1__s1'))));
await t('students can never read the answers', () => no(getDocs(collection(s1, 'feedbackResponses'))));
await t('cannot answer a closed survey', () => no(answer(s2, 'fs2', 'BSF-2', 's2')));
await t("cannot answer another course's survey", () => no(answer(s2, 'fs3', 'BSF-2', 's2', 'ECO101')));
await t('cannot answer in someone else\'s name', () => no(answer(s2, 'fs1', 'BSF-1', 's2')));
await t('admin reads the answers and who has answered', async () => {
  await ok(getDocs(collection(admin, 'feedbackResponses')));
  await ok(getDocs(collection(admin, 'feedbackMarkers')));
});
await setFeatures({ feedback: false });
await t('feedback switched off: answers refused', () => no(answer(s2, 'fs1', 'BSF-2', 's2')));
await setFeatures({});
await t('feedback back on: second student answers', () => ok(answer(s2, 'fs1', 'BSF-2', 's2')));

// ---------------- question bank (v5.0) ----------------
await t('question bank: lecturer only (it holds the answers)', async () => {
  await ok(setDoc(doc(admin, 'questionBank/b1'), { courseCode: 'FIN301', type: 'mcq', text: 'Q?', options: ['a', 'b'], key: 0, marks: 1 }));
  await no(getDoc(doc(s1, 'questionBank/b1')));
  await no(getDocs(collection(s1, 'questionBank')));
  await no(setDoc(doc(s1, 'questionBank/b2'), { text: 'x' }));
});

// ---------------- members only (v4.3) ----------------
await t('before activation: a signed-in stranger can still read courses (no downtime during upgrade)', () => ok(getDoc(doc(stranger, 'courses/FIN301'))));
await t('students cannot add themselves to the members list', () => no(setDoc(doc(s1, 'members/s1'), { role: 'student', rollNumber: 'BSF-1' })));
await t('a stranger cannot switch members-only on or off', () => no(setDoc(doc(stranger, 'settings/membersActive'), { at: 'x' })));
await t('admin can write the members list and switch it on', async () => {
  await ok(setDoc(doc(admin, 'members/admin1'), { role: 'admin' }));
  await ok(setDoc(doc(admin, 'members/s1'), { role: 'student', rollNumber: 'BSF-1' }));
  await ok(setDoc(doc(admin, 'settings/membersActive'), { at: new Date().toISOString() }));
});
// s2 deliberately has NO member entry from here on (like a deleted student's old login).
await t('after activation: strangers read nothing', async () => {
  for (const p of ['courses/FIN301', 'settings/app', 'gradeItems/a1', 'quizPapers/q1', 'fileChunks/f1__0']) await no(getDoc(doc(stranger, p)));
  await no(getDocs(collection(stranger, 'announcements')));
});
await t('after activation: strangers cannot add error notes', () => no(addDoc(collection(stranger, 'errorLog'), err())));
await t('after activation: members read course data as before', async () => {
  for (const p of ['courses/FIN301', 'settings/app', 'gradeItems/a1', 'quizPapers/q1', 'fileChunks/f1__0']) await ok(getDoc(doc(s1, p)));
  await ok(getDocs(collection(s1, 'announcements')));
});
await t('after activation: a login without a member entry is blocked', () => no(getDoc(doc(s2, 'courses/FIN301'))));
await t('the admin always has access', () => ok(getDoc(doc(admin, 'courses/FIN301'))));
await t('a member reads only their own member entry', async () => {
  await ok(getDoc(doc(s1, 'members/s1')));
  await no(getDoc(doc(s1, 'members/admin1')));
});
await t('stranger account cannot read any student data', async () => {
  await no(getDoc(doc(stranger, 'students/BSF-1')));
  await no(getDoc(doc(stranger, 'attendanceSummary/FIN301__BSF-1')));
  await no(getDoc(doc(stranger, 'gradeMarks/m1')));
});
await t('everything not listed in the rules is locked', () => no(getDoc(doc(admin, 'somethingElse/x'))));

await env.cleanup();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
