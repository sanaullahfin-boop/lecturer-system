// ==========================================================================
// WEEKLY AUTOMATIC BACKUP (runs free on GitHub Actions — see docs/AUTO-BACKUP.md)
//
// Reads every collection the app's own Backup page saves, writes one .json file
// in exactly the same format (so Backup → Restore in the app can read it), and
// saves it into your PRIVATE backup repository. Keeps the newest 12 weeks.
//
// Needs three GitHub secrets: FIREBASE_SERVICE_ACCOUNT, BACKUP_REPO, BACKUP_TOKEN.
// ==========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The same collection list the app's Backup page uses (read from js/backup.js). */
export function backupCollections(appRoot = path.join(HERE, '..', '..')) {
  const src = fs.readFileSync(path.join(appRoot, 'js', 'backup.js'), 'utf8');
  const m = src.match(/const BACKUP_COLLECTIONS = \[([\s\S]*?)\];/);
  if (!m) throw new Error('Could not find BACKUP_COLLECTIONS in js/backup.js');
  return [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
}

/** Firestore values → plain JSON, matching what the app writes (timestamps as {seconds, nanoseconds}, bytes as {__bytes}). */
export function toPlain(v) {
  if (v === null || v === undefined) return v;
  if (typeof v === 'object' && typeof v.toDate === 'function' && 'seconds' in v && 'nanoseconds' in v) return { seconds: v.seconds, nanoseconds: v.nanoseconds };
  if (typeof v === 'object' && typeof v.toDate === 'function' && typeof v._seconds === 'number') return { seconds: v._seconds, nanoseconds: v._nanoseconds || 0 };
  if (v instanceof Uint8Array) return { __bytes: Buffer.from(v).toString('base64') };
  if (typeof v === 'object' && typeof v.latitude === 'number' && typeof v.longitude === 'number' && Object.keys(v).length <= 2) return { latitude: v.latitude, longitude: v.longitude };
  if (typeof v === 'object' && typeof v.path === 'string' && typeof v.firestore === 'object') return v.path;   // document reference
  if (Array.isArray(v)) return v.map(toPlain);
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toPlain(x)]));
  return v;
}

/** Builds the backup object from any Firestore-like db (firebase-admin in real use). */
export async function buildBackup(db, collections, { withFiles = false, now = new Date() } = {}) {
  const payload = { exportedAt: now.toISOString(), source: 'weekly automatic backup', collections: {} };
  for (const name of withFiles ? [...collections, 'fileChunks'] : collections) {
    const snap = await db.collection(name).get();
    payload.collections[name] = snap.docs.map(d => ({ id: d.id, data: toPlain(d.data()) }));
  }
  return payload;
}

/** Old backups beyond the newest `keep` (file names are backup-YYYY-MM-DD.json). */
export function filesToPrune(names, keep = 12) {
  return names.filter(n => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse().slice(keep);
}

async function main() {
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  const outDir = process.env.BACKUP_DIR;
  if (!sa || !outDir) throw new Error('FIREBASE_SERVICE_ACCOUNT and BACKUP_DIR must be set');
  const { default: admin } = await import('firebase-admin');
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(sa)) });
  const payload = await buildBackup(admin.firestore(), backupCollections(), { withFiles: process.env.BACKUP_WITH_FILES === 'yes' });
  const name = `backup-${payload.exportedAt.slice(0, 10)}.json`;
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name), JSON.stringify(payload));
  for (const old of filesToPrune(fs.readdirSync(outDir))) fs.unlinkSync(path.join(outDir, old));
  const counts = Object.entries(payload.collections).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.length}`).join(', ');
  console.log(`Saved ${name} — ${counts}`);   // counts only, never the data itself
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error('Weekly backup failed:', e.message); process.exit(1); });
}
