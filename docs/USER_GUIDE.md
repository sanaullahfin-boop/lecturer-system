# Sanaullah's Classroom — Complete User Guide

Version 5.0 · November 2026. This guide covers installing, updating, daily use, every setting, and fixing problems. The same guide is inside the app under **Help & Guide**.

## 1. What the app is and where it lives

Sanaullah's Classroom is a free web app for one lecturer and their students. It runs entirely on free services: no server, no monthly fee, no credit card.

There are two portals behind one sign-in page:

- **Admin console** (the lecturer). Plan courses, take attendance, run quizzes, enter marks, run the gradebook, print reports, change every rule.
- **Student portal.** Each student signs in with roll number + password and sees only their own attendance, marks, quizzes, deadlines, course progress, files and announcements.

The app is made of six separate pieces. Knowing where each one is lets you fix almost any problem.

| Piece | What it is | Where it is | Who controls it |
| --- | --- | --- | --- |
| Code | The app's files (pages, styles, scripts) | A GitHub repository under the account `sanaullahfin-boop` | You, by uploading files on github.com |
| Website | The live app people open | GitHub Pages: `https://sanaullahfin-boop.github.io/<your-repo-name>/` | Built automatically from the repository |
| Data | Students, courses, attendance, marks, plans, quizzes, settings | Firebase project `lecturer-system-2d6d9` → Firestore Database | You, at console.firebase.google.com |
| Logins | Your admin login and every student's login | Same Firebase project → Authentication | You, in the Firebase Console |
| Files and ebooks | Lecture notes, slides, PDFs, student submissions | Uploaded PDFs are stored inside the Firestore database (free, up to 10 MB each); others are Google Drive links | You and your students |
| Phone app | The Android app icon (APK) | Installed on phones; it opens the live website | You hold `signing.keystore` and its password, which must stay private |

The file `js/firebase-keys.js` connects the code to the Firebase project. It is the only file you ever edit by hand.

The Firebase web keys in that file are not secret. They only identify the project; the security rules (`docs/firestore.rules`) decide who can read or change data.

## 2. First-time installation (from scratch)

Follow this only for a brand-new copy, for example when handing the app to another lecturer. It takes about 30 minutes and needs a free Google account and a free GitHub account. Your existing app is already installed; to update it, go to section 3.

### A. Create the Firebase project (database and logins)

