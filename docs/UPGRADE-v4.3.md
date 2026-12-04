# Upgrading to version 4.3 (Phase 1 — Security fixes)

No data is changed or deleted. About 20 minutes. Best done in the evening, when few students are using the app.

**If you have the test copy from v4.2:** do Parts A–D there first, check it, then repeat on your real app.

## Part A — Back up and upload

1. App → **Backup** → **Download Backup (.json)** → save to Google Drive.
2. Extract `Sanaullahs-Classroom-v4.3.zip`.
3. GitHub → **sanaullahfin-boop/lecturer-system** → upload in **two rounds** (GitHub takes at most 100 files at a time):
   - **Round 1:** everything **except** the folders `tests`, `tools` and `.github` → **Commit changes** (`Version 4.3`).
   - **Round 2:** the folders `tests`, `tools` and `.github` → **Commit changes** (`Version 4.3 checks`).
4. **Actions** tab → wait for **App checks** (5–10 minutes). Three green ✓ = all good. A red ✗ → screenshot to me.

## Part B — Publish the new security rules

1. Firebase Console → **Lecturer-System** → **Firestore** → **Rules**.
2. Paste the whole of `docs/firestore.rules` (Notepad → Ctrl+A → Ctrl+C → click in the rules box → Ctrl+A → Ctrl+V).
3. The first lines should say **v4.3 (members only…)** → **Publish**.

Nothing changes for anyone yet — the new protection waits for your switch in Part C.

## Part C — Switch on "members only" (one click)

1. Open the app → **Ctrl+F5** → sign in. The menu shows **Version 4.3**; the dashboard shows a red banner *"Security step needed"*.
2. Click **Activate now →** (or Settings → **Maintenance**).
3. Click **Activate members list**. After a few seconds: *"Done: N student logins on the list… Strangers are now blocked."* N should equal your number of students.
4. The red banner on the dashboard disappears.

## Part D — Check with one student account (2 minutes)

1. Open a **private/incognito window** → your app link → **Student** → sign in as one student.
2. Open **Dashboard**, **Course Content** (open a PDF), **Quizzes** and **Announcements**. Everything should look as before.
3. If anything says *"Could not load"*: go back to your admin window → Settings → Maintenance → **Re-check members list**, then try again. Still a problem? Click **Switch off (emergency)** and send me a screenshot.

## Part E — Try "Forgot password?" (1 minute)

1. Sign out. On the sign-in page, type **your admin email** → click **Forgot password?**
2. An email from Firebase arrives (check **Spam**). You don't have to change your password — this just confirms it works. The email link expires after a while; ignore it if you don't need it.

## Part F — Android app address bar (only if your app shows a grey bar with the web address)

1. Extract `Android-verification-site.zip`.
2. GitHub → **+** → **New repository** → name it exactly **sanaullahfin-boop.github.io** → **Public** → **Create repository**.
3. **uploading an existing file** → drag in everything from the extracted folder, including the `.well-known` folder and the `.nojekyll` file → **Commit changes**.
4. Repository **Settings → Pages** → Source **Deploy from a branch** → **main** / **(root)** → **Save**.
5. After 5 minutes, open **https://sanaullahfin-boop.github.io/.well-known/assetlinks.json** — you should see a short text with `android_app`.
6. On the phone: uninstall and reinstall the Android app (or clear its data). The address bar should be gone. (If not, the APK may have been signed with a different key — send me a screenshot.)

## Part G — Optional: Firebase App Check (skip unless needed)

App Check blocks scripts that try to use up your free daily limits. Members-only (Part C) already keeps your data private, so App Check is only extra protection. Its free allowance is **10,000 checks a month**; with the settings below that is enough for a few hundred students. **Skip it unless Firebase → Usage ever shows strange spikes.**

1. Open **google.com/recaptcha/admin/create** → Label `Classroom` → type **Score based (v3)** → Domain `sanaullahfin-boop.github.io` → Submit. Copy the **site key** and the **secret key**.
2. Firebase Console → **Build → App Check** → **Apps** → your web app → **reCAPTCHA** → paste the **secret key** → set **Token time to live** to **7 days** → **Save**.
3. GitHub → `js/firebase-keys.js` → pencil ✏️ (Edit) → put the **site key** between the quotes of `const appCheckSiteKey = "";` → **Commit changes**.
4. Firebase → App Check → **APIs** → **Cloud Firestore**: watch the *verified requests* for a week. Only if almost all are verified, click **Enforce**. (If students report problems after enforcing, click **Unenforce**.)

## If something goes wrong

- Settings → Maintenance → **Switch off (emergency)** returns access to how it was before, instantly.
- Firebase → Firestore → Rules → choose the previous version in the list → **Publish**.
- Re-upload the v4.2 files to GitHub.
