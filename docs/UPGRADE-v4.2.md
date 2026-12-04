# Upgrading to version 4.2 (Phase 0 — Safety net)

No data is changed. About 20 minutes for the upgrade, plus about 30 minutes once for the test copy (Part C).

## Part A — Upgrade your real app

1. **Back up.** App → **Backup** → **Download Backup (.json)** → save to Google Drive.
2. **Extract** `Sanaullahs-Classroom-v4.2.zip` (right-click → Extract All).
3. **Sign in to GitHub** and open **github.com/sanaullahfin-boop/lecturer-system**.
4. **Upload in two rounds** (GitHub accepts at most 100 files per upload; version 4.2 has 121):
   - **Round 1:** Add file → Upload files → in the extracted folder select everything **except** the folders `tests`, `tools` and `.github` → drag in → wait until all are listed → **Commit changes** (message: `Version 4.2`).
   - **Round 2:** Add file → Upload files → drag in the three folders `tests`, `tools` and `.github` → **Commit changes** (message: `Version 4.2 checks`).
   - The `.github` folder starts with a dot. On Windows it shows normally; drag it like any other folder.
5. **Publish the rules.** Firebase Console → project **Lecturer-System** → Firestore → **Rules** → paste `docs/firestore.rules` → **Publish**. The first line should say **v4.2**. (Needed for the new App Errors log.)
6. **Open the app** and press **Ctrl+F5**. The bottom of the left menu shows **Version 4.2**, and a short *What's new* note appears once.

## Part B — Check the automatic checks (new)

1. In GitHub, click the **Actions** tab.
2. You'll see a run called **App checks** (besides the usual *pages build and deployment*). It has three parts:
   - *Grade, attendance and plan-import calculations*
   - *Security rules (Firebase Emulator)* — your real rules tested on Google's offline copy of Firebase
   - *Every page in a real browser*
3. Wait 5–10 minutes. **Green ✓ on all three** = done. If any part shows a **red ✗**, click it and send me a screenshot. (The security-rules check runs on GitHub for the first time, so a red ✗ there means a setup detail to adjust, not a problem with your data.)
4. The check *KNOWN GAP (Phase 1)* is expected to pass: it simply records the "stranger accounts" gap that Phase 1 fixes.

## Part C — Make a free test copy (once)

From Phase 1 on, every new version goes to the test copy first, so your real app is never the first place a change is tried. Use **sample students only** in the test copy, never your real student list.

**C1. A second Firebase project**

1. console.firebase.google.com → **Add project** (or *Create a project*) → name it **lecturer-system-test** → turn **off** Google Analytics → **Create project**.
2. Left menu **Build → Authentication** → **Get started** → **Email/Password** → switch on **Enable** → **Save**.
3. **Build → Firestore Database** → **Create database** → choose the **same location** as your real project → **Start in production mode** → **Create**.
4. Firestore → **Rules** tab → paste `docs/firestore.rules` → **Publish**.
5. **Authentication → Users → Add user**: your email and a practice password → **Add user**. Copy the long **User UID** shown in the list.
6. **Firestore → Data → Start collection**: Collection ID `admins` → **Next** → Document ID: paste the UID → add a field `name` (string) = `Test Admin` → **Save**.
7. Gear icon (top left) → **Project settings** → **General** → scroll to *Your apps* → click the **</>** (Web) icon → nickname `test site` → **Register app**. Keep this page open: it shows `apiKey`, `authDomain`, `projectId`, `messagingSenderId` and `appId`.

**C2. A second copy of the files**

1. Extract the v4.2 zip again into a **new folder** called `classroom-TEST`.
2. In that folder open `js\firebase-keys.js` with **Notepad**. Replace the 5 values between the quotes with the 5 values from step C1-7 (keep the quotes and commas). **Save.**
   - Do this only in the TEST folder. Never upload this edited file to your real repository.

**C3. A second GitHub repository**

1. github.com → **+** (top right) → **New repository** → name **lecturer-system-test** → **Public** → **Create repository**.
2. Click **uploading an existing file** → upload the `classroom-TEST` folder contents in the same two rounds as Part A.
3. Repository **Settings → Pages** → *Source*: **Deploy from a branch** → Branch **main**, folder **/(root)** → **Save**.
4. After 2 minutes open **https://sanaullahfin-boop.github.io/lecturer-system-test/** — an **orange "TEST COPY" ribbon** at the top shows you're in the practice app. Sign in with the email and practice password from C1-5.
5. Add 2 courses and 3–4 made-up students (Students → Add Student) to practise with.

## Part D — Three quick checks on your real app

1. **Attendance upgrade:** Dashboard → does *Attendance Warnings* show a number (not just 0)? Does Attendance → Report & Warnings → Run Report show percentages? If not, Settings → Maintenance → **Upgrade Attendance Now**.
2. **Android app:** open it on your phone. Is there a **grey bar with the web address** at the top? Yes or no — tell me (fixed in Phase 1 if yes).
3. **Second owner:** Firebase Console → gear → **Users and permissions** → **Add member** → a trusted Google account of yours (or a colleague's) → role **Owner** → **Add member**. This keeps the project safe if your main account is ever lost.

## If something goes wrong

- Re-upload the previous version's files, or Firebase → Firestore → Rules → choose the previous version in the list on the left → **Publish**.
- Nothing in this version changes or deletes data.
