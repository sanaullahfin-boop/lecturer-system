# Upgrading to version 5.1 (grading in marks, your own categories)

Nothing you have recorded changes: no marks, attendance, students or settings are converted or deleted. If you upgrade from 5.0, the security rules stay the same. About 15 minutes.

**If you never installed 5.0:** that is fine, 5.1 contains everything from 5.0. Follow the 5.0 upgrade sheet instead, using this zip. It also includes publishing the security rules.

## Before you start

1. **Back up:** open the app → **Backup → Download Backup (.json)** → save it to your Google Drive. Keep it private.
2. Unzip `Sanaullahs-Classroom-v5.1.zip` on your computer.

## Step 1 — Upload the files to GitHub (three rounds)

Open your repository **lecturer-system** → **Add file → Upload files**, drag the items, then click **Commit changes** at the bottom. Do this three times:

- **Round 1:** all the loose files (the `.html` files, `sw.js`, `manifest.json`…) **plus the folders `css` and `icons`**.
- **Round 2:** the folders **`js`** and **`docs`**.
- **Round 3:** the folders **`tests`**, **`tools`** and **`.github`**.

## Step 2 — Open the new version

Open your website → press **Ctrl+F5** (phone: close the app fully and reopen it) → sign in. The bottom of the menu should say **Version 5.1**.

## Step 3 — Set up your exam pattern (5 minutes)

**Settings → Gradebook Rules:**

1. In the table, type the marks for each category:
   - Attendance **10**
   - Assignments **10**
   - Presentations **5**
   - Quizzes **0**, Tasks **0**, Internal Exams **0**
2. Click **+ Add category** → type **Mid-term** → marks **25**.
3. Click **+ Add category** → type **External exam** → marks **50** → **untick Count**. It stays listed but is not counted.
4. Check that *Course total* shows **50**.
5. *Category with nothing marked yet* → **Count as 0 marks**.
6. Optional: *A student's blank mark on an assessment* → **Always 0 marks**. Use this if a blank means the student did not submit.
7. Click **Save Settings**.

If a course used its own weightage before, open **Exams & Gradebook** → choose the course → **Use the default marks**. Or, in Settings, click **Use these marks for ALL courses**.

**Make your midterm count in "Mid-term":** go to Exams & Gradebook → **Internal Exams** tab → **Edit** your midterm → **Counts in: Mid-term** → **Save**.

## Step 4 — Check

1. Go to Exams & Gradebook → choose a course → **Run Gradebook**.
2. Each column shows marks, for example Assignments `8 / 10`. Then you see Total `37 / 50`, the % and the grade.
3. Anything not marked yet shows **0**.
4. **✎** on a student's row lets you type marks by hand for any category.
5. **Bonus** and **Neg.** are now marks.

## Undo

Re-upload the 5.0 zip in the same way. Your data is untouched. The new categories are only extra settings, and 5.0 ignores them.
