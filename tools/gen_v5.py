# v5.0 pages (exec'd at the end of gen.py): OBE outcomes, course file, course feedback,
# timetable, classroom tools, question bank, merit list.

COURSE_PICK = '''
    <div class="filter-row no-print">
      <div class="field grow"><label for="{id}">Course</label><select id="{id}"></select></div>
      <div class="field"><label class="check-row"><input type="checkbox" id="{id}-all"> Show all terms</label></div>
    </div>'''

# ---------------------------------------------------------------- Outcomes (OBE)
page('outcomes.html', 'Outcomes & Attainment', 'admin', 'obe', 'Outcomes &amp; Attainment', 'Course Learning Outcomes (CLOs), which assessment tests which CLO, and how well the class achieved each one', COURSE_PICK.format(id='ob-course') + '''
    <div class="tabs no-print">
      <button class="tab-btn active" data-tab="clos">1. CLOs</button>
      <button class="tab-btn" data-tab="map">2. Map assessments</button>
      <button class="tab-btn" data-tab="report">3. Attainment report</button>
    </div>

    <div id="tab-clos">
      <div class="panel">
        <p class="help">Write each Course Learning Outcome once per course. <b>Level</b> is the Bloom's level (C = cognitive, P = psychomotor, A = affective) and <b>PLO</b> is the programme outcome it supports (e.g. PLO2) — both are optional.</p>
        <div class="table-scroll"><table class="data-table compact">
          <thead><tr><th style="width:90px">CLO</th><th>Statement</th><th style="width:90px">Level</th><th style="width:100px">PLO</th><th style="width:44px"></th></tr></thead>
          <tbody id="clo-body"></tbody>
        </table></div>
        <div class="gap-row" style="margin-top:12px;"><button class="btn btn-outline" id="clo-add">+ Add CLO</button></div>
        <div class="form-grid" style="margin-top:18px;max-width:560px;">
          <div class="field"><label for="ob-threshold">A student attains a CLO at (%)</label><input type="number" id="ob-threshold" min="0" max="100" step="1"></div>
          <div class="field"><label for="ob-target">The class achieves a CLO when (% of students)</label><input type="number" id="ob-target" min="0" max="100" step="1"></div>
        </div>
        <div class="gap-row" style="margin-top:14px;"><button class="btn btn-primary-sm" id="clo-save">Save CLOs</button></div>
        <div class="form-msg" id="clo-msg"></div>
      </div>
    </div>

    <div id="tab-map" class="hidden">
      <div class="panel">
        <p class="help">Tick the CLO(s) each assessment tests. An assessment ticked for two CLOs counts fully for both. Tip: if a big exam covers different CLOs in different questions, you can enter its parts as separate items (e.g. "Mid — Part A") for more precise results.</p>
        <div class="table-scroll" id="map-wrap"></div>
        <div class="gap-row" style="margin-top:14px;"><button class="btn btn-primary-sm" id="map-save">Save mapping</button></div>
        <div class="form-msg" id="map-msg"></div>
      </div>
    </div>

    <div id="tab-report" class="hidden">
      <div class="gap-row no-print" style="justify-content:flex-end;margin-bottom:12px;">
        <button class="btn btn-outline" id="ob-excel">Download Excel</button>
        <button class="btn btn-primary-sm" id="ob-print">Print / Save PDF</button>
      </div>
      <div class="print-only" id="ob-print-head"></div>
      <div id="ob-report"><div class="empty-state">Choose a course.</div></div>
      <div class="brand-print" id="ob-print-sign"></div>
    </div>
''', ['outcomes.js'])

