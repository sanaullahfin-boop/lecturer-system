# Automatic checks

These checks make sure an update doesn't break anything before students see it.
**You don't need to run them yourself:** GitHub runs all of them automatically every
time you upload files (repository → **Actions** tab → **App checks**). A green ✓ means
everything passed; a red ✗ means open it and send a screenshot of the failed step.

| Folder | What it checks | How many |
| --- | --- | --- |
| `unit/` | Grade maths, attendance rules, drop-lowest, coverage and plan-import reading | 31 |
| `rules/` | Your real security rules (`docs/firestore.rules`) on Google's free Firebase Emulator: who can read and change what | 67 |
| `browser/` | Every page opened in a real browser with sample data (a simulated Firebase): buttons, forms, reports, quizzes, uploads, phone layout | 349 |
| `fixtures/` | Sample Excel, PDF and Word files used by the checks (no real student data) | — |

Nothing here touches your real database: the browser checks use a fake, in-browser
database, and the rules checks use the offline Firebase Emulator.

## Running them on your own computer (optional)

Needs: [Node.js](https://nodejs.org) 20+, [Python](https://python.org) 3.10+, and for the rules
checks [Java](https://adoptium.net) 21+.

```
node tests/unit/engine.test.js
node tests/unit/import.test.js

pip install playwright opencv-python-headless
python -m playwright install chromium
cd tests/browser
python run.py
python test_v4.py
python test_v42.py
python test_v43.py

npm install -g firebase-tools
cd tests/rules
npm install
npm test
```

## Page-building tools (`/tools`)

The HTML pages are produced from `tools/gen.py` (+ `gen_v3.py`, `gen_v4.py`), and the
in-app Help pages from `docs/USER_GUIDE.md` by `tools/build-help.js`. After changing the
guide or a page layout: `python tools/gen.py` then `node tools/build-help.js`.
