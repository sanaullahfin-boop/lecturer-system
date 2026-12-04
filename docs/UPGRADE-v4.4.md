# Upgrading to version 4.4 (Phase 2 — Private passwords)

No marks, attendance or other records change. About 15 minutes.

1. **Back up:** Backup → Download Backup (.json) → save to Google Drive.
2. **Upload** `Sanaullahs-Classroom-v4.4.zip` to GitHub in two rounds, as before (Round 1: everything except `tests`, `tools`, `.github`; Round 2: those three folders).
3. **Publish the rules:** Firebase → Firestore → Rules → paste `docs/firestore.rules` (first line says **v4.4**) → **Publish**.
4. Open the app → **Ctrl+F5** → the menu shows **Version 4.4**.
5. **Settings → Maintenance → Private passwords:**
   - Optional: **Download a private copy first** (only if some students haven't received their passwords yet). Keep that file private.
   - Keep the tick on *"Ask these students to choose a new password at their next sign-in"* → **Remove stored passwords**.
6. **Tell your students** (WhatsApp):
   > Assalam-o-Alaikum. Our classroom app has a security update. Next time you sign in (roll number + your current password), the app will ask you to choose a new private password. Please also open *My Account → Recovery Email* and link your email, so you can reset your password yourself if you forget it. After linking, sign in with your email instead of your roll number.
7. **When a student forgets a password:** Students → Edit → **Give a new temporary password** (share it with Copy or WhatsApp; it's shown once). If the student linked an email: **Send a reset email**.

**Undo:** Firebase → Rules → previous version → Publish, and re-upload v4.3. Removed stored passwords can't be brought back (students' real logins are unaffected).