1. Open [console.firebase.google.com](https://console.firebase.google.com) and sign in with a Google account. Google now requires **2-Step Verification** for Firebase: if you see *"Enable Multi-factor Authentication (MFA)"*, click **Turn on 2SV**, add your mobile number (+92…), type the SMS code and click **Turn on**. It is free and does not affect the app or your students.
2. Click **Add project** and give it a name (e.g. `lecturer-system`). Turn Google Analytics off and click **Create project**. No card is asked for; stay on the free **Spark** plan.
3. Click the gear icon → **Project settings** → **General**. Scroll to **Your apps** and click the **Web** icon `</>`. Type any nickname, leave Hosting unticked, and click **Register app**.
4. Firebase shows a block called `firebaseConfig`. Keep this page open; you need five of its values in step C.
5. Open **Build → Authentication** → **Get started** → **Sign-in method** → **Email/Password** → **Enable** → **Save**.
6. Open **Build → Firestore Database** → **Create database**. Choose a location close to you (e.g. `asia-south1`, Mumbai), then **Start in production mode** → **Create**. The location cannot be changed later.
7. In Firestore open the **Rules** tab. Delete everything there, paste the whole of `docs/firestore.rules` from the app folder, and click **Publish**.

### B. Create your admin login

1. In **Authentication → Users** click **Add user**. Enter your real email and a strong password.
2. Copy the long **User UID** shown in the new row.
3. In **Firestore Database → Data** click **Start collection**. Collection ID: `admins`. Document ID: paste the UID.
4. Add two fields, both of type *string*: `name` = your display name (e.g. `Dr. Sanaullah`) and `email` = the same email. Click **Save**.

### C. Put your keys into the app

1. Unzip the app folder on your computer.
2. Open `js/firebase-keys.js` in Notepad.
3. Replace each value inside the quotes with the matching value from step A4: `apiKey`, `authDomain`, `projectId`, `messagingSenderId`, `appId`. Keep the quotes and commas, then save.

### D. Put the app online with GitHub Pages

1. Sign in at [github.com](https://github.com) → **New repository**. Name it (e.g. `classroom`) and choose **Public**; GitHub Pages is free only for public repositories. Click **Create repository**.
2. Click **uploading an existing file**. Drag in **everything inside** the app folder: all `.html` files, `manifest.json`, `sw.js`, and the `css`, `js`, `icons`, `docs` folders. Click **Commit changes**. Upload the folder contents, not a zip file.
3. Open **Settings → Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After one to two minutes the page shows your address, e.g. `https://yourname.github.io/classroom/`. Open it; you should see the sign-in page.
5. Sign in on the **Administrator** tab with the email and password from step B.

### E. First things to do inside the app

1. **Settings.** Enter your name, department, institution and the active term (e.g. `Fall 2026`). Review the attendance options and grading rules, then click **Save Settings**.
2. **Courses → + Add Course**, or **Import Excel** using `docs/sample-courses.xlsx` as the layout. Fill in the Term for every course.
3. **Students → + Add Student**, or **Import Excel** using `docs/sample-students.xlsx`. Put each student's course codes in *Enrolled Courses*. The app creates their login automatically and shows the password.
4. **Course Plans:** create a plan for each course.
5. Give each student the website address, their roll number and their password.

## 3. Updating to a new version without losing data

Updating replaces only the code on GitHub. Your data lives in Firebase and is never touched by uploading files, so students, attendance and marks stay exactly as they are. Use a computer (Chrome or Edge), at a time when students are not using the app. It takes about 30 minutes.

**Step 1 — Back up.** In the app open **Backup**, click **Download Backup (.json)** and **Download Backup (Excel)**, and save both to a Google Drive folder such as "Classroom backups". This is your safety net.

**Step 2 — Prepare the new files.** Download the new zip, right-click it → **Extract All** → **Extract**. Inside you should see `index.html`, the other `.html` files and the folders `css`, `docs`, `icons`, `js`. New versions already contain your `js/firebase-keys.js`; if a zip ever has an empty key file, copy your old one over it.

**Step 3 — Sign in to GitHub.** Open [github.com](https://github.com). If the top right shows **Sign in / Sign up**, you are *not* signed in and GitHub will not accept uploads: click **Sign in** (account `sanaullahfin-boop`; use *Forgot password?* if needed). When signed in, your round profile picture appears at the top right.

**Step 4 — Upload.**

1. Go to **github.com/sanaullahfin-boop/lecturer-system** (the repository's main page — not an address ending in `/tree/…`, which is an old snapshot).
2. Click **Add file** (beside the green **Code** button) → **Upload files**.
3. In File Explorer open the extracted folder, click inside it, press **Ctrl+A** and drag everything into the grey box. Wait until all files are listed (version 4 has **88 files** in 5 folders).
4. Type a message such as `Update to version 4` and click **Commit changes**. Files with the same name are replaced; old extra files can stay. Don't delete anything.
5. If dragging doesn't work, upload one folder at a time: open that folder on GitHub (e.g. `js`), then **Add file → Upload files → choose your files**, select everything inside the matching folder on your computer, and commit. Repeat for each folder; drag the new `js/vendor` folder in whole.

**Step 5 — Wait for the green tick.** Open the repository's **Actions** tab. When the newest *pages build and deployment* run shows a green ✓ (1–3 minutes), the website is updated.

**Step 6 — Publish the security rules.** Do this at every update, even if you think the rules didn't change — skipping it is the most common cause of *"Missing or insufficient permissions"*.

1. Open [console.firebase.google.com](https://console.firebase.google.com). If it shows "Get started by setting up a Firebase project" and no projects, you are in the wrong Google account — **don't create a project**; click your profile picture (top right) and switch to the account that owns `lecturer-system-2d6d9`. If it asks for 2-Step Verification, turn it on (section 2, step A1).
2. Open the project **Lecturer-System** → left menu **Firestore** → **Rules** tab.
3. On your computer open `docs/firestore.rules` with **Notepad** → **Ctrl+A** → **Ctrl+C**.
4. In Firebase click inside the rules box → **Ctrl+A** → **Ctrl+V**. The first lines should name the new version.
5. Click **Publish**. The list on the left shows the new rules at the top with a ★; older versions stay in the list, so you can re-publish an old one if ever needed.

**Step 7 — Open the new version.** Open the website and press **Ctrl+F5**; on phones, close and reopen the app (the APK needs no rebuilding). Sign in as admin.

**Step 8 — Follow any banner.** If the dashboard shows **"One-time upgrade needed"** (when coming from version 1), click **Upgrade now → Upgrade Attendance Now** and wait for the "converted" message. This adds a new copy of attendance; the old records stay. Check *Attendance → Report & Warnings → Run Report*, then take a new backup. Only weeks later, once you're sure, use **Delete Old-Format Records**.

### Version history

| Version | Date | Main changes | One-time step |
| --- | --- | --- | --- |
| 5.1 | Dec 2026 | Grading categories with marks (any total, e.g. 50 internal); your own categories (Mid-term, Sessional…); "Counts in" on every assessment; "not marked yet = 0"; marks set by hand; bonus/negative in marks; gradebook, result sheet and student view in marks; fixes ("Active" status, strong temporary passwords, roll numbers, small-letter sign-in) | No rules change; check Settings → Gradebook Rules |
| 5.0 | Nov 2026 | Features & Control switches; OBE (CLOs, attainment, Course File); anonymous Course Feedback; Question Bank; rubrics; Timetable + next class; Classroom Tools; Merit List + certificates; logo on printouts; grouped menu + quick find; semester checklist; weekly automatic backup | Publish new rules (no data changes) |
| 4.4 | Nov 2026 | Private student passwords, temporary passwords + login slips, recovery email | Publish new rules, then Settings → Maintenance → Remove stored passwords |
| 4.3 | Nov 2026 | Members only (strangers blocked), Forgot password for admin, password-free student export, newer Excel library, optional App Check | Publish new rules, then Settings → Maintenance → Activate members list |
| 4.2 | Nov 2026 | Version number in the menu, What's new note, App Errors log, automatic checks on GitHub | Publish new rules (no data changes) |
| 4.1 | Nov 2026 | New app icon and logo | Upload files only |
| 4 | Nov 2026 | PDF upload + in-app reader, course plan from Excel/PDF/Word, QR check-in, leave requests, calendar export, Change History | Publish new rules (no data changes) |
| 3 | Oct 2026 | Online quizzes, live check-in, online assignment submission, your own attendance options, editable lists, in-app Help | Publish new rules (no data changes) |
| 2 | Oct 2026 | Course plans, Settings rules, report builder, offline mode, WhatsApp, dark mode | Upgrade attendance (Settings → Maintenance) |
| 1 | 2026 | Students, courses, attendance, gradebook, reports, backup | First setup |

### Handing the app to someone else

- **Same data, new person running it** (e.g. a colleague takes over):
    1. Firebase Console → **Project settings → Users and permissions** → **Add member**, with their Google email as *Owner*.
    2. GitHub → repository **Settings → Collaborators** → add them.
    3. Create their admin login (section 2, step B).
- **A fresh copy for another lecturer with their own students:** give them the app zip and this guide. They follow section 2 with their own Firebase and GitHub accounts. Remove `signing.keystore` and your key values from the copy you hand over; they create their own.

## 4. Installing on phones

The app works in any phone browser, but an icon on the home screen is quicker. There are two free ways.

**Option 1: Add to Home Screen (anyone, 30 seconds).** Best for students.

1. Open the website address in **Chrome** on Android, or **Safari** on iPhone.
2. Android: tap **⋮ → Add to Home screen → Install**. iPhone: tap **Share → Add to Home Screen**.
3. The app now opens full-screen from its icon. Pages you have already opened also work offline.

**Option 2: Your Android APK (already built).** Your file `Sanaullah_s_Classroom.apk` was made with PWABuilder.

1. Send the APK to the phone (WhatsApp to yourself, Google Drive, or USB).
2. Tap it. The first time, Android asks to allow installs from this source; allow it.
3. The APK simply opens your live website, so every update you upload appears in it automatically. You only rebuild an APK to change its name or icon.
4. To rebuild, open [pwabuilder.com](https://www.pwabuilder.com), paste your website address, then **Package for stores → Android**. Under signing choose **Use mine** and upload your existing `signing.keystore` with the alias and passwords from `signing-key-info.txt`. Using the same key lets the new APK install over the old one.

Keep `signing.keystore` and `signing-key-info.txt` somewhere private, such as your own Google Drive. Never upload them to the public GitHub repository.

## 5. Daily use: every admin page

The left menu groups pages by job (Overview, Teaching, People, Assessment, Quality (OBE), Communication, Reports & System). Click a group's name to fold it away; the app remembers. Every page shows today's date, and the bottom of the menu shows **Online/Offline** and the light/dark switch.

**Quick find:** press **/** (or Ctrl+K) anywhere, or click *Find anything…* at the top of the menu. Type part of a page name, a student's name or roll number, or a course code, then press Enter. **Esc** closes any pop-up window.

Parts you don't use can be switched off in **Settings → Features & Control** (see section 6) — they then disappear from the menu and pages.

### Dashboard

Your one-screen summary for the active term.

- **Banners** at the top tell you what needs attention: attendance not yet marked today, backup older than 14 days, the active term, pending leave requests, members-only security not yet switched on.
- **Semester checklist:** the setup steps for the term (details, courses, students, plans, logo, members-only, private passwords, backup…) with a tick for each one done. Click a step to go there; **Hide for this term** folds it away until you change the active term.
- **Next class / Class now** (from your Timetable) with a button to open attendance for it.
- **Free Plan & Safety:** how close you are to the free limits, and when the last backup was made.
- **Stat cards:** active students, courses this term, present/absent today, attendance warnings, average course covered.
- **Course Progress:** a ring per course showing how much of the course plan is taught. The thin line on the bar shows where the plan expects you to be today. Click a card to open that plan.
- **Today:** classes planned for today, with a **Mark attendance** button for each.
- **Attendance Trend:** the class attendance % for the last 30 class days, with your warning line.
- **Upcoming Deadlines, students below the threshold** (with WhatsApp buttons), and **Recent Announcements**.

### Course Plans

Plan every lecture of the semester, then tick topics as you teach them.

1. Choose a course. If it has no plan, enter the **semester start date**, **total weeks** (16), **mid-term week** (8), **final week** (16) and your **class days** (e.g. Mon, Wed, Fri).
2. Then do one of these:
    - **Upload my plan (Excel / PDF / Word)** — use the file you already have, in any layout (see *Making a checklist from your own file* below);
    - **Paste a list** — copy topics from anywhere, one per line, with "Week 1", "Week 2" lines between weeks if you like;
    - **Create empty plan** and type topics in the app (click **Edit** on a session), or
    - **Download Excel Template**, fill the **Topic** column, and upload it.
3. After each lecture, click the **✓ box** beside the topic. You can also tick it on the Attendance page while marking.

**Making a checklist from your own file**

The app reads these layouts (and mixtures of them):

| Your file looks like | Example |
| --- | --- |
| One row per lecture | Week · Date · Topic · Reading |
| One row per week, a column per lecture | Week · Lecture 1 · Lecture 2 · Lecture 3 (or Monday · Wednesday) |
| One row per week, several topics in one cell | Each topic on its own line, or separated by ; |
| Plain text / PDF with headings | "Week 1" then the topics under it |
| Just a list of topics | The app spreads them over your class days, skipping exam weeks |

1. Click **Upload My Plan** (or **Paste a List**) and choose the file: .xlsx, .xls, .csv, .pdf, .docx or .txt.
2. A preview opens with every row it found: week, date, type (lecture, revision, mid-term…), topic and details. Title rows, headings and page numbers are skipped.
3. Check it. You can change any cell, delete a row (✕), or **+ Add a row**. If dates were not in your file, they are filled from the start date and class days; change those and click **Re-arrange dates**. Tick *Put each line of a cell as its own item* if a cell holds several topics. Mid-term/Final rows are added if your file has none.
4. Choose **Replace the current plan** (ticks on topics with the same name are kept) or **Add to the end**, then click **Create checklist**.

Scanned PDFs (photos of paper) have no text to read: use Word/Excel, or type the topics with **Paste a List**. Old .doc files: open in Word and *Save As* .docx first.

**Add to Calendar** downloads every class date, exam and deadline as a `.ics` file. On a phone, open it to add the dates to your calendar; on a computer, Google Calendar → ⚙ Settings → **Import & export** → Import.

The page shows a coverage ring, a "planned vs covered" graph, and a pace badge (*On track*, *2 behind*, *1 ahead*). Filters show *Not yet covered*, *Covered* or *This week*. **Plan Settings** changes dates and class days; tick *Re-calculate dates* to move every session (topics and ticks are kept). **Print** gives a clean printout of the plan.

### Attendance

**Mark Attendance tab**

1. Pick the course and date. Everyone starts on your default option (usually Present).
2. Click a student's option to change it, or use **All Present** / **All Absent**.
3. Tick the topics taught in this lecture (top panel); this updates the course coverage.
4. Click **Save Attendance**. A second Save button is at the bottom for long classes on phones.

**Clear This Day** removes that date's attendance, for a cancelled class or a wrong date. Without internet, saving still works and syncs later.

**Live Check-in** lets students mark themselves present:

1. Open the class for **today** and click **Live Check-in**.
2. Choose how long the code lasts (2–10 minutes) and click **Show Code**. A **QR code** and a 6-digit code appear; show them on the projector.
3. Students **scan the QR code with their phone camera** (it opens the app and checks them in — after signing in if needed), or open their dashboard → **Class Check-in**, pick the course, and type the code. The counter rises as they check in.
4. Click **Apply to Attendance**. Checked-in students get your default option and everyone else is marked absent. Adjust anyone (e.g. Late or Leave), then click **Save Attendance**.

The code expires quickly, so only students in the room can use it. **New Code** makes a fresh one, and **Stop** ends it early. Reopening Live Check-in during the same class continues where you left off.

**Report & Warnings tab:** choose a course (or all) and a date range, then **Run Report**. Students below your threshold are flagged and get a WhatsApp button. **Export Excel** downloads the table.

**Leave Requests tab:** students ask for leave from *My Attendance* (dates, course or all courses, reason). The tab shows a count of requests waiting. Type an optional note to the student, then **Approve** or **Reject**. Approving changes any *Absent* marks already saved in those dates to *Leave*, and when you later mark attendance on those dates the student is already set to Leave (shown with an "Approved leave" tag). **Undo** moves a request back to waiting; marks already changed stay as they are. The dashboard shows a banner when requests are waiting.

**Monthly Excel Upload tab:** pick a course and month, then **Download Template**. It has one column per class day, taken from your course plan, with existing marks filled in. Type your codes (P, A, L…), save, and **Upload Filled Template**. Blank cells are ignored.

### Students

- **+ Add Student** creates the student and their login together. Click **Generate** for a password and note it down; you can always see it later with **Show**.
- **Edit** changes details or the password. **Profile** shows everything about one student, including a result card link.
- **Enrolled Courses:** click course chips or type codes separated by commas. A student appears on a course's roster only when its code is here.
- **Status:** *Inactive* or *Graduated* students disappear from new rosters but keep their history.
- **Import / Export Excel:** use `docs/sample-students.xlsx` as the layout. Existing roll numbers are skipped, never overwritten.
- **Filters:** search box, course, and status.

### Courses

- **+ Add Course:** code (cannot be changed later), term, subject, class, credit hours, semester, section, teacher, reference books.
- The list shows how many students are enrolled and how much of the plan is covered.
- **Delete** offers to clean up the course's attendance, marks, quizzes, plan and files. Back up first if you might need them.

### Assignments, Quizzes & Tasks, Presentations, Internal Exams

All four work the same way:

1. **+ New…** → title, course, date, total marks, assign to the whole class or selected students. Untick **Count this in the gradebook** for practice work.
2. Click **Marks** to enter marks and remarks. You can also **Download Template** → fill in Excel → **Upload Filled Marks**. Live average/highest/lowest are shown; marks above the total are blocked.

Extra options:

- **Assignments:** description, instructions, an attachment link, and **Students submit their work online**. With that ticked, students paste a Google Drive link before the due date. The Marks grid shows each submission with an **On time** or **Late** label.
- **Presentations:** each student gets a topic and a status (from your list in Settings).
- **Tasks:** marks are optional.
- **Rubric (any of the four):** in the item's form, type one criterion per line, e.g. `Content | 10`, `Presentation | 5`, `References | 5`. The criteria must add up to the total marks. The Marks window then shows a box per criterion and adds up the total for you; a criterion above its maximum is shown in red and is not saved. Students see the breakdown (e.g. *Content 8/10 · Presentation 4/5*) on their Marks page.
- **Internal Exams** (on the Exams & Gradebook page): the exam name comes from your list in Settings.

### Online Quizzes

See section 7.

### Exams & Gradebook

1. Choose a course and click **Run Gradebook**. Optionally limit it to a date range, e.g. only up to the midterm.
2. Check the **marks for this course** (one box per counted category, e.g. Attendance 10, Assignments 10, Presentations 5, Mid-term 25 = **50**). They do not have to add up to 100; 0 means not charged. **Save for this Course** keeps different marks for this course only; **Use the default marks** goes back to Settings.
3. The table shows each category's **marks** (e.g. Assignments 7.5 / 10), the **Total** (e.g. 38.5 / 50), the **%** of that total, and the grade. Tick *Show categories as %* to see percentages instead.
4. **Bonus** and **Neg.** are marks on the course total — type them in the table.
5. **✎ Set marks by hand:** click ✎ on a student's row to type their marks for any category yourself (for example attendance marks decided by the department). Your marks replace the calculation for that student and are shown with ✎. Leave a box empty, or press **Clear all**, to go back to the calculated marks.
6. A summary card shows class average, highest, lowest and passing count in marks, which categories make up the total, and what is *not counted* (e.g. External exam 50), plus a grade distribution chart.
7. Use **Export Excel**, **Print**, or the green **Send** button to WhatsApp a student their result.

### Announcements

Post a title and message to everyone or to one course. Students see it on their dashboard. Tick *Also open WhatsApp* to forward it to your class group in one tap.

### Course Content

Add lecture notes, slides, past papers or videos in one of two ways (switch with **Upload a file / Add a link**):

**Upload a file (PDF, Word, PowerPoint, images — up to 10 MB each)**

1. Choose the course and category.
2. Click the box (or drag the file onto it) and pick the file. The name students see is filled in; change it if you like.
3. Click **Upload**. A bar shows progress.

Students open PDFs inside the app in a reader with zoom (+/−) and **Download**; it works on phones and in the Android app. Other file types download to open in their own app. The line under the box shows how much free file space is used (about 900 MB in total). If a PDF is bigger than 10 MB, compress it for free (ilovepdf.com → Compress PDF) or use a link.

**Add a link** (Google Drive, YouTube or any https link)

1. Upload the file to Google Drive → **Share → Anyone with the link → Copy link**.
2. Paste it with a name and category, and click **Add Link**.

Google Drive files open inside the app too. Students see only files for their courses. The **Ebook Library** tab is shared with all students and also accepts a PDF file or a link. **Remove** deletes an uploaded file from the app (keep your own copy); for a link, the file in your Drive stays safe.

### Timetable

Add each weekly class once: **+ Add class** → course, tick the day(s) (e.g. Mon, Wed, Fri), start and end time, room. If two classes overlap, the app warns you. Click a class to change or remove it, and **Print** for a one-page weekly timetable. Your dashboard and your students' dashboards then show the **next class** (or *Class now*) automatically.

### Classroom Tools

Nothing here changes your records.

- **Random picker:** choose the course → **Pick a student**. With *Everyone gets a turn* ticked, nobody is picked twice until the whole class has had a turn. Students marked absent today are left out (untick to include them).
- **Group maker:** *Groups of…* (e.g. 4) or *This many groups…* (e.g. 6). **Random**, or **Mixed ability**, which spreads the strongest students across groups using their current gradebook totals. Group sizes never differ by more than one. Copy, WhatsApp, Excel or Print the groups.
- **Timer:** pick 1–20 minutes or type any time, **Start / Pause / Reset**, **Full screen** for the projector. It turns orange near the end and beeps at 00:00.

### Question Bank

Save questions once and reuse them.

- **+ New question:** course, topic, difficulty (easy / medium / hard), optional CLO, type (MCQ, multiple answers, true/false, short answer, or long/essay for printed papers), the question, options and the correct answer, marks. After saving, the form stays open for the next question.
- **Import Excel:** choose the course in the filter first, then import. **Excel template** shows the columns (Type, Question, Option A–F, Correct, Marks, Topic, Difficulty). Nothing is imported if any row has a problem; the message lists the rows to fix.
- Filter by course, topic, difficulty, type or words. Tick questions (or **Pick at random…**: e.g. 5 easy, 3 medium, 2 hard).
- **Make online quiz** creates a draft online quiz with those questions and opens it in Online Quizzes — check it and press *Open*. Long/essay questions are left out because they cannot be marked automatically.
- **Printable paper** makes a branded paper with Name / Roll No. / Date lines, marks against each question, answer lines, and (optionally) an answer key on a separate last page. **Print / Save PDF**.
- Students can never see the question bank (the security rules block it), because it contains the answers.

### Outcomes & Attainment (OBE)

1. **CLOs tab:** for each course, write its Course Learning Outcomes (CLO1, CLO2…), with an optional Bloom's level (C1–C6, P1–P7, A1–A5) and the PLO each supports. Set when a student *attains* a CLO (default 50%) and when the class *achieves* it (default 60% of students). **Save CLOs.**
2. **Map assessments tab:** tick which CLO(s) each quiz, assignment, presentation or exam tests. **Save mapping.**
3. **Attainment report tab:** per CLO — number of assessments, students assessed, class average, how many students attained it, and *Achieved / Not achieved*; a chart against your target; a PLO table; and a student-by-CLO table (green = attained, red = not yet). **Download Excel** or **Print / Save PDF** (with your logo).

### Course File

Choose the course, tick what to include (cover page and contents, course information and outline, CLOs, plan and coverage, assessment record with average/highest/lowest, attendance summary, result sheet with grade distribution, CLO attainment, course feedback summary, and optionally the full award list), then **Build course file** → **Print / Save PDF**. Each part starts on a new page and the last page has the signature lines. Nothing is changed by building it.

### Course Feedback

1. **+ New Survey:** choose the course and a title. The 12 standard questions are filled in (10 ratings from *Strongly disagree* to *Strongly agree*, and 2 written questions); add, remove or change them as you like. It is saved as a *Draft*.
2. **Open** it: students see an invitation on their dashboard and answer on **Course Feedback**. Each student can answer once. **Close** it when done.
3. **Results** appear once at least 3 students have answered: response rate, the average of each question (out of 5) with a coloured bar, the overall average, and written comments in random order. **Download Excel** or **Print**.

Answers are saved **without** any name, roll number or login — the app only records separately *that* a student has answered, so it can stop a second answer and show you the response rate. Questions cannot be changed once answers have arrived (so results stay comparable). **Delete** removes the survey and its answers.

### Merit List & Certificates

- **Rank by one course** (weighted total %) or **by the whole term** (GPA, weighted by credit hours). Show the top 3, 5, 10 or everyone, and optionally leave out students below the attendance requirement. Equal scores share a position (1st, 1st, 3rd).
- **Download Excel** or **Print list**.
- **Certificates:** tick students (the top 3 are ticked for you), choose *Merit* (shows the position), *Distinction*, *Achievement* or *Excellent Attendance*, add an optional line and the date, then **Print certificates** — one landscape A4 page each, with your logo, institution and signature lines.

### Reports

1. Pick a report card.
2. Set the filters: term, course, student, assessment type, dates.
3. Click **Generate Report**.
4. Download **Excel** or **CSV**, or **Print / Save PDF**.

| Report | Use it for |
| --- | --- |
| Attendance Summary | Counts per option and % per student per course |
| Daily Attendance Log | A students × dates grid with codes, colour-coded |
| Result Sheet | Final weighted result, grades, GP, pass/fail for one course |
| Marks Detail | Every assessment mark, one column per item |
| Course Coverage | Plan progress for every course, or session-by-session for one |
| At-Risk Students | Low attendance or below the pass mark, with WhatsApp buttons |
| Student Result Card | A printable card for one student with all courses and GPA |
| Presentations | Topic, status, marks per round |
| Student List / Course List | Rosters and course details |

### Backup

- **Download Backup (.json)** is the exact copy, best for restoring. Tick **Include uploaded PDFs/files** to put your uploaded files inside it too (the backup becomes bigger, about 1.4× the size of the files). Without the tick, the backup has the file list but not the files. **(Excel)** opens in Excel, with one tab per collection.
- **Restore** merges a backup back in: matching records are overwritten and nothing else is deleted.
- **Reset All Data** deletes everything except your settings and admin login. You must type `DELETE ALL DATA`.

Backups contain student passwords; keep them private.

### Change History

Every change you make is recorded: attendance marked or changed (with each student's *before → after*), marks and bonus changes, settings saved, students added or deleted, course plans imported, files added or removed, leave decisions, quiz results published, restores and resets. Search by roll number or course, filter by type, and **Export Excel**. Entries cannot be edited. Use **Delete entries older than 1 year** to save space; each entry is tiny.

**App Errors tab.** When something goes wrong in the app on any computer or phone — yours or a student's — a short note is saved automatically: when, which page, the error message, the app version and the type of device (for example *Student · Android · Chrome*). No names, roll numbers or marks are recorded, and at most 5 notes are saved per page visit. The dashboard shows a banner when errors were recorded in the last 7 days. If the same error keeps appearing, send a screenshot of it so it can be fixed; **Clear all error notes** empties the list.

**Student passwords in Excel.** **Export Excel** on the Students page asks whether to include passwords. Choose *Cancel* (no passwords) unless you need to hand them out; an export with passwords is recorded in Change History.

**Which version am I using?** The version number is shown at the bottom of the left menu (e.g. *Version 4.2*). After each update, a short *What's new* note appears once on each device.

**Automatic checks.** The app package includes automatic checks (`tests` folder) that GitHub runs every time you upload files: open your repository → **Actions** → **App checks**. A green ✓ means all calculations, security rules and pages passed; a red ✗ means something needs fixing — open it and send a screenshot.

## 6. Settings, option by option

Every rule the app uses lives here. Click **Save Settings** at the bottom after changing anything. Changes apply everywhere immediately: attendance %, gradebook, reports, warnings and student pages.

### General

| Setting | What it does |
| --- | --- |
| Your name, Department, Institution | Printed on reports, result cards, plans and WhatsApp messages |
| Active term | Dashboards and course pickers show only that term's courses (courses with no term always show). Leave blank to show everything. |
| Your designation, second signature | Printed under the signature lines (e.g. *Assistant Professor* and *Head of Department*) |
| University logo | Upload a PNG or JPG; it is shrunk automatically (to under 250 KB) and printed at the top of reports, result cards, plans, the gradebook, course files, papers and certificates |

### Features & Control

One switch per part of the app. Switching a part **off** hides its menu entries, buttons and panels for you and your students, the page says *switched off* with a link back here, and — for check-in, leave requests, assignment submission, online quizzes and course feedback — the security rules also refuse students' attempts, so a switch really is a switch. **Student portal** off closes the whole student side (e.g. while you prepare results); you still have full access. Nothing is deleted when you switch something off: switch it on again and everything is back. **Switch everything on** turns all parts back on. Every change is recorded in Change History. Click **Save Settings** after changing switches.

### Attendance Options (your own buttons)

Each row is one button on the Attendance page.

| Column | Meaning |
| --- | --- |
| On | Unticked = hidden when marking. Records already marked with it are kept and still counted. |
| Name | What the button says (e.g. *Medical*) |
| Code | What you type in the monthly Excel sheet (e.g. *M*). Codes must all be different. |
| Counts as | *Counts as present*, *Counts as half*, *Counts as absent*, or *Not counted* (removes that class from the total, so it neither helps nor hurts) |
| Colour | Button and report colour |
| Default | Pre-selected for every student when you open a class |
| Order ↑ ↓ | Button order |

- **Add an attendance option** creates your own, e.g. *Medical — M — Not counted* or *Official duty — OD — Counts as present*.
- Built-in options (Present, Absent, Leave, Late, Excused) can be renamed or switched off but not deleted.
- Your own options can be deleted. Switching off is safer, because records already marked with a deleted option show its raw name and stop counting.

Other attendance settings:

- **Warning below (%):** the threshold for warnings, the dashboard and the At-Risk report.
- **Attendance marks in gradebook:**
    - *Proportional:* 80% attendance earns 80% of the attendance weight.
    - *Bands:* fixed scores per range, e.g. ≥90% → 100, ≥80% → 80. Highest matching band wins.

### Gradebook Rules

| Setting | Choices |
| --- | --- |
| Categories and marks | One row per category: **Count** (in the total or not), name, **marks**, and *drop lowest*. Marks are not percentages and do not need to add up to 100 — e.g. 10 + 10 + 5 + 25 = a total out of 50. **+ Add category** for Mid-term, Sessional, Class participation, Lab, Project… Untick **Count** to keep a category listed but out of the total (e.g. *External exam — 50*). Built-in categories can be switched off or set to 0; your own can be deleted. *Use these marks for ALL courses* removes course-specific marks. |
| Category with nothing marked yet | *Count as 0 marks* (total = marks so far out of the full total, e.g. 18 / 50) or *Leave it out until something is marked* (total = % of what is marked so far) |
| A student's blank mark on an assessment | *Leave out* (not graded yet), *0 marks once the due date has passed*, or *Always 0 marks* |
| Gradebook shows | *Marks* (Assignments 7.5 / 10 · Total 38 / 50) or *Percentages* |
| Combine several items by | *Average of percentages* (each quiz equal) or *Total marks* (bigger items count more) |
| Pass mark, Decimal places | As named |
| Students can see their running total | Shows a live total and grade on the student's Marks page |
| Grading Scale | Minimum % for each letter grade and its grade points (used for GPA). Must include a row starting at 0. |

### WhatsApp Messages

Set the country code (92 for Pakistan) and the text of the warning and result messages. You can use these placeholders: `{name}` `{roll}` `{course}` `{pct}` `{threshold}` `{total}` `{grade}` `{teacher}`. Nothing is sent automatically; the button opens WhatsApp with the message ready.

### Your Lists

Type one item per line:

- internal exam names;
- course file categories;
- presentation statuses.

Changing a list never changes records already saved.

### Online Quiz Defaults

These are the starting values for each new quiz, and each quiz can still be changed on its own:

- time limit;
- negative marking;
- shuffle questions and options;
- whether students see the correct answers.

### Course Plan Defaults

Usual weeks, mid-term week, final week and class days, pre-filled when you create a plan.

### Maintenance

**Members only (security).** Anyone on the internet can create a login in a Firebase project, because the web key inside every Firebase website is public (that is normal and not a mistake). The **members list** makes sure only you and your students can see courses, plans, files, announcements and settings:

1. Click **Activate members list** once (after publishing the v4.3 rules). Every student login is added automatically and the switch turns on.
2. From then on, students you add are added to the list automatically; students you delete are removed, so their old login can no longer see anything.
3. Once a day, the dashboard quietly re-checks the list and repairs anything missing. **Re-check members list** does the same at once.
4. **Switch off (emergency)** turns the protection off again. Use it only if students suddenly cannot see their courses, then re-check the list and switch it back on.

Before activation, the app behaves exactly as before, so the upgrade has no downtime.

**Stored passwords (v4.4).** Older versions kept a readable copy of each student's password. **Download a private copy** first if you want one, then **Remove stored passwords** so they are no longer in the database or backups. Students keep signing in with the same passwords.

**Other one-time upgrades** appear here too (e.g. the version 2 attendance upgrade). They never delete anything except through a separate, clearly-labelled button.

**Optional: Firebase App Check.** It proves that requests come from your own website or Android app, so nobody can use up your free daily limits with scripts. It needs a free reCAPTCHA key and has a free allowance of 10,000 checks a month, so it is **off by default** — switch it on only if Firebase's *Usage* page ever shows strange spikes. The steps are in the v4.3 upgrade sheet.

## 7. Online quizzes

Students take a timed quiz on their phones. The app marks it, puts the marks in the gradebook, and can show each student their answers.

### Build a quiz

1. **Online Quizzes → + New Online Quiz** (title, course, date). Or click **Make online** next to any quiz on the Quizzes & Tasks page.
2. Add questions in either of two ways:
    - **One by one:** pick a type → **+ Add Question**, type the question, fill the options, tick the correct one(s), and set marks.
    - **From Excel (fastest):** click **Excel Template**, fill one row per question, then **Import from Excel**. Choose OK to replace or Cancel to add.
3. Click **Save Questions**. The total marks update automatically.
4. Click **Preview as Student** to check it.

| Type | Excel "Correct" column | Marked as |
| --- | --- | --- |
| MCQ (one correct) | One letter, e.g. `B` | Right or wrong |
| Multiple correct | Letters with commas, e.g. `A,C` | Right only if exactly those are chosen |
| True / False | `True` or `False` | Right or wrong |
| Short answer | Accepted answers separated by `|`, e.g. `Net Present Value|NPV` | Right if it matches any (capitals and extra spaces ignored) |

### Quiz Settings tab

- **Time limit (minutes).** Each student's clock starts when they press Start.
- **Opens at / Closes at** (optional). Students can only start inside this window.
- **Negative marking:** none, ¼, ⅓, ½ or full marks lost per wrong answer. Unanswered questions lose nothing, and a total never goes below 0.
- **Shuffle questions / options.** Each student gets a different but fixed order, so neighbours see different screens.
- **Show correct answers** when results are published, or the score only.

### Run it

1. Click **Open Quiz Now**. Students see it under **Online Quizzes** and as a green banner on their dashboard.
2. Students get one attempt. Answers save automatically every few seconds, so a dropped connection is fine: they reopen and continue. When time runs out, the saved answers are submitted.
3. Watch **Results & Marking**: who has started or submitted, time taken, how often they left the quiz screen, and the score.
4. Click **Close Quiz** when done. Students who are already inside can finish their own time.

### Mark and publish

1. On **Results & Marking**, optionally tick **Give 0 to students who did not attempt**.
2. **Save Marks to Gradebook** writes every score as that quiz's marks. They appear in the gradebook and reports.
3. **Publish Results to Students** saves marks, closes the quiz, and lets students see their score and (if allowed) the correct answers. **Hide Results** undoes this.
4. **Question Analysis** shows the % who got each question right. Red questions (under 40%) are worth re-teaching, or checking the answer key.
5. **Answers** shows one student's paper; **Reset** deletes an attempt so the student can retake it (e.g. after a phone problem).

### How answers stay safe

- The answer key is stored where only you can read it.
- Questions are hidden from students until you open the quiz.
- Start and submit times come from Google's server clock, so a student cannot change their phone's time to get more minutes.

## 8. Student portal guide (share this with students)

1. **Sign in.** Open the class website or app → **Student** tab → your roll number (e.g. `BSF-23-014`) and the temporary password your lecturer gave you. The first time, the app asks you to choose your own password — only you know it.
2. **My Account:** change your password (you need the current one), and add a **Recovery email**: confirm it from the email you receive, and from then on you can reset a forgotten password yourself (sign-in page → type your email → *Forgot password?*). After linking you can also sign in with that email instead of your roll number.
3. **Dashboard:**
    - green banners for quizzes open now;
    - **Class Check-in** (type the code shown in class);
    - your overall attendance;
    - each course's progress ring and attendance bar;
    - deadlines and announcements.
4. **Class Check-in:** **scan the QR code** on the board with your phone camera and open the link — you are checked in (sign in first if asked; it finishes by itself). Or choose the course, type the 6-digit code, and tap **Check in** during the time your lecturer allows. "Wrong or expired" means the code is mistyped, expired, or you already checked in.
5. **Course Progress:** what has been taught each week, what's next, and when exams are. **Add classes & deadlines to my calendar** saves a calendar file — open it on your phone to add every class, exam and deadline.
6. **Attendance:** your % per course, counts per option, and every day's record. If you are below the required %, it tells you how many classes in a row you need to recover. **Request Leave:** pick the course (or all), the dates and the reason, then **Send Request**. *My Leave Requests* shows Waiting / Approved / Not approved and your lecturer's note; you can **Withdraw** a request while it is waiting.
7. **Online Quizzes:**
    - Tap **Start quiz** only when ready; the timer does not stop.
    - Answers save automatically. If your internet drops, reopen the quiz and tap **Continue**.
    - Tap **Submit quiz** when done; you cannot change answers afterwards.
    - Leaving the quiz screen is recorded.
    - After your lecturer publishes results, tap **View result** to see your score and the correct answers.
8. **Assignments:** read the instructions. If online submission is on:
    1. Upload your file to Google Drive → **Share → Anyone with the link → Copy link**.
    2. Paste the link → **Submit**.
    3. You can update it later; the latest time is what your lecturer sees, and after the due date it shows as **Late**.
9. **Marks & Result:** every mark with remarks. Your running total appears too if your lecturer has turned it on.
10. **Course Content / Announcements:** files for your courses, the ebook library, and messages from your lecturer. PDFs open inside the app — use **+ / −** to zoom and **Download** to keep a copy. Once opened, a PDF opens again without using more internet.
11. **Course Feedback:** when your lecturer opens a survey, an invitation appears on your dashboard. Answer each question and press **Submit** (once only). Your answers are anonymous — your name and roll number are not saved with them.
12. **Next class:** your dashboard shows your next class (time and room) from your lecturer's timetable.
13. **On a phone:** five buttons at the bottom of the screen (Home, Attendance, Marks, Quizzes, Content); the ☰ menu has everything else.
14. **Install on your phone:** open the website in Chrome → **⋮ → Add to Home screen**.

## 9. How marks, attendance and coverage are calculated

**Attendance %.** Classes counted are those whose option is not "Not counted":

```latex
\text{Attendance \%} = \frac{\text{present} + 0.5 \times \text{half}}{\text{classes counted}} \times 100
```

**Each assessment type** (quizzes, assignments, presentations, tasks, internal exams) works like this:

- Only items with "Count in gradebook" ticked and a total above 0 are used, inside the chosen date range. Each item adds to the category chosen in its **Counts in** box (by default its own type: a quiz to Quizzes, an exam to Internal Exams…).
- Each student's lowest N are dropped if set.
- The rest are combined by average of percentages, or total marks, as chosen in Settings.

**Category marks** = the category's marks × its % (e.g. Assignments 80% of 10 = 8). Marks you set by hand (✎) replace this.

**Total.** With *Count as 0 marks*, the total is simply the sum of the category marks plus bonus minus negative, out of the course total (e.g. 9 + 8 + 0 + 20 = 37 / 50 = 74% → B). With *Leave it out until something is marked*, only categories that already have marks are used, and the % of those is shown on the full total:

```latex
\text{Total \%} = \frac{\sum \text{category marks}}{\sum \text{marks of categories with marks}} \times 100 + \frac{\text{bonus} - \text{negative}}{\text{course total}} \times 100
```

The total is kept between 0 and the course total; the % then gives the letter grade and grade points. Categories that are not counted (e.g. the external exam) are never part of it.

**GPA** on the result card is the credit-hour weighted average of grade points.

**Course coverage** = lectures and revisions ticked ÷ all lectures and revisions in the plan. Exams and holidays are left out. *Pace* compares ticks with the number of lectures planned up to today.

**Online quiz score** = sum of marks for right answers − (negative fraction × marks) for wrong answers, never below 0.

**CLO score (per student)** — over every assessment ticked for that CLO (an assessment ticked for two CLOs counts fully for both; a mark above the total is capped at the total):

```latex
\text{CLO \%} = \frac{\text{marks obtained on mapped assessments}}{\text{total marks of those assessments}} \times 100
```

A student **attains** the CLO when the CLO % is at least the attainment level (default 50%). Unmarked assessments are left out — unless Settings → Gradebook says blank marks after the due date count as zero, then they count as 0. The class **achieves** the CLO when at least the target share of assessed students attain it (default 60%). **PLO attainment** = average of its CLOs' attainment %.

**Course feedback:** each rating is 1 (Strongly disagree) to 5 (Strongly agree). Question average = sum of ratings ÷ number of answers to that question; overall average = average of the question averages. Results are shown only from 3 answers upwards.

**Merit list:** course = weighted total %; term = credit-hour weighted GPA of the courses that have a result. Equal scores share a position, and the next position is skipped (1st, 1st, 3rd).

**Group maker:** group sizes differ by at most one. *Mixed ability* sorts students by current total and deals them out in a snake order (1-2-3-3-2-1…), so each group gets a fair share of strong students.

## 10. Backup and safety routine

| When | Do this |
| --- | --- |
| Every 2 weeks (the dashboard reminds you) | Backup → Download Backup (.json) → save to Google Drive |
| Before every update or big import | Same, plus the Excel backup |
| End of each semester | Excel backup + export each course's Result Sheet and Daily Attendance Log; keep them with your records |
| Always | Keep backups, `signing.keystore` and `signing-key-info.txt` private |

**Weekly automatic backup (optional, free):** GitHub can save a backup every week into a private repository by itself. The steps are in `docs/AUTO-BACKUP.md` (about 10 minutes, once). The dashboard's *Free Plan & Safety* panel shows the date of the last backup.

To recover from a mistake, go to **Backup → Restore from File** and choose the latest .json file. This puts back the records in the file and leaves everything else as it is.

## 11. Troubleshooting: errors and fixes

| What you see | Why | Fix |
| --- | --- | --- |
| "Missing or insufficient permissions" | The security rules on Firebase are older than the app | Firebase Console → Firestore → Rules → paste `docs/firestore.rules` → Publish. Wait 1 minute, reload. |
| "Incorrect credentials" at sign-in | Wrong password, or the admin/student tab is wrong | Check the tab. Admin: reset the password in Firebase → Authentication → Users → ⋮ → Reset password. Student: Students → Edit → Change Password. |
| "This account is not registered as an administrator" | The `admins` document is missing or has the wrong UID | Firestore → `admins` → the document ID must be exactly the User UID from Authentication |
| "This account is not linked to a student record" | The student record was deleted or re-created | Delete and re-add the student, or check their `authUid` matches the login's UID |
| Re-adding a deleted roll number fails | The old login still exists in Authentication | Usually handled automatically. If not: Firebase → Authentication → find the old login → Delete, then re-add. |
| Page stuck on "Loading…" or blank | Old cached version, or no internet on first visit | Press Ctrl+F5 (phone: close and reopen). Check the address and your internet. |
| New version not showing after upload | GitHub Pages still publishing, or browser cache | Wait 2 minutes; check the repository's **Actions** tab shows a green tick; then Ctrl+F5 |
| Sidebar says "Offline — changes will sync" | No internet | Keep working; saves upload when you reconnect. Don't clear browser data while offline. |
| "Quota exceeded" / "resource-exhausted" | The free daily limit was reached (50,000 reads or 20,000 writes per day) | Wait until the next day (resets at about 12:00–13:00 Pakistan time). Avoid repeatedly re-running big reports. |
| Excel import says rows failed | Missing required columns, or wrong codes | Use the templates from the app; check the message, which lists each failed row |
| Attendance % looks different from before | Your Settings decide what counts (e.g. Leave = Not counted) | Settings → Attendance Options → Counts as |
| A student can't see a course's files or quizzes | The course code is missing from their Enrolled Courses | Students → Edit → add the course code |
| WhatsApp button is grey | No phone number on file | Students → Edit → Phone |
| A Drive link won't open for students | The file isn't shared publicly | In Drive: Share → General access → Anyone with the link |
| Student: "That code is wrong, has expired…" (check-in) | Typo, expired code, wrong course selected, or already checked in | Check the course and code. The lecturer can press New Code. |
| Student can't start a quiz | The quiz isn't open, is outside its window, or the student already submitted | Online Quizzes → open the quiz → check status and times; **Reset** the attempt if a retake is fair |
| A student's quiz shows "Time over" | Time ran out before they pressed Submit | Their saved answers are marked normally — nothing to do |
| Phone app shows a URL bar at the top | The Digital Asset Links file isn't published at the site root | Optional; the app still works. The PWABuilder docs explain `assetlinks.json`. |
| "The limit is 10 MB" when uploading | The file is too big for one upload | Compress it free at ilovepdf.com → Compress PDF, split it into parts, or add it as a Google Drive link |
| "The free storage space is full" | Uploaded files reached about 900 MB | Remove old files (Course Content → Remove), or use Drive links for big files |
| Plan import: "no text could be read" / few topics found | Scanned PDF (a photo), or an unusual layout | Use the Word/Excel version, or **Paste a List**; fix rows in the preview before saving |
| Plan import put topics in the wrong weeks | The file had no week numbers or dates | In the preview, type the weeks, or set the start date and class days and press **Re-arrange dates** |
| ".doc files can't be read" | Old Word format | Open it in Word → Save As → .docx |
| QR scan opens the website but asks to sign in | The phone's browser isn't signed in | Sign in once; the check-in then finishes by itself (within 15 minutes of scanning) |
| Leave requests / Change History say "permission" | v4 security rules not published | Publish `docs/firestore.rules` (section 3, step 4) |
| PDF says "could not be shown here" | The file is damaged or protected | Use **Download** to open it on the device, or upload a fresh copy |
| Students suddenly see "Could not load" or empty courses after an update | The members list is on but their login is missing from it | Settings → Maintenance → **Re-check members list**. If it still fails: **Switch off (emergency)** and send a screenshot |
| Forgot your admin password | — | Sign-in page → type your email → **Forgot password?** → open the email from Firebase (check Spam) → choose a new password |
| Student forgot their password | — | If they linked a recovery email: they use *Forgot password?* on the sign-in page with that email. Otherwise: Students → Edit → **Give a new temporary password** (send it with Copy or WhatsApp) |
| A page, button or menu entry has disappeared | That part is switched off | Settings → Features & Control → switch it on → Save Settings |
| Students see "closed by your lecturer" | The Student portal switch is off | Settings → Features & Control → Student portal on |
| Feedback results say "at least 3 students" | Fewer than 3 answers (to keep answers anonymous) | Wait for more answers; the list shows how many have answered |
| Attainment report shows "No assessment mapped" | No assessment is ticked for that CLO | Outcomes & Attainment → Map assessments → tick it → Save mapping |
| Rubric: "marks add up to…" | The criteria marks don't add up to the total | Change the criteria or the total marks so they match |
| Question bank import: "Nothing imported" | A row has a wrong answer letter or missing options | Fix the rows named in the message, then import again |
| Something else | — | Note the exact message, the page, and the time. Export a backup before trying fixes. |

## 12. Free-plan limits, glossary and quick reference

### Everything is free

| Service | What it's used for | Free limit | Cost |
| --- | --- | --- | --- |
| Firebase Firestore (Spark) | All data, uploaded PDFs, change history | 1 GB storage, 50,000 reads + 20,000 writes per day | Free, no card |
| Firebase Authentication | Logins | Email/password sign-in for normal class sizes | Free |
| GitHub Pages | The website | 1 GB site, 100 GB traffic per month | Free |
| Google Drive | Files, ebooks, submissions | 15 GB per Google account | Free |
| WhatsApp links, PWABuilder, SheetJS, pdf.js, JSZip, Google Fonts | Messages, APK, Excel, PDF reader, Word reader, fonts | — | Free (open source, bundled in the app) |

A class of 300 students using the app every day stays well inside these limits.

**Uploaded files and the free limits.** Each PDF is stored in pieces of 900 KB, so a 3 MB PDF is 4 pieces: uploading it costs 4 writes and each student's first opening costs 4 reads (re-opening on the same phone is free — it is kept on the device). 150 students opening one 3 MB PDF = 600 reads, about 1% of the daily 50,000. Files share the 1 GB with your data; the app stops uploads at 900 MB so your records always have room. Big videos or many large books → use Google Drive links instead.

### Glossary

| Word | Meaning |
| --- | --- |
| Active term | The term whose courses are shown by default |
| Roster | The active students enrolled in a course |
| Weightage | How many marks each category carries (e.g. Mid-term 25 of an internal total of 50) |
| Rescale | Ignore components with no marks yet, so early totals are fair |
| Course plan / session | The week-by-week list of lectures; one row = one session |
| Coverage / pace | How much of the plan is taught / ahead or behind the plan |
| Check-in code | A 6-digit code shown in class that students type to mark themselves present |
| Publish (quiz) | Let students see their quiz score and answers |
| Firestore rules | The security file that decides who can read or change what |
| Service worker | The part that makes the app open offline (`sw.js`) |

### Quick reference

| I want to… | Go to |
| --- | --- |
| Take attendance | Attendance → course + date → mark → Save (or Live Check-in) |
| Tick today's topic | Attendance (topics panel) or Course Plans → ✓ |
| Run a quiz | Online Quizzes → New → questions → Open → later Close → Publish |
| Collect assignments online | Assignments → Edit → tick "Students submit online" |
| Enter marks | Assignments / Quizzes / Presentations / Exams → Marks |
| See final results | Exams & Gradebook → Run Gradebook |
| Print a result card | Reports → Student Result Card, or a student's Profile |
| Warn a student | Dashboard / Attendance report / At-Risk report → WhatsApp |
| Add or hide an attendance option | Settings → Attendance Options |
| Back up | Backup → Download Backup (.json) |
| Switch a part of the app on/off | Settings → Features & Control |
| CLO attainment | Outcomes & Attainment → CLOs → Map assessments → Attainment report |
| Department course file | Course File → Build course file → Print / Save PDF |
| Student feedback | Course Feedback → New Survey → Open → Results |
| Make a paper or quiz from saved questions | Question Bank → tick → Printable paper / Make online quiz |
| Pick a student / make groups / timer | Classroom Tools |
| Top students and certificates | Merit List |
| Update the app | Section 3 of this guide |

## 13. Getting the best from the app — a semester routine

**Before the semester (about 1 hour)**

1. **Settings → General:** set the active term (e.g. `Spring 2027`). **Courses:** add or edit this term's courses and set their Term, credit hours and weightage.
2. **Students:** import the class list from Excel, with each student's course codes. Share roll numbers and passwords (the WhatsApp button helps).
3. **Course Plans → Upload My Plan:** upload the course outline you already have (Excel, PDF or Word), check the preview, **Create checklist**. Then **Add to Calendar** so every class is on your phone.
4. **Course Content:** upload the course outline PDF and week-1 notes. Post a welcome **Announcement**.
5. **Timetable:** add your weekly classes. **Outcomes & Attainment:** write each course's CLOs. **Settings → Features & Control:** switch off anything you won't use this term.
6. Ask students to install the app (Add to Home Screen) and to save their calendar from **Course Progress**.

**Every class (2 minutes)**

1. Open **Attendance** → course → today. Use **Live Check-in** (QR on the projector) or tap the grid; approved leaves are already filled in.
2. Tick the topic(s) you taught in the panel at the top → **Save Attendance**.
3. Upload that lecture's slides or notes as a PDF in **Course Content**.

**Every week (10 minutes)**

1. **Attendance → Leave Requests:** approve or reject.
2. Enter marks for quizzes and assignments (or run an **Online Quiz**, which marks itself).
3. **Dashboard:** check the pace badge (behind/ahead of plan) and attendance warnings; send WhatsApp warnings from **Report & Warnings**.
4. **Backup → Download Backup (.json)** and save it to Google Drive.

**Before the mid-term and final**

1. **Reports → At-Risk Students** to see who is short of attendance or below the pass mark.
2. **Exams & Gradebook:** add the exam, enter marks, check the gradebook, then **Reports → Result Sheet / Student Result Card** → Print / Save PDF.
3. **Reports → Course Coverage** shows what was taught against the plan — useful for your department file.

**End of the semester**

Two weeks before the end, open a **Course Feedback** survey. Map assessments to CLOs, then build each course's **Course File** and print the **Merit List** and certificates.

1. Take a full backup with **Include uploaded PDFs/files** ticked, plus the Excel backup.
2. Export the reports you need to keep (result sheets, attendance summary, coverage).
3. Set students who have finished to *Graduated/Inactive* (their history stays), and change the active term in **Settings** for the next semester.
4. To free space, remove old large PDFs you no longer need (keep your own copies), and clear Change History older than one year.

**Tips**

- One plan file per course, kept up to date in Excel, can be re-uploaded at any time — ticks on topics with the same name are kept.
- Re-opening a PDF on the same phone costs no internet or free-plan reads, so students can revise offline.
- Everything you change is in **Change History**, so a wrong mark or attendance can always be traced and corrected.
