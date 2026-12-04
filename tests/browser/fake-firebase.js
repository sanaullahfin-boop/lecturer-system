// In-memory stand-in for the Firebase compat SDK (test harness only).
// Data persists across page loads in localStorage['__fakedb'].
(function () {
  const LS = window.localStorage;
  const load = () => JSON.parse(LS.getItem('__fakedb') || '{}');
  const save = d => LS.setItem('__fakedb', JSON.stringify(d));
  window.__writes = [];
  window.__reads = 0;

  const DELETE = { __fv: 'delete' };
  const SERVER_TS = { __fv: 'serverTimestamp' };
  const nowMs = () => Date.now() + (window.__fakeNowOffset || 0);
  class Timestamp {
    constructor(seconds, nanoseconds) { this.seconds = seconds; this.nanoseconds = nanoseconds || 0; }
    static fromDate(d) { const ms = d.getTime(); return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); }
    static now() { return Timestamp.fromDate(new Date(nowMs())); }
    toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
    toDate() { return new Date(this.toMillis()); }
    toJSON() { return { seconds: this.seconds, nanoseconds: this.nanoseconds }; }
  }
  class FBlob {
    constructor(b64) { this._b64 = b64; }
    static fromUint8Array(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return new FBlob(btoa(s)); }
    static fromBase64String(b) { return new FBlob(b); }
    toBase64() { return this._b64; }
    toUint8Array() { const s = atob(this._b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
    toJSON() { return { __blob: this._b64 }; }
  }
  function revive(x) {
    if (x && typeof x === 'object') {
      if (typeof x.__blob === 'string') return new FBlob(x.__blob);
      if (Array.isArray(x)) return x.map(revive);
      const o = {}; Object.keys(x).forEach(k => { o[k] = revive(x[k]); }); return o;
    }
    return x;
  }
  function arrayRemove(...v) { return { __fv: 'arrayRemove', v }; }
  function arrayUnion(...v) { return { __fv: 'arrayUnion', v }; }
  const DOCID = { __docid: true };

  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function applyValue(oldV, newV, merge) {
    if (newV && newV.__fv === 'delete') return undefined;
    if (newV && newV.__fv === 'serverTimestamp') { const ms = nowMs(); return { seconds: Math.floor(ms / 1000), nanoseconds: (ms % 1000) * 1e6 }; }
    if (newV instanceof Timestamp) return newV.toJSON();
    if (newV instanceof FBlob) return newV.toJSON();
    if (newV === undefined) throw new Error('Function setDoc() called with invalid data. Unsupported field value: undefined');
    if (newV && newV.__fv === 'arrayRemove') return (oldV || []).filter(x => !newV.v.includes(x));
    if (newV && newV.__fv === 'arrayUnion') return [...new Set([...(oldV || []), ...newV.v])];
    if (merge && newV && typeof newV === 'object' && !Array.isArray(newV) && oldV && typeof oldV === 'object' && !Array.isArray(oldV)) {
      const out = { ...oldV };
      Object.keys(newV).forEach(k => { const v = applyValue(out[k], newV[k], true); if (v === undefined) delete out[k]; else out[k] = v; });
      return out;
    }
    if (newV && typeof newV === 'object' && !Array.isArray(newV)) {
      const out = {};
      Object.keys(newV).forEach(k => { const v = applyValue(undefined, newV[k], false); if (v !== undefined) out[k] = v; });
      return out;
    }
    return clone(newV);
  }

  class DocSnap {
    constructor(col, id, data) { this.id = id; this._d = data; this.exists = data !== undefined; this.ref = new DocRef(col, id); }
    data() { return revive(clone(this._d)); }
  }
  class QuerySnap {
    constructor(docs) { this.docs = docs; this.size = docs.length; this.empty = !docs.length; }
    forEach(f) { this.docs.forEach(f); }
  }
  function me() { return JSON.parse(LS.getItem('__fakeauth') || 'null'); }
  function isAdmin() { const u = me(); return !!(u && (load().admins || {})[u.uid]); }
  function deny() { return Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })); }
  const MEMBER_GATED = ['courses', 'coursePlans', 'settings', 'gradeItems', 'announcements', 'courseContent', 'ebooks', 'fileChunks', 'quizPapers', 'feedbackSurveys'];
  const freshMarkers = new Set();   // markers created in this save (mirrors existsAfter + !exists)
  function memberBlocked(col) {
    if (!MEMBER_GATED.includes(col) || isAdmin()) return false;
    const u = me(); if (!u) return true;
    const d = load();
    if (!(d.settings || {}).membersActive) return false;
    return !(d.members || {})[u.uid];
  }
  function ruleCheck(op, col, id, data) {
    if (isAdmin()) return null;
    const d = load();
    if (op === 'get' && memberBlocked(col)) return deny();
    const FEATURE_OF = { quizAttempts: 'onlineQuizzes', checkinResponses: 'checkin', submissions: 'submissions', leaveRequests: 'leave', feedbackResponses: 'feedback' };
    if (op !== 'get' && op !== 'delete' && FEATURE_OF[col]) {
      const feats = ((d.settings || {}).app || {}).features || {};
      if (feats[FEATURE_OF[col]] === false) return deny();
    }
    if (col === 'students' && op === 'update') {
      const u = me(), stu = (d.students || {})[id];
      if (!u || !stu || stu.authUid !== u.uid) return deny();
      const ok = ['loginPassword', 'mustChangePassword', 'passwordChangedAt', 'recoveryEmail'];
      if (Object.keys(data).some(k => !ok.includes(k))) return deny();
      if ('loginPassword' in data && data.loginPassword !== DELETE) return deny();
      if ('mustChangePassword' in data && data.mustChangePassword !== false) return deny();
      if ('recoveryEmail' in data && data.recoveryEmail !== u.email) return deny();
    }
    if (col === 'studentLogins' && op !== 'get') {
      const u = me(), stu = (d.students || {})[id];
      if (op !== 'update' || !u || !stu || stu.authUid !== u.uid) return deny();
      if (Object.keys(data).some(k => k !== 'emailLinked') || data.emailLinked !== true) return deny();
    }
    if (col === 'questionBank') return deny();
    if (col === 'feedbackSurveys' && op !== 'get') return deny();
    if (col === 'feedbackMarkers') {
      const u = me(); if (!u) return deny();
      if (op === 'get') return id.split('__')[1] === u.uid ? null : deny();
      if (op !== 'set' || (d.feedbackMarkers || {})[id]) return deny();
      const sv = (d.feedbackSurveys || {})[data.surveyId] || {}, stu = (d.students || {})[data.rollNumber];
      if (Object.keys(data).some(k => !['surveyId', 'rollNumber', 'courseCode'].includes(k))) return deny();
      if (id !== data.surveyId + '__' + u.uid || !stu || stu.authUid !== u.uid || sv.status !== 'open' || data.courseCode !== sv.courseCode || !(stu.course || []).includes(sv.courseCode)) return deny();
      freshMarkers.add(id); return null;
    }
    if (col === 'feedbackResponses') {
      const u = me(); if (!u || op !== 'set') return deny();
      const sv = (d.feedbackSurveys || {})[data.surveyId] || {};
      if (Object.keys(data).some(k => !['surveyId', 'courseCode', 'answers'].includes(k))) return deny();
      if (sv.status !== 'open' || data.courseCode !== sv.courseCode || !freshMarkers.has(data.surveyId + '__' + u.uid)) return deny();
      freshMarkers.delete(data.surveyId + '__' + u.uid); return null;
    }
    if (col === 'members') { const u = me(); if (op !== 'get' || !u || u.uid !== id) return deny(); }
    if (col === 'settings' && op !== 'get') return deny();
    if (col === 'errorLog' && op === 'set' && memberBlocked('courses')) return deny();
    if (col === 'quizKeys') return deny();
    if (col === 'quizPapers') {
      if (op !== 'get') return deny();
      const it = (d.gradeItems || {})[id];
      if (!it || !it.online || !['open', 'closed'].includes(it.online.status)) return deny();
    }
    if (col === 'checkins') return deny();
    if (col === 'auditLog') return deny();
    if (col === 'errorLog') {
      if (op !== 'set') return deny();
      const ok = ['at', 'atLocal', 'page', 'message', 'where', 'version', 'role', 'ua'];
      if (!me() || Object.keys(data).some(k => !ok.includes(k)) || String(data.message).length > 300 || String(data.ua).length > 160) return deny();
      return null;
    }
    if (col === 'fileChunks' && op !== 'get') return deny();
    if (col === 'leaveRequests' && op !== 'get') {
      const u = me(); const stu = (d.students || {})[data && data.rollNumber];
      if (op === 'delete') { const cur = (d.leaveRequests || {})[id]; if (!cur || !u || cur.authUid !== u.uid || cur.status !== 'pending') return deny(); return null; }
      if (op !== 'set' || (d.leaveRequests || {})[id]) return deny();
      if (!stu || !u || stu.authUid !== u.uid || data.authUid !== u.uid || data.status !== 'pending') return deny();
      const ok = ['rollNumber', 'studentName', 'authUid', 'courseCode', 'from', 'to', 'reason', 'status', 'createdAt'];
      if (Object.keys(data).some(k => !ok.includes(k)) || !(data.to >= data.from) || !(data.reason || '').trim()) return deny();
    }
    if (col === 'checkinResponses' && op !== 'get') {
      const parts = id.split('__'); const u = me(); const stu = (d.students || {})[parts[2]];
      if (!stu || !u || stu.authUid !== u.uid) return deny();
      if ((d.checkinResponses || {})[id]) return deny();
      const ci = (d.checkins || {})[parts[0] + '__' + parts[1]];
      if (!ci || ci.code !== data.code || nowMs() >= ci.expiresAt.seconds * 1000) return deny();
    }
    if (col === 'submissions' && op !== 'get') {
      const parts = id.split('__'); const u = me(); const stu = (d.students || {})[parts[1]];
      if (!stu || !u || stu.authUid !== u.uid) return deny();
      if (!((d.gradeItems || {})[parts[0]] || {}).allowSubmission) return deny();
      if (!/^https:\/\/.+/.test(data.url || '')) return deny();
    }
    if (col === 'quizAttempts' && op !== 'get') {
      const cur = (d.quizAttempts || {})[id];
      const roll = id.split('__')[1], u = me();
      const stu = (d.students || {})[roll];
      if (!stu || !u || stu.authUid !== u.uid) return deny();
      const itemId = id.split('__')[0];
      const on = ((d.gradeItems || {})[itemId] || {}).online || {};
      if (!cur) {
        if (on.status !== 'open') return deny();
        const now = nowMs();
        if (on.opensAtTs && now < on.opensAtTs.seconds * 1000) return deny();
        if (on.closesAtTs && now >= on.closesAtTs.seconds * 1000) return deny();
      } else {
        if (cur.status !== 'started') return deny();
        if (nowMs() > cur.startedAt.seconds * 1000 + (on.durationMin * 60 + 120) * 1000) return deny();
        const allowed = ['answers', 'status', 'submittedAt', 'tabSwitches'];
        if (Object.keys(data || {}).some(k => !allowed.includes(k))) return deny();
      }
    }
    return null;
  }
  function maybeFail(col) {
    const f = window.__failCollections || [];
    if (f.includes(col)) return Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }));
    return null;
  }
  class DocRef {
    constructor(col, id) { this.col = col; this.id = id; }
    get() { const f = maybeFail(this.col) || ruleCheck('get', this.col, this.id); if (f) return f; window.__reads++; const d = load(); return Promise.resolve(new DocSnap(this.col, this.id, (d[this.col] || {})[this.id])); }
    set(data, opts) {
      const rf = ruleCheck('set', this.col, this.id, data); if (rf) return rf;
      const d = load(); d[this.col] = d[this.col] || {};
      const merged = applyValue(opts && opts.merge ? d[this.col][this.id] : undefined, data, !!(opts && opts.merge));
      d[this.col][this.id] = merged; save(d); window.__writes.push(['set', this.col, this.id]); return Promise.resolve();
    }
    update(data) {
      const rf = ruleCheck('update', this.col, this.id, data); if (rf) return rf;
      const d = load();
      if (!d[this.col] || !d[this.col][this.id]) return Promise.reject(new Error('No document to update: ' + this.col + '/' + this.id));
      const cur = d[this.col][this.id];
      Object.keys(data).forEach(k => { const v = applyValue(cur[k], data[k], false); if (v === undefined) delete cur[k]; else cur[k] = v; });
      save(d); window.__writes.push(['update', this.col, this.id]); return Promise.resolve();
    }
    delete() { const rf = ['leaveRequests', 'auditLog', 'fileChunks', 'settings', 'members', 'feedbackSurveys', 'feedbackMarkers', 'feedbackResponses'].includes(this.col) ? ruleCheck('delete', this.col, this.id) : null; if (rf) return rf; const d = load(); if (d[this.col]) delete d[this.col][this.id]; save(d); window.__writes.push(['delete', this.col, this.id]); return Promise.resolve(); }
  }
  class Query {
    constructor(col, filters, order, lim) { this.col = col; this.filters = filters || []; this.order = order || null; this.lim = lim || null; }
    where(field, op, val) {
      if (op === 'in' && Array.isArray(val) && val.length > 30) throw new Error("'in' supports up to 30 values");
      return new Query(this.col, [...this.filters, [field, op, val]], this.order, this.lim);
    }
    orderBy(field, dir) { return new Query(this.col, this.filters, [field, dir || 'asc'], this.lim); }
    limit(n) { return new Query(this.col, this.filters, this.order, n); }
    get() {
      const f = maybeFail(this.col); if (f) return f;
      if (['auditLog', 'errorLog', 'checkins', 'quizKeys', 'attendance', 'members', 'feedbackResponses', 'feedbackMarkers', 'questionBank'].includes(this.col) && !isAdmin()) return deny();
      if (memberBlocked(this.col)) return deny();
      const d = load();
      let docs = Object.entries(d[this.col] || {}).map(([id, data]) => new DocSnap(this.col, id, data));
      this.filters.forEach(([field, op, val]) => {
        docs = docs.filter(s => {
          const v = field && field.__docid ? s.id : s._d[field];
          if (op === '==') return v === val;
          if (op === 'in') return val.includes(v);
          if (op === '>=') return v !== undefined && v >= val;
          if (op === '<=') return v !== undefined && v <= val;
          if (op === 'array-contains') return Array.isArray(v) && v.includes(val);
          throw new Error('op ' + op);
        });
      });
      if (this.order) {
        const [fld, dir] = this.order;
        docs = docs.filter(s => s._d[fld] !== undefined).sort((a, b) => (a._d[fld] < b._d[fld] ? -1 : a._d[fld] > b._d[fld] ? 1 : 0) * (dir === 'desc' ? -1 : 1));
      }
      if (this.lim) docs = docs.slice(0, this.lim);
      window.__reads += Math.max(1, docs.length);
      return Promise.resolve(new QuerySnap(docs));
    }
  }
  class Collection extends Query {
    constructor(name) { super(name); }
    doc(id) { return new DocRef(this.col, id || Math.random().toString(36).slice(2, 12)); }
    add(data) { const ref = this.doc(); return ref.set(data).then(() => ref); }
  }
  class Batch {
    constructor() { this.ops = []; }
    set(ref, data, opts) { this.ops.push(() => ref.set(data, opts)); return this; }
    update(ref, data) { this.ops.push(() => ref.update(data)); return this; }
    delete(ref) { this.ops.push(() => ref.delete()); return this; }
    async commit() { if (this.ops.length > 500) throw new Error('batch too large ' + this.ops.length); for (const op of this.ops) await op(); }
  }
  const db = {
    collection: n => new Collection(n),
    batch: () => new Batch(),
    enablePersistence: () => Promise.resolve()
  };

  // ---- auth ----
  let listeners = [];
  function currentUserObj() {
    const u = JSON.parse(LS.getItem('__fakeauth') || 'null');
    if (!u) return null;
    return Object.assign({}, u, {
      updatePassword(p) { const users = JSON.parse(LS.getItem('__fakeusers') || '{}'); users[u.email] = { uid: u.uid, password: p }; LS.setItem('__fakeusers', JSON.stringify(users)); return Promise.resolve(); },
      verifyBeforeUpdateEmail(newEmail) {
        const users = JSON.parse(LS.getItem('__fakeusers') || '{}');
        if (users[newEmail]) return Promise.reject(Object.assign(new Error('in use'), { code: 'auth/email-already-in-use' }));
        LS.setItem('__pendingEmail', JSON.stringify({ uid: u.uid, from: u.email, to: newEmail }));
        return Promise.resolve();
      },
      reauthenticateWithCredential(cred) {
        const users = JSON.parse(LS.getItem('__fakeusers') || '{}');
        const rec = users[cred.email];
        if (!rec || rec.password !== cred.password) return Promise.reject(Object.assign(new Error('wrong'), { code: 'auth/wrong-password' }));
        return Promise.resolve();
      }
    });
  }
  function makeAuth(isSecondary) {
    let secUser = null;
    return {
      get currentUser() { return isSecondary ? secUser : currentUserObj(); },
      onAuthStateChanged(cb) { listeners.push(cb); setTimeout(() => cb(currentUserObj()), 0); return () => {}; },
      sendPasswordResetEmail(email) {
        const sent = JSON.parse(LS.getItem('__resetEmails') || '[]'); sent.push(email); LS.setItem('__resetEmails', JSON.stringify(sent));
        return Promise.resolve();
      },
      signInWithEmailAndPassword(email, password) {
        const users = JSON.parse(LS.getItem('__fakeusers') || '{}');
        const rec = users[email];
        if (!rec || rec.password !== password) return Promise.reject(Object.assign(new Error('bad'), { code: 'auth/invalid-credential' }));
        const u = { uid: rec.uid, email };
        if (isSecondary) { secUser = Object.assign({}, u, { updatePassword(p) { users[email].password = p; LS.setItem('__fakeusers', JSON.stringify(users)); return Promise.resolve(); } }); return Promise.resolve({ user: secUser }); }
        LS.setItem('__fakeauth', JSON.stringify(u));
        return Promise.resolve({ user: currentUserObj() });
      },
      createUserWithEmailAndPassword(email, password) {
        const users = JSON.parse(LS.getItem('__fakeusers') || '{}');
        if (users[email]) return Promise.reject(Object.assign(new Error('in use'), { code: 'auth/email-already-in-use' }));
        const uid = 'uid_' + Math.random().toString(36).slice(2, 10);
        users[email] = { uid, password }; LS.setItem('__fakeusers', JSON.stringify(users));
        secUser = { uid, email };
        return Promise.resolve({ user: secUser });
      },
      signOut() { if (isSecondary) { secUser = null; } else { LS.removeItem('__fakeauth'); } return Promise.resolve(); }
    };
  }
  const primaryAuth = makeAuth(false);
  const apps = {};
  const firebase = {
    initializeApp(cfg, name) { const app = { name: name || '[DEFAULT]', auth: () => (name ? (app._a = app._a || makeAuth(true)) : primaryAuth) }; apps[name || '[DEFAULT]'] = app; return app; },
    app(name) { if (!apps[name || '[DEFAULT]']) throw new Error('No app ' + name); return apps[name || '[DEFAULT]']; },
    auth: Object.assign(() => primaryAuth, { EmailAuthProvider: { credential: (email, password) => ({ email, password }) } }),
    appCheck: () => ({ activate(key, refresh) { window.__appCheck = { key, refresh }; } }),
    firestore: Object.assign(() => db, { FieldValue: { delete: () => DELETE, arrayRemove, arrayUnion, serverTimestamp: () => SERVER_TS }, FieldPath: { documentId: () => DOCID }, Timestamp, Blob: FBlob })
  };
  window.firebase = firebase;
  // test helper: the student clicks the link in the confirmation email
  window.__clickEmailLink = function () {
    const p = JSON.parse(LS.getItem('__pendingEmail') || 'null'); if (!p) return false;
    const users = JSON.parse(LS.getItem('__fakeusers') || '{}');
    users[p.to] = users[p.from]; delete users[p.from];
    LS.setItem('__fakeusers', JSON.stringify(users)); LS.removeItem('__pendingEmail'); LS.removeItem('__fakeauth');
    return true;
  };
})();