# ---------------------------------------------------------------- Course file
page('course-file.html', 'Course File', 'admin', 'coursefile', 'Course File', 'One click: a complete, printable course file for your department or QEC', COURSE_PICK.format(id='cf-course') + '''
    <div class="panel no-print">
      <h3>Include</h3>
      <div class="cf-parts" id="cf-parts"></div>
      <div class="gap-row" style="margin-top:14px;">
        <button class="btn btn-primary-sm" id="cf-build">Build course file</button>
        <button class="btn btn-outline hidden" id="cf-print">Print / Save PDF</button>
        <span class="muted small" id="cf-hint">Tip: in the print window choose "Save as PDF" to keep a copy.</span>
      </div>
      <div class="form-msg" id="cf-msg"></div>
    </div>
    <div id="cf-output" class="course-file"></div>
''', ['course-file.js'], style='''
.cf-parts { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap: 6px 18px; }
.course-file section { background: var(--paper); border: 1px solid var(--hairline); border-radius: 12px; padding: 20px 22px; margin-top: 16px; }
.course-file h2 { font-family: var(--font-display); font-size: 19px; margin-bottom: 10px; }
.course-file .cf-cover { text-align: center; padding: 36px 22px; }
.course-file .cf-cover .cf-big { font-family: var(--font-display); font-size: 26px; font-weight: 700; margin: 18px 0 6px; }
.course-file .cf-kv { display: grid; grid-template-columns: max-content 1fr; gap: 6px 18px; text-align: left; max-width: 520px; margin: 18px auto 0; font-size: 14px; }
.course-file .cf-kv b { color: var(--slate); font-weight: 600; }
.course-file .cf-toc li { margin: 4px 0; }
@media print {
  .course-file section { border: none; padding: 0; margin: 0; break-before: page; }
  .course-file section:first-child { break-before: auto; }
}
''')

# ---------------------------------------------------------------- Feedback (admin)
page('feedback.html', 'Course Feedback', 'admin', 'feedback', 'Course Feedback', 'Anonymous feedback from students — names are never stored with answers', '''
    <div id="fb-list-view">
      <div class="toolbar">
        <div class="gap-row"><select id="fb-course" aria-label="Filter by course"><option value="">All courses</option></select></div>
        <div class="toolbar-actions"><button class="btn btn-primary-sm" id="fb-new">+ New Survey</button></div>
      </div>
      <p class="help">Create a survey, press <b>Open</b>, and students see it on their dashboard. Each student can answer once. Answers are saved <b>without</b> any name or roll number; you see only totals, and results appear once at least 3 students have answered.</p>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>Survey</th><th>Course</th><th>Status</th><th class="c">Answered</th><th class="c">Average</th><th></th></tr></thead>
          <tbody id="fb-body"><tr><td colspan="6"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
        </table>
      </div>
    </div>

    <div id="fb-result-view" class="hidden">
      <div class="gap-row no-print" style="justify-content:space-between;margin-bottom:12px;">
        <a class="link-btn small" href="feedback.html">&larr; All surveys</a>
        <div class="gap-row"><button class="btn btn-outline" id="fb-excel">Download Excel</button><button class="btn btn-primary-sm" id="fb-print">Print / Save PDF</button></div>
      </div>
      <div class="print-only" id="fb-print-head"></div>
      <div id="fb-result"></div>
    </div>
''', ['feedback.js'], modals='''
<div class="modal-backdrop" id="fb-modal">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="fb-modal-title" style="max-width:760px;">
    <h2 id="fb-modal-title">New Survey</h2>
    <form id="fb-form">
      <input type="hidden" id="fb-id">
      <div class="form-grid">
        <div class="field"><label for="fb-f-course">Course</label><select id="fb-f-course" required></select></div>
        <div class="field"><label for="fb-f-title">Title</label><input type="text" id="fb-f-title" required maxlength="120" placeholder="e.g. Mid-semester feedback"></div>
      </div>
      <div class="field" style="margin-top:10px;"><label>Questions <span class="muted small">(rating = 5-point scale from Strongly disagree to Strongly agree)</span></label></div>
      <div id="fb-questions"></div>
      <div class="gap-row" style="margin-top:8px;">
        <button type="button" class="btn btn-outline" id="fb-add-rating">+ Rating question</button>
        <button type="button" class="btn btn-outline" id="fb-add-text">+ Written question</button>
        <button type="button" class="link-btn small" id="fb-reset-q">Use the standard questions</button>
      </div>
      <div class="form-msg" id="fb-form-msg"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" id="fb-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary-sm" id="fb-save">Save Survey</button>
      </div>
    </form>
  </div>
</div>
''', style='''
.fb-q { display: grid; grid-template-columns: 34px 1fr 120px 36px; gap: 8px; align-items: center; margin-bottom: 6px; }
.fb-q .num { color: var(--slate); font-size: 13px; text-align: right; }
.fb-dist { display: flex; height: 12px; border-radius: 6px; overflow: hidden; background: var(--parchment-2); min-width: 120px; }
.fb-dist span { display: block; height: 100%; }
.fb-legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: var(--slate); margin: 6px 0 12px; }
.fb-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
.fb-comments li { padding: 8px 0; border-bottom: 1px solid var(--hairline); list-style: none; }
@media (max-width: 600px) { .fb-q { grid-template-columns: 24px 1fr 36px; } .fb-q select { grid-column: 2; } }
''')

