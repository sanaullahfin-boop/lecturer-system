// ==========================================================================
// AUTH — shared by index.html (login) and both dashboard pages
// ==========================================================================
// Design decision: no Cloud Functions and no Firebase custom claims, because
// custom claims require an Admin SDK call from a server/Cloud Function, and
// Cloud Functions require the paid Blaze plan even for free-tier usage.
// Instead, role is looked up directly in Firestore:
//   /admins/{uid}        -> exists only for lecturer accounts
//   /students/{rollNo}    -> has a field `authUid` matching the logged-in uid
// Firestore Security Rules (see docs/firestore.rules) enforce that a student
// can only ever read their own /students/{rollNo} document and nothing else.
//
// IMPORTANT: student lookups use a direct get() by roll number wherever
// possible (never a where()-query) — the roll number is either typed by the
// student at login, or cached in localStorage afterward. A direct get() by
// document ID is evaluated unambiguously by Firestore's security rules; a
// where() query asking "which document has this authUid?" can, in some
// situations, be denied by rules that would allow the equivalent direct
// get() just fine. The where() query is kept only as a last-resort fallback
// (e.g. a new device with no cached roll number yet).
// ==========================================================================

const STUDENT_ROLL_CACHE_KEY = "lms_student_roll";

/**
 * Logs the lecturer/administrator in with email + password.
 */
async function loginAsAdmin(email, password) {
  const cred = await auth.signInWithEmailAndPassword(email.trim(), password);
  const adminDoc = await db.collection("admins").doc(cred.user.uid).get();
  if (!adminDoc.exists) {
    await auth.signOut();
    throw new Error("This account is not registered as an administrator.");
  }
  return cred.user;
}

/**
 * Logs a student in with Roll Number + Password.
 * The roll number is translated into a hidden internal email address so we
 * can reuse Firebase's free Email/Password auth without students ever
 * needing a real email account.
 */
async function loginAsStudent(rollNumber, password) {
  const typed = rollNumber.trim();
  // v4.4: a student who linked a real email signs in with that email instead.
  if (typed.includes('@')) return loginStudentByEmail(typed, password);
  const roll = await resolveRollNumber(typed);
  const email = await getStudentAuthEmail(roll);
  let cred;
  try {
    cred = await auth.signInWithEmailAndPassword(email, password);
  } catch (err) {
    // Roll number failed — maybe this student moved to email sign-in.
    if (err && (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password')) {
      let linked = false;
      try { const l = await db.collection('studentLogins').doc(roll).get(); linked = l.exists && l.data().emailLinked === true; } catch (e) { }
      if (linked) throw Object.assign(new Error('Wrong password — or, if you have linked and confirmed your email, type your email address instead of your roll number.'), { code: 'app/email-linked' });
    }
    throw err;
  }

  // Direct get() by roll number (the document's own ID) — not a query.
  const studentDoc = await db.collection("students").doc(roll).get();

  if (!studentDoc.exists || studentDoc.data().authUid !== cred.user.uid) {
    await auth.signOut();
    throw new Error("This account is not linked to a student record.");
  }

  localStorage.setItem(STUDENT_ROLL_CACHE_KEY, roll);
  return { user: cred.user, studentDoc };
}

/** v5.1: "bsf-23-001" finds "BSF-23-001" — tries the roll number as typed, then in capitals, then in small letters. */
async function resolveRollNumber(typed) {
  const tries = [...new Set([typed, typed.toUpperCase(), typed.toLowerCase()])];
  for (const r of tries) {
    try { if ((await db.collection('studentLogins').doc(r).get()).exists) return r; } catch (e) { return typed; }
  }
  return typed;
}

/** v4.4: sign-in with the real email a student linked in My Account. */
async function loginStudentByEmail(email, password) {
  const cred = await auth.signInWithEmailAndPassword(email, password);
  const q = await db.collection('students').where('authUid', '==', cred.user.uid).limit(1).get();
  if (q.empty) {
    await auth.signOut();
    throw new Error('This email is not linked to a student record. Students sign in with their roll number unless they linked an email in My Account.');
  }
  localStorage.setItem(STUDENT_ROLL_CACHE_KEY, q.docs[0].id);
  return { user: cred.user, studentDoc: q.docs[0] };
}

/** True when the login uses the app's hidden internal email (not a real one). */
function isInternalStudentEmail(email) {
  return String(email || '').toLowerCase().endsWith('@' + STUDENT_EMAIL_DOMAIN);
}

function logout() {
  localStorage.removeItem(STUDENT_ROLL_CACHE_KEY);
  return auth.signOut().then(() => {
    window.location.href = "index.html";
  });
}

/**
 * Route guard: call at the top of admin-dashboard.html's script.
 * Redirects to login if not authenticated as an admin.
 */
function requireAdmin(onReady) {
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      window.location.href = "index.html";
      return;
    }
    let adminDoc;
    try {
      adminDoc = await db.collection("admins").doc(user.uid).get();
    } catch (e) {
      // Offline and not cached yet — try the local cache before giving up.
      try { adminDoc = await db.collection("admins").doc(user.uid).get({ source: "cache" }); }
      catch (e2) { adminDoc = null; }
    }
    if (!adminDoc || !adminDoc.exists) {
      window.location.href = "index.html";
      return;
    }
    try {
      await onReady(user, adminDoc.data());
    } catch (e) {
      console.error(e);
      if (typeof toast === "function") toast("Something went wrong loading this page: " + e.message, "error");
    }
  });
}

/**
 * Route guard: call at the top of student-dashboard.html's script.
 * Redirects to login if not authenticated as the owning student.
 *
 * Tries the cached roll number first (a direct, unambiguous get()). Only
 * falls back to the where()-query lookup if there's no cached roll number
 * yet (e.g. first visit on a new device/browser).
 */
function requireStudent(onReady) {
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      window.location.href = "index.html";
      return;
    }

    const cachedRoll = localStorage.getItem(STUDENT_ROLL_CACHE_KEY);
    if (cachedRoll) {
      try {
        const doc = await db.collection("students").doc(cachedRoll).get();
        if (doc.exists && doc.data().authUid === user.uid) {
          runStudentReady(onReady, user, doc);
          return;
        }
      } catch (e) {
        // Cached roll number didn't pan out — fall through to the query below.
      }
    }

    try {
      const studentQuery = await db.collection("students")
        .where("authUid", "==", user.uid)
        .limit(1)
        .get();
      if (studentQuery.empty) {
        window.location.href = "index.html";
        return;
      }
      localStorage.setItem(STUDENT_ROLL_CACHE_KEY, studentQuery.docs[0].id);
      runStudentReady(onReady, user, studentQuery.docs[0]);
    } catch (e) {
      window.location.href = "index.html";
    }
  });
}

async function runStudentReady(onReady, user, doc) {
  const d = doc.data() || {};
  // v4.4: a temporary password from the lecturer must be replaced first.
  if (d.mustChangePassword && !/student-account\.html/.test(location.pathname)) {
    location.replace('student-account.html?first=1');
    return;
  }
  // v4.4: finish linking a real email (after the student clicked the email link).
  if (user.email && user.email.includes('@') && !isInternalStudentEmail(user.email) && d.recoveryEmail !== user.email) {
    try {
      await db.collection('students').doc(doc.id).update({ recoveryEmail: user.email });
      await db.collection('studentLogins').doc(doc.id).update({ emailLinked: true });
    } catch (e) { console.warn('Could not record the linked email', e); }
  }
  try {
    await onReady(user, doc);
  } catch (e) {
    console.error(e);
    if (typeof toast === "function") toast("Something went wrong loading this page: " + e.message, "error");
  }
}
