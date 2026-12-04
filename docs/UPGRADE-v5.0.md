# Upgrading to version 5.0 (Phases 3–6 — control, quality and classroom tools)

Nothing you have recorded changes: no marks, attendance, students or settings are converted or deleted. Everything new is **added** next to your data. About 20 minutes.

## Before you start

1. **Back up:** open the app → **Backup → Download Backup (.json)** → save the file to your Google Drive. Keep it private (it contains student data).
2. Unzip `Sanaullahs-Classroom-v5.0.zip` on your computer. You will see the app's files and the folders `css`, `docs`, `icons`, `js`, `tests`, `tools` and `.github`.

## Step 1 — Upload the files to GitHub (three rounds)

GitHub accepts at most 100 files per upload, and version 5.0 has more pages, so upload in **three rounds**. Each round: open your repository **lecturer-system** → **Add file → Upload files** → drag the items → at the bottom click **Commit changes**. Files with the same name are replaced; the new pages are added.

- **Round 1:** select **all the loose files** in the unzipped folder (the `.html` files, `sw.js`, `manifest.json` and the rest) **plus the folders `css` and `icons`** → drag them in → **Commit changes**.
- **Round 2:** drag the folders **`js`** and **`docs`** → **Commit changes**.
- **Round 3:** drag the folders **`tests`**, **`tools`** and **`.github`** → **Commit changes**. (On Mac, press Cmd+Shift+. to see the hidden `.github` folder; on Windows, it is visible normally.)

Do **not** upload `signing.keystore` or `signing-key-info.txt` (they are not in the zip — keep them private).

## Step 2 — Publish the new security rules

1. Open **console.firebase.google.com** → your project → **Firestore Database → Rules**.
2. Delete everything there, open `docs/firestore.rules` from the zip (Notepad is fine), copy all of it, paste → **Publish**.
3. The first lines must say **v5.0**. Wait one minute.

The new rules add: the feature switches, anonymous course feedback, and the private question bank.

## Step 3 — Open the new version

1. Open your website → press **Ctrl+F5** (phone: close the app fully and reopen it).
2. Sign in as admin. The menu should show **Version 5.0** and a short "What's new" note appears once.
3. In the menu you now see new pages: **Timetable**, **Classroom Tools** (Teaching), **Question Bank** (Assessment), **Outcomes & Attainment**, **Course File**, **Course Feedback** (Quality — OBE) and **Merit List** (Reports & System).

## Step 4 — Five minutes of setting up (optional, any time)

1. **Settings → General:** upload your **university logo**, type your **designation** and the **second signature** (e.g. *Head of Department*) → **Save Settings**. Every printout now carries them.
2. **Settings → Features & Control:** switch **off** anything you don't use this term (for example *Presentations* or *Leave requests*) → **Save Settings**. Nothing is deleted — switch it back on whenever you like.
3. **Timetable → + Add class:** add your weekly classes (tick several days at once). The dashboard then shows your next class.
4. **Outcomes & Attainment:** write the CLOs of each course and tick which assessment tests which CLO. The attainment report fills itself as you enter marks.
5. Look at the **Semester checklist** at the top of the dashboard — it shows what is still to do for this term.

## Step 5 — Check that everything works (2 minutes)

- Open **Attendance**, **Students** and **Exams & Gradebook** for one course — your data is all there.
- Open **Course Feedback → + New Survey** → choose a course → **Save Survey** (it stays a draft until you press *Open*). If you see "permission", Step 2 was not published yet.
- In GitHub, open **Actions → App checks**: after a few minutes it should show a green tick ✓. If it shows a red ✗, open it and send me a screenshot.

## Tell your students (WhatsApp, optional)

> Assalam-o-Alaikum. Our classroom app has been updated. Your dashboard now shows your next class. When I open a Course Feedback survey you will see an invitation on your dashboard — your answers are anonymous, your name is not saved with them. On phones there are now quick buttons at the bottom of the screen.

## If something goes wrong (undo)

- **The app looks old or half-updated:** press Ctrl+F5 again; on phones close and reopen. Check that all three upload rounds were committed.
- **"Missing or insufficient permissions" on a new page:** the v5.0 rules are not published yet (Step 2).
- **A page or button has disappeared:** it is switched off — Settings → Features & Control.
- **Full undo:** Firebase → Firestore → Rules → *(history)* → choose the previous version → **Publish**, and re-upload the v4.4 zip in the same way. Your data is untouched either way; anything created with the new pages (CLOs, surveys, bank questions, timetable) simply stays unused until you upgrade again.