# ---------------------------------------------------------------- Feedback (student)
page('student-feedback.html', 'Course Feedback', 'student', 'feedback', 'Course Feedback', 'Your honest answers help improve the course', '''
    <div class="panel">
      <p class="help"><b>Your answers are anonymous.</b> Your name and roll number are not saved with your answers, and your lecturer sees only class totals. You can answer each survey once.</p>
    </div>
    <div id="sf-list"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></div>
''', ['student-feedback.js'], style='''
.sf-q { padding: 14px 0; border-bottom: 1px solid var(--hairline); }
.sf-q:last-of-type { border-bottom: none; }
.sf-q p { margin-bottom: 8px; font-weight: 500; }
.sf-scale { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
.sf-scale label { display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; font-size: 11.5px; color: var(--slate); padding: 8px 2px; border: 1px solid var(--hairline); border-radius: 10px; cursor: pointer; min-height: 44px; }
.sf-scale input { accent-color: var(--brass); width: 18px; height: 18px; }
.sf-scale label:has(input:checked) { border-color: var(--brass); background: var(--parchment-2); color: var(--ink); font-weight: 600; }
.sf-q textarea { width: 100%; min-height: 80px; }
''')

# ---------------------------------------------------------------- Timetable
page('timetable.html', 'Timetable', 'admin', 'timetable', 'Timetable', 'Your weekly classes — the dashboards show the next class automatically', '''
    <div class="toolbar no-print">
      <div class="gap-row"><span class="muted small" id="tt-count"></span></div>
      <div class="toolbar-actions"><button class="btn btn-outline" id="tt-print">Print</button><button class="btn btn-primary-sm" id="tt-add">+ Add class</button></div>
    </div>
    <div class="print-only" id="tt-print-head"></div>
    <div class="tt-grid" id="tt-grid"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></div>
''', ['timetable.js'], modals='''
<div class="modal-backdrop" id="tt-modal">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="tt-modal-title" style="max-width:560px;">
    <h2 id="tt-modal-title">Add class</h2>
    <form id="tt-form">
      <input type="hidden" id="tt-id">
      <div class="field"><label for="tt-course">Course</label><select id="tt-course" required></select></div>
      <div class="field" style="margin-top:10px;"><label>Day(s)</label><div class="tt-days" id="tt-days"></div></div>
      <div class="form-grid" style="margin-top:10px;">
        <div class="field"><label for="tt-start">Starts</label><input type="time" id="tt-start" required></div>
        <div class="field"><label for="tt-end">Ends</label><input type="time" id="tt-end" required></div>
        <div class="field"><label for="tt-room">Room (optional)</label><input type="text" id="tt-room" maxlength="40" placeholder="e.g. Room 12"></div>
        <div class="field"><label for="tt-note">Note (optional)</label><input type="text" id="tt-note" maxlength="60" placeholder="e.g. Lab"></div>
      </div>
      <div class="form-msg" id="tt-msg"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline hidden" id="tt-delete" style="border-color:var(--danger);color:var(--danger);margin-right:auto;">Remove</button>
        <button type="button" class="btn btn-outline" id="tt-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary-sm" id="tt-save">Save</button>
      </div>
    </form>
  </div>
</div>
''', style='''
.tt-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(170px, 100%), 1fr)); gap: 12px; }
.tt-col { background: var(--paper); border: 1px solid var(--hairline); border-radius: 12px; padding: 12px; min-height: 120px; }
.tt-col h3 { font-size: 14px; margin-bottom: 8px; display: flex; justify-content: space-between; }
.tt-col.today { border-color: var(--brass); box-shadow: 0 0 0 1px var(--brass) inset; }
.tt-slot { display: block; width: 100%; text-align: left; background: var(--parchment-2); border: 1px solid var(--hairline); border-left: 4px solid var(--brass); border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; cursor: pointer; font: inherit; color: inherit; }
.tt-slot:hover { border-color: var(--brass); }
.tt-slot b { display: block; font-size: 13.5px; }
.tt-slot span { font-size: 12px; color: var(--slate); }
.tt-days { display: flex; flex-wrap: wrap; gap: 6px 14px; }
@media print { .tt-slot { border-left-width: 2px; } .tt-col { break-inside: avoid; } }
''')

