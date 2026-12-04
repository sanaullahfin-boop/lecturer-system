# Sanaullah's Classroom — notes for Claude Code

A free classroom-management web app (PWA) for one lecturer (Dr. Sanaullah) and his students.
Live site: https://sanaullahfin-boop.github.io/lecturer-system/ · Firebase project `lecturer-system-2d6d9`.
An Android app (PWABuilder/TWA) wraps the live site.

## Non-negotiable rules
1. **Free only.** GitHub Pages + Firebase Spark (Auth + Firestore). No Cloud Functions, no Firebase Storage, no paid APIs.
2. **Never lose data.** Changes are add-only; migrations are opt-in buttons; deletions only behind clearly labelled buttons.
3. **Never commit secrets**: `signing.keystore`, `signing-key-info.txt`, service-account keys, backups (they contain student data).
   `js/firebase-keys.js` holds the public web config (that is normal) — keep the user's values.
4. The owner is not a programmer: every change ships with plain-language, click-by-click upgrade steps.
5. Pushing to `main` deploys to the live site immediately. Work on a branch (or the test-copy repo) and merge when tests pass.

## Architecture
- Plain HTML + vanilla JS, no build step. One `js/<page>.js` per page; shared code in `js/core.js`
  (helpers, settings, menu, branding, members, error log, quick find), `js/grading.js` (attendance + grade maths),
  `js/auth.js` (sign-in/guards), `js/files.js` (PDF upload in Firestore chunks + pdf.js viewer), `js/plan-import.js`.
- Firebase compat SDK 9.23.0 from gstatic (deliberately not upgraded: cannot be verified against real Firebase in tests).
- Excel (SheetJS 0.20.3) is loaded on demand with `loadXlsx()`; use `downloadWorkbook()` / `readSheet()`.
- Always escape user text with `h()`; record admin changes with `logChange(action, detail, changes)`;
  bulk writes with `writeInBatches(ops)`.
- Security rules: `docs/firestore.rules` (members-only switch `settings/membersActive`, private passwords).

## Generated files — edit the generator, not the output
- HTML pages: `python tools/gen.py` (page markup lives in `tools/gen.py`, `gen_v3.py`, `gen_v4.py`).
  `index.html` is hand-written.
- Help pages from `docs/USER_GUIDE.md`: `node tools/build-help.js`.
- Offline file list + cache version: `python tools/build-sw.py` (version comes from `APP_VERSION` in `js/core.js`).
Run all three after changing pages/guide/version.

## Tests (must all pass before any release) — see tests/README.md
```
node tests/unit/engine.test.js && node tests/unit/import.test.js && node tests/unit/backup-format.test.mjs && node tests/unit/obe.test.js && node tests/unit/grading51.test.js
cd tests/browser && python run.py && python test_v4.py && python test_v42.py && python test_v43.py && python test_v44.py && python test_v45.py && python test_v50.py && python test_v51.py && python test_v52.py && python test_v511.py
cd tests/rules && npm install && npm test        # needs Java 21 + firebase-tools
```
- Browser tests use `tests/browser/fake-firebase.js` (in-browser fake Firestore/Auth). **When you change
  `docs/firestore.rules`, mirror the change in the fake's `ruleCheck` and add cases to `tests/rules/rules.test.mjs`.**
- New test files: use `tests/browser/harness.py` (see `test_v44.py`); add them to `.github/workflows/tests.yml`.
- Note: field labels and stat labels are uppercased by CSS — compare `inner_text` case-insensitively.
- GitHub Actions runs everything on each push ("App checks"). The rules job has not yet been confirmed green on GitHub.

## Release process
1. Bump `APP_VERSION` and `WHATS_NEW` (admin + student lists) in `js/core.js`.
2. Run the three generators, then all tests.
3. Update `docs/USER_GUIDE.md` (version table + sections), write `docs/UPGRADE-vX.Y.md` (backup → upload → rules → one-off steps → undo).
4. GitHub web upload accepts max 100 files at a time (the user uploads `tests`, `tools`, `.github` in a second round).

## Status (roadmap: "Development Roadmap" in the claude.ai project)
- Released: v4.2 (Phase 0 safety net), v4.3 (Phase 1 members-only), v4.4 (Phase 2 private passwords).
- **v5.0 (this code) = Phases 3–6**, all tested:
  - Phase 3: Excel on demand, lighter first load, Free Plan & Safety panel, weekly automatic backup (`docs/AUTO-BACKUP.md`).
  - Phase 4: grouped menu, quick find, accessibility, phone bar, branding (logo/designation/signature2), semester checklist,
    **Features & Control** switches (`FEATURES` in core.js; rules `featureOn()` gate check-in, leave, submissions, quizzes, feedback).
  - Phase 5: `outcomes.html` (CLOs in `courses.clos`, mapping in `gradeItems.clos`, `computeAttainment()` in grading.js),
    `course-file.html`, anonymous feedback (`feedbackSurveys`, `feedbackMarkers/{surveyId}__{uid}`, `feedbackResponses` with no identity;
    the response rule needs `existsAfter(marker) && !exists(marker)`, so the student page writes both in one batch).
  - Phase 6: `timetable.html` (`settings/app.timetable`, `nextClasses()` in core.js), `classroom-tools.html` (`makeGroups()`),
    `question-bank.html` (`questionBank`, admin-only; makes online quizzes in the quiz-builder format), rubrics (`gradeItems.rubric`,
    `gradeMarks.rubricScores`, `parseRubric()`/`rubricTotal()`), `merit.html` (`rankRows()`, `termGPA()`, certificates).
  - Tests: `tests/unit/obe.test.js`, `test_v50.py` (every page, both widths, a11y), `test_v51.py` (Phase 5), `test_v52.py` (Phase 6),
    rules cases for switches, feedback and the bank. The rules job has still not been confirmed green on GitHub.
- **v5.1**: grading categories (`settings.grading.categories` [{key,label,counted}], weights in `defaultWeights`/`course.gradeWeights` are
  MARKS with any total; `gradeCategories()`, `countedCategories()`, `courseFullTotal()`, `itemCategory()` in grading.js; `gradeItems.category`;
  `gradebookAdjustments.overrides` {key: marks}; bonus/negative are marks on the full total; rows have `compMarks`, `totalMarks`, `fullTotal`).
  `blankMarks: 'zeroAlways'`, `gradebookView`. Settings refuse to save if settings failed to load (`_loadFailed`). Tests: `grading51.test.js`, `test_v511.py`.
- Not built (Phase 7, optional): AI quiz-question helper (Gemini free tier; can't be verified offline), co-teacher role,
  Urdu student portal, phone notifications.
- Deferred on purpose: per-course privacy in the rules (needs the real emulator run first); Firebase SDK upgrade.