# ---------------------------------------------------------------- Classroom tools
page('classroom-tools.html', 'Classroom Tools', 'admin', 'tools', 'Classroom Tools', 'Pick a student, make groups, run a timer — nothing here changes your records', COURSE_PICK.format(id='ct-course') + '''
    <div class="filter-row no-print" style="margin-top:-6px;">
      <label class="check-row"><input type="checkbox" id="ct-skip-absent" checked> Leave out students marked absent today</label>
      <span class="muted small" id="ct-roster-info"></span>
    </div>
    <div class="tabs no-print">
      <button class="tab-btn active" data-tab="picker">Random picker</button>
      <button class="tab-btn" data-tab="groups">Group maker</button>
      <button class="tab-btn" data-tab="timer">Timer</button>
    </div>

    <div id="tab-picker">
      <div class="panel ct-stage">
        <div class="ct-name" id="pk-name" aria-live="polite">—</div>
        <div class="ct-sub" id="pk-roll">Press the button to pick a student</div>
        <div class="gap-row" style="justify-content:center;margin-top:18px;">
          <button class="btn btn-primary" id="pk-go">Pick a student</button>
          <button class="btn btn-outline" id="pk-reset">Start again</button>
        </div>
        <label class="check-row" style="justify-content:center;margin-top:14px;"><input type="checkbox" id="pk-norepeat" checked> Everyone gets a turn before anyone is picked again</label>
        <div class="muted small" id="pk-count" style="margin-top:6px;"></div>
      </div>
      <div class="panel" style="margin-top:14px;"><h3>Picked so far</h3><ol class="ct-history" id="pk-history"></ol></div>
    </div>

    <div id="tab-groups" class="hidden">
      <div class="panel no-print">
        <div class="filter-row" style="margin-bottom:0;">
          <div class="field"><label for="gr-mode">Make</label><select id="gr-mode"><option value="size">Groups of…</option><option value="count">This many groups…</option></select></div>
          <div class="field"><label for="gr-n">Number</label><input type="number" id="gr-n" min="1" max="200" value="4"></div>
          <div class="field grow"><label for="gr-method">How</label><select id="gr-method"><option value="random">Random</option><option value="mixed">Mixed ability (spread the top students, using current totals)</option></select></div>
          <div class="field"><button class="btn btn-primary-sm" id="gr-go">Make groups</button></div>
        </div>
        <div class="form-msg" id="gr-msg"></div>
      </div>
      <div class="gap-row no-print hidden" id="gr-actions" style="justify-content:flex-end;margin:12px 0;">
        <button class="btn btn-outline" id="gr-copy">Copy</button>
        <a class="btn btn-outline" id="gr-wa" target="_blank" rel="noopener">WhatsApp</a>
        <button class="btn btn-outline" id="gr-excel">Excel</button>
        <button class="btn btn-primary-sm" id="gr-print">Print</button>
      </div>
      <div class="print-only" id="gr-print-head"></div>
      <div class="ct-groups" id="gr-out"></div>
    </div>

    <div id="tab-timer" class="hidden">
      <div class="panel ct-stage" id="tm-panel">
        <div class="ct-time" id="tm-display" role="timer" aria-live="off">05:00</div>
        <div class="gap-row" style="justify-content:center;margin-top:10px;" id="tm-presets"></div>
        <div class="gap-row" style="justify-content:center;margin-top:12px;">
          <div class="field" style="width:120px;"><label for="tm-min">Minutes</label><input type="number" id="tm-min" min="0" max="180" step="0.5" value="5"></div>
        </div>
        <div class="gap-row" style="justify-content:center;margin-top:12px;">
          <button class="btn btn-primary" id="tm-start">Start</button>
          <button class="btn btn-outline" id="tm-reset">Reset</button>
          <button class="btn btn-outline" id="tm-full">Full screen</button>
        </div>
        <label class="check-row" style="justify-content:center;margin-top:12px;"><input type="checkbox" id="tm-sound" checked> Beep when time is up</label>
      </div>
    </div>
''', ['classroom-tools.js'], style='''
.ct-stage { text-align: center; padding: 34px 20px; }
.ct-name { font-family: var(--font-display); font-size: clamp(30px, 6vw, 56px); font-weight: 700; line-height: 1.15; min-height: 1.2em; word-break: break-word; }
.ct-name.rolling { color: var(--slate); }
.ct-sub { color: var(--slate); font-family: var(--font-mono); margin-top: 6px; }
.ct-history { columns: 3 220px; font-size: 14px; padding-left: 22px; }
.ct-history li { margin: 3px 0; break-inside: avoid; }
.ct-groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 12px; }
.ct-group { background: var(--paper); border: 1px solid var(--hairline); border-top: 3px solid var(--brass); border-radius: 12px; padding: 12px 14px; break-inside: avoid; }
.ct-group h3 { font-size: 15px; margin-bottom: 6px; }
.ct-group li { list-style: none; padding: 3px 0; font-size: 14px; }
.ct-group li span { color: var(--slate); font-family: var(--font-mono); font-size: 12px; margin-right: 6px; }
.ct-time { font-family: var(--font-mono); font-size: clamp(64px, 16vw, 160px); font-weight: 600; letter-spacing: 2px; line-height: 1; }
.ct-time.low { color: var(--warning); }
.ct-time.done { color: var(--danger); animation: ct-blink 1s steps(2) infinite; }
@keyframes ct-blink { 50% { opacity: .25; } }
@media (prefers-reduced-motion: reduce) { .ct-time.done { animation: none; } }
#tm-panel:fullscreen { display: flex; flex-direction: column; justify-content: center; background: var(--parchment); }
#tm-panel:fullscreen .ct-time { font-size: 28vw; }
''')

# ---------------------------------------------------------------- Question bank
page('question-bank.html', 'Question Bank', 'admin', 'bank', 'Question Bank', 'Save questions once, reuse them for online quizzes and printed papers', '''
    <div class="filter-row no-print">
      <div class="field"><label for="qb-course">Course</label><select id="qb-course"><option value="">All courses</option></select></div>
      <div class="field"><label for="qb-topic">Topic</label><select id="qb-topic"><option value="">All topics</option></select></div>
      <div class="field"><label for="qb-diff">Difficulty</label><select id="qb-diff"><option value="">Any</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></div>
      <div class="field"><label for="qb-type">Type</label><select id="qb-type"><option value="">Any</option><option value="mcq">MCQ</option><option value="multi">Multiple answers</option><option value="tf">True / False</option><option value="short">Short answer</option><option value="long">Long / essay (paper only)</option></select></div>
      <div class="field grow"><label for="qb-search">Search</label><input type="search" id="qb-search" placeholder="Words in the question"></div>
    </div>
    <div class="toolbar no-print">
      <div class="gap-row"><span class="muted small" id="qb-count"></span></div>
      <div class="toolbar-actions">
        <button class="btn btn-outline" id="qb-template">Excel template</button>
        <label class="btn btn-outline" for="qb-import-file" style="cursor:pointer;">Import Excel</label><input type="file" id="qb-import-file" accept=".xlsx,.xls,.csv" class="visually-hidden">
        <button class="btn btn-primary-sm" id="qb-new">+ New question</button>
      </div>
    </div>
    <div class="banner no-print hidden" id="qb-selbar"><span id="qb-seltext"></span>
      <span class="gap-row"><button class="btn btn-outline" id="qb-random">Pick at random…</button><button class="btn btn-outline" id="qb-paper">Printable paper</button><button class="btn btn-primary-sm" id="qb-quiz">Make online quiz</button><button class="link-btn small" id="qb-clear">Clear</button></span></div>
    <div class="form-msg" id="qb-msg"></div>
    <div class="table-panel no-print">
      <table class="data-table">
        <thead><tr><th style="width:36px"><input type="checkbox" id="qb-all" aria-label="Select all shown"></th><th>Question</th><th>Type</th><th>Level</th><th>Topic</th><th>Course</th><th class="r">Marks</th><th></th></tr></thead>
        <tbody id="qb-body"><tr><td colspan="8"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
      </table>
    </div>
    <div id="qb-paper-out" class="qb-paper"></div>
''', ['quiz-core.js', 'question-bank.js'], modals='''
<div class="modal-backdrop" id="qb-modal">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="qb-modal-title" style="max-width:720px;">
    <h2 id="qb-modal-title">New question</h2>
    <form id="qb-form">
      <input type="hidden" id="qf-id">
      <div class="form-grid">
        <div class="field"><label for="qf-course">Course</label><select id="qf-course" required></select></div>
        <div class="field"><label for="qf-topic">Topic</label><input type="text" id="qf-topic" maxlength="80" list="qf-topics" placeholder="e.g. Time value of money"><datalist id="qf-topics"></datalist></div>
        <div class="field"><label for="qf-diff">Difficulty</label><select id="qf-diff"><option value="easy">Easy</option><option value="medium" selected>Medium</option><option value="hard">Hard</option></select></div>
        <div class="field"><label for="qf-clo">CLO (optional)</label><select id="qf-clo"><option value="">—</option></select></div>
        <div class="field"><label for="qf-type">Type</label><select id="qf-type"><option value="mcq">MCQ (one answer)</option><option value="multi">Multiple answers</option><option value="tf">True / False</option><option value="short">Short answer</option><option value="long">Long / essay (paper only)</option></select></div>
        <div class="field"><label for="qf-marks">Marks</label><input type="number" id="qf-marks" min="0.25" step="0.25" value="1" required></div>
      </div>
      <div class="field" style="margin-top:10px;"><label for="qf-text">Question</label><textarea id="qf-text" rows="3" maxlength="2000" required></textarea></div>
      <div id="qf-options" style="margin-top:10px;"></div>
      <div class="field hidden" id="qf-tf-wrap" style="margin-top:10px;"><label for="qf-tf">Correct answer</label><select id="qf-tf"><option value="true">True</option><option value="false">False</option></select></div>
      <div class="field hidden" id="qf-short-wrap" style="margin-top:10px;"><label for="qf-short">Accepted answers (separate with | )</label><input type="text" id="qf-short" maxlength="400" placeholder="Net Present Value | NPV"></div>
      <div class="field hidden" id="qf-long-wrap" style="margin-top:10px;"><label for="qf-guide">Marking guide (optional, printed only on the answer key)</label><textarea id="qf-guide" rows="2" maxlength="1000"></textarea></div>
      <div class="form-msg" id="qf-msg"></div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" id="qf-cancel">Cancel</button><button type="submit" class="btn btn-primary-sm" id="qf-save">Save question</button></div>
    </form>
  </div>
</div>
<div class="modal-backdrop" id="qb-make-modal">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="qb-make-title" style="max-width:560px;">
    <h2 id="qb-make-title">Make</h2>
    <div class="form-grid">
      <div class="field"><label for="mk-title">Title</label><input type="text" id="mk-title" maxlength="120"></div>
      <div class="field"><label for="mk-course">Course</label><select id="mk-course"></select></div>
      <div class="field" id="mk-date-wrap"><label for="mk-date">Date</label><input type="date" id="mk-date"></div>
      <div class="field" id="mk-time-wrap"><label for="mk-time">Time allowed</label><input type="text" id="mk-time" maxlength="30" placeholder="e.g. 30 minutes"></div>
    </div>
    <div class="field" id="mk-instr-wrap" style="margin-top:10px;"><label for="mk-instr">Instructions</label><textarea id="mk-instr" rows="2" maxlength="600">Attempt all questions. Marks are shown against each question.</textarea></div>
    <div id="mk-checks" style="margin-top:10px;">
      <label class="check-row"><input type="checkbox" id="mk-shuffle"> Shuffle the order of questions</label>
      <label class="check-row" id="mk-key-wrap"><input type="checkbox" id="mk-key" checked> Add an answer key (separate last page)</label>
      <label class="check-row" id="mk-count-wrap"><input type="checkbox" id="mk-count" checked> Counts in the grade</label>
    </div>
    <div class="form-msg" id="mk-msg"></div>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mk-cancel">Cancel</button><button type="button" class="btn btn-primary-sm" id="mk-go">Make</button></div>
  </div>
</div>
<div class="modal-backdrop" id="qb-rand-modal">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="qb-rand-title" style="max-width:460px;">
    <h2 id="qb-rand-title">Pick questions at random</h2>
    <p class="help">From the questions shown by your filters. Typical paper: a mix of easy, medium and hard.</p>
    <div class="form-grid">
      <div class="field"><label for="rd-easy">Easy</label><input type="number" id="rd-easy" min="0" value="0"></div>
      <div class="field"><label for="rd-medium">Medium</label><input type="number" id="rd-medium" min="0" value="0"></div>
      <div class="field"><label for="rd-hard">Hard</label><input type="number" id="rd-hard" min="0" value="0"></div>
    </div>
    <div class="muted small" id="rd-avail" style="margin-top:8px;"></div>
    <div class="form-msg" id="rd-msg"></div>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="rd-cancel">Cancel</button><button type="button" class="btn btn-primary-sm" id="rd-go">Select them</button></div>
  </div>
</div>
''', style='''
.qb-opt { display: grid; grid-template-columns: 30px 1fr 110px; gap: 8px; align-items: center; margin-bottom: 6px; }
.qb-opt b { color: var(--slate); text-align: right; }
.qb-text { max-width: 520px; }
.qb-text div { white-space: pre-wrap; }
.qb-paper:empty { display: none; }
.qb-paper { background: var(--paper); border: 1px solid var(--hairline); border-radius: 12px; padding: 24px; margin-top: 18px; }
@media print {
  .qb-paper { border: none; padding: 0; margin: 0; color: #000; }
  .topbar { display: none !important; }
}
.qb-paper .pp-info { display: flex; gap: 30px; margin: 10px 0 16px; font-size: 13px; }
.qb-paper .pp-info span { flex: 1; border-bottom: 1px solid #000; padding-bottom: 2px; }
.qb-paper ol.pp-q > li { margin: 0 0 14px; break-inside: avoid; }
.qb-paper .pp-marks { float: right; font-size: 12px; margin-left: 10px; }
.qb-paper .pp-opts { list-style: none; padding: 4px 0 0 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 20px; }
.qb-paper .pp-lines { border-bottom: 1px dotted #888; height: 26px; }
.qb-paper .pp-key { break-before: page; }
''')

# ---------------------------------------------------------------- Merit list
page('merit.html', 'Merit List', 'admin', 'merit', 'Merit List &amp; Certificates', 'Top students by course total or term GPA — and printable certificates', '''
    <div class="panel no-print">
      <div class="filter-row" style="margin-bottom:0;">
        <div class="field"><label for="mr-scope">Rank by</label><select id="mr-scope"><option value="course">One course (total %)</option><option value="term">Whole term (GPA)</option></select></div>
        <div class="field grow" id="mr-course-wrap"><label for="mr-course">Course</label><select id="mr-course"></select></div>
        <div class="field hidden" id="mr-term-wrap"><label for="mr-term">Term</label><select id="mr-term"></select></div>
        <div class="field"><label for="mr-top">Show</label><select id="mr-top"><option value="3">Top 3</option><option value="5">Top 5</option><option value="10" selected>Top 10</option><option value="0">Everyone</option></select></div>
        <div class="field"><label class="check-row"><input type="checkbox" id="mr-att"> Leave out students below the attendance requirement</label></div>
        <div class="field"><button class="btn btn-primary-sm" id="mr-go">Show merit list</button></div>
      </div>
      <div class="form-msg" id="mr-msg"></div>
    </div>
    <div id="mr-out" class="hidden">
      <div class="gap-row no-print" style="justify-content:flex-end;margin:12px 0;">
        <button class="btn btn-outline" id="mr-excel">Download Excel</button>
        <button class="btn btn-outline" id="mr-print">Print list</button>
      </div>
      <div class="print-only" id="mr-print-head"></div>
      <div class="table-panel"><table class="data-table">
        <thead><tr><th class="no-print" style="width:36px"><input type="checkbox" id="mr-all" aria-label="Select all for certificates"></th><th>Position</th><th>Roll No.</th><th>Name</th><th class="r" id="mr-score-h">Total</th><th>Grade</th><th class="r">Attendance</th></tr></thead>
        <tbody id="mr-body"></tbody>
      </table></div>
      <div class="brand-print" id="mr-print-sign"></div>
      <div class="panel no-print" style="margin-top:16px;">
        <h3>Certificates</h3>
        <div class="filter-row" style="margin-bottom:0;">
          <div class="field"><label for="ce-type">Certificate</label><select id="ce-type"><option value="merit">Certificate of Merit (shows position)</option><option value="distinction">Certificate of Distinction</option><option value="achievement">Certificate of Achievement</option><option value="attendance">Certificate of Excellent Attendance</option></select></div>
          <div class="field grow"><label for="ce-line">Extra line (optional)</label><input type="text" id="ce-line" maxlength="160" placeholder="e.g. for outstanding performance in Financial Management"></div>
          <div class="field"><label for="ce-date">Date</label><input type="date" id="ce-date"></div>
          <div class="field"><button class="btn btn-primary-sm" id="ce-go">Print certificates for ticked students</button></div>
        </div>
        <div class="form-msg" id="ce-msg"></div>
      </div>
    </div>
    <div id="cert-out"></div>
''', ['merit.js'], style='''
#cert-out { display: none; }
@media print {
  @page { size: A4 landscape; margin: 10mm; }
  body.printing-certs .app-shell { display: none !important; }
  body.printing-certs #cert-out { display: block; }
}
body.printing-certs #cert-out { display: block; }
.cert { position: relative; height: 185mm; box-sizing: border-box; border: 3px double #8a6d3b; outline: 6px solid #f3ead7; outline-offset: -14px; padding: 18mm 22mm; text-align: center; color: #1b1b1b; background: #fffdf7; page-break-after: always; font-family: Georgia, 'Times New Roman', serif; }
.cert:last-child { page-break-after: auto; }
.cert img { height: 22mm; width: auto; }
.cert .c-inst { font-size: 20px; font-weight: 700; letter-spacing: .5px; margin-top: 4mm; }
.cert .c-dept { font-size: 14px; color: #444; }
.cert .c-title { font-size: 34px; font-weight: 700; color: #8a6d3b; margin: 9mm 0 4mm; letter-spacing: 1px; text-transform: uppercase; }
.cert .c-pre { font-size: 15px; color: #444; font-style: italic; }
.cert .c-name { font-size: 32px; font-weight: 700; margin: 4mm 0 1mm; border-bottom: 1px solid #8a6d3b; display: inline-block; padding: 0 12mm 2mm; }
.cert .c-roll { font-size: 13px; color: #555; font-family: 'IBM Plex Mono', monospace; }
.cert .c-body { font-size: 16px; margin-top: 6mm; line-height: 1.6; }
.cert .c-sign { position: absolute; left: 22mm; right: 22mm; bottom: 18mm; display: flex; justify-content: space-between; font-size: 13px; }
.cert .c-sign div { width: 70mm; border-top: 1px solid #000; padding-top: 2mm; }
''')
