# v3 pages (exec'd at the end of gen.py)
page('quiz-builder.html', 'Online Quizzes', 'admin', 'onlinequiz', 'Online Quizzes', 'Build, run and auto-mark quizzes your students take on their phones', """
    <!-- LIST -->
    <div id="list-view" class="hidden">
      <div class="toolbar">
        <div class="gap-row"><select id="ql-course" aria-label="Filter by course"><option value="">All courses</option></select>
          <label class="check-row"><input type="checkbox" id="ql-all-terms"> Show all terms</label></div>
        <div class="toolbar-actions"><button class="btn btn-primary-sm" id="btn-new-quiz">+ New Online Quiz</button></div>
      </div>
      <p class="help">Every quiz from <a href="quizzes-tasks.html">Quizzes &amp; Tasks</a> is listed here — click <b>Build</b> to turn any of them into an online quiz, or create a new one.</p>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>Quiz</th><th>Course</th><th>Date</th><th class="c">Questions</th><th class="r">Marks</th><th>Online</th><th></th></tr></thead>
          <tbody id="ql-body"><tr><td colspan="7"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
        </table>
      </div>
    </div>

    <!-- ONE QUIZ -->
    <div id="quiz-view" class="hidden">
      <div class="panel" style="margin-bottom:16px;">
        <div class="gap-row" style="justify-content:space-between;">
          <div>
            <a class="link-btn small" href="quiz-builder.html">&larr; All online quizzes</a>
            <h2 style="font-size:19px;margin-top:6px;" id="qz-title"></h2>
            <div class="muted small" id="qz-sub"></div>
          </div>
          <div class="gap-row">
            <span class="badge" id="qz-status"></span>
            <button class="btn btn-outline" id="btn-qz-draft">Back to Draft</button>
            <button class="btn btn-primary-sm" id="btn-qz-open">Open Quiz Now</button>
            <button class="btn btn-outline" id="btn-qz-close" style="border-color:var(--danger);color:var(--danger);">Close Quiz</button>
          </div>
        </div>
        <div class="form-msg" id="qz-msg"></div>
      </div>

      <div class="tabs">
        <button class="tab-btn active" data-tab="questions">Questions</button>
        <button class="tab-btn" data-tab="qsettings">Quiz Settings</button>
        <button class="tab-btn" data-tab="results">Results &amp; Marking</button>
      </div>

      <div id="tab-questions">
        <div id="q-warning"></div>
        <div class="toolbar">
          <div class="kpi-inline"><span>Questions <b id="q-count">0</b></span><span>Total marks <b id="q-total">0</b></span></div>
          <div class="toolbar-actions">
            <select id="q-new-type">
              <option value="mcq">MCQ (one correct)</option><option value="multi">Multiple correct</option><option value="tf">True / False</option><option value="short">Short answer</option>
            </select>
            <button class="btn btn-outline" id="btn-q-add">+ Add Question</button>
            <button class="btn btn-outline" id="btn-q-template">Excel Template</button>
            <button class="btn btn-outline" id="btn-q-import">Import from Excel</button>
            <input type="file" id="q-import-file" accept=".xlsx,.xls" class="hidden">
            <button class="btn btn-outline" id="btn-q-preview">Preview as Student</button>
          </div>
        </div>
        <div id="q-list"></div>
        <div class="save-bar"><button class="btn btn-primary-sm" id="btn-q-save">Save Questions</button><span class="form-msg" id="q-save-msg" style="margin:0;"></span></div>
      </div>

      <div id="tab-qsettings" class="hidden">
        <div class="panel">
          <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
            <div class="field"><label>Time limit (minutes)</label><input type="number" id="qs-duration" min="1" max="600"></div>
            <div class="field"><label>Opens at (optional)</label><input type="datetime-local" id="qs-opens"></div>
            <div class="field"><label>Closes at (optional)</label><input type="datetime-local" id="qs-closes"></div>
            <div class="field"><label>Negative marking per wrong answer</label>
              <select id="qs-negative"><option value="0">None</option><option value="0.25">1/4 of the question's marks</option><option value="0.33">1/3 of the question's marks</option><option value="0.5">1/2 of the question's marks</option><option value="1">Full marks of the question</option></select></div>
            <div class="field"><label>Shuffle question order</label><select id="qs-shuffle-q"><option value="true">Yes — each student gets a different order</option><option value="false">No</option></select></div>
            <div class="field"><label>Shuffle options (A/B/C/D)</label><select id="qs-shuffle-o"><option value="true">Yes</option><option value="false">No</option></select></div>
            <div class="field"><label>When results are published, students see</label><select id="qs-show"><option value="true">Their score + correct answers</option><option value="false">Their score only</option></select></div>
          </div>
          <p class="help">"Open" lets students start. With an opening/closing time set, students can only start inside that window. Every attempt ends automatically when its time limit runs out (a 2-minute grace is allowed for slow internet).</p>
          <button class="btn btn-primary-sm" id="btn-qs-save">Save Settings</button>
          <span class="form-msg" id="qs-msg" style="display:inline-block;margin-left:10px;"></span>
        </div>
      </div>

      <div id="tab-results" class="hidden">
        <div class="panel-grid" style="margin-bottom:16px;">
          <div class="panel"><h3>Summary</h3><div class="kpi-inline" id="r-kpis"></div>
            <div class="gap-row" style="margin-top:14px;">
              <button class="btn btn-outline" id="btn-r-refresh">Refresh</button>
              <label class="check-row"><input type="checkbox" id="r-zero"> Give 0 to students who did not attempt</label>
            </div>
            <div class="gap-row" style="margin-top:10px;">
              <button class="btn btn-primary-sm" id="btn-r-save">Save Marks to Gradebook</button>
              <button class="btn btn-primary-sm" id="btn-r-publish">Publish Results to Students</button>
              <button class="btn btn-outline hidden" id="btn-r-unpublish">Hide Results</button>
              <button class="btn btn-outline" id="btn-r-export">Export Excel</button>
            </div>
            <div class="form-msg" id="r-msg"></div>
          </div>
          <div class="panel"><h3>Question Analysis <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— % of attempts answering correctly</span></h3><div id="r-analysis"></div></div>
        </div>
        <div class="table-panel table-scroll">
          <table class="data-table compact">
            <thead><tr><th>Roll No.</th><th>Name</th><th>Status</th><th>Started</th><th>Time taken</th><th class="c" title="Times the student left the quiz screen">Left screen</th><th class="r">Score</th><th class="r">%</th><th></th></tr></thead>
            <tbody id="r-body"></tbody>
          </table>
        </div>
      </div>
    </div>
""", ['quiz-core.js', 'quiz-builder.js'], xlsx=True, modals="""
<div class="modal-backdrop" id="new-quiz-modal">
  <div class="modal">
    <h2>New Online Quiz</h2>
    <div class="form-grid">
      <div class="field full"><label>Quiz title *</label><input type="text" id="nq-title" placeholder="e.g. Quiz 3 — Ratio Analysis"></div>
      <div class="field"><label>Course *</label><select id="nq-course"></select></div>
      <div class="field"><label>Quiz date *</label><input type="date" id="nq-date"></div>
      <div class="field"><label class="check-row" style="margin-top:8px;"><input type="checkbox" id="nq-count" checked> Count in the gradebook</label></div>
    </div>
    <div class="form-msg" id="nq-msg"></div>
    <div class="modal-actions"><button class="btn btn-outline" id="nq-cancel">Cancel</button><button class="btn btn-primary-sm" id="nq-create">Create &amp; Add Questions</button></div>
  </div>
</div>
<div class="modal-backdrop" id="answers-modal">
  <div class="modal wide">
    <h2 id="am-title">Answers</h2>
    <div id="am-body" style="max-height:65vh;overflow:auto;"></div>
    <div class="modal-actions"><button class="btn btn-outline" id="am-close">Close</button></div>
  </div>
</div>
<div class="modal-backdrop" id="preview-modal">
  <div class="modal wide">
    <h2>Student Preview</h2>
    <p class="help">This is what a student sees (without the answers). Order follows your shuffle settings for a sample student.</p>
    <div id="pv-body" style="max-height:65vh;overflow:auto;"></div>
    <div class="modal-actions"><button class="btn btn-outline" id="pv-close">Close</button></div>
  </div>
</div>
""")

page('help.html', 'Help & Guide', 'admin', 'help', 'Help &amp; Guide', 'Setup, daily use, settings and troubleshooting — keep it for later or hand it over', """
    <div class="gap-row no-print" style="margin-bottom:14px;"><input type="text" class="search-input" id="guide-search" placeholder="Search the guide (e.g. permissions, backup, quiz)…"><button class="btn btn-outline" onclick="window.print()">Print / Save PDF</button></div>
    <div class="guide-layout">
      <article class="guide" id="guide">__GUIDE_HTML__</article>
      <nav class="guide-toc no-print" id="guide-toc"></nav>
    </div>
""", ['help.js'])

page('student-quizzes.html', 'Online Quizzes', 'student', 'quizzes', 'Online Quizzes', '', """
    <div id="sq-area"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></div>
""", ['quiz-core.js', 'student-quizzes.js'])

page('student-help.html', 'Help', 'student', 'help', 'Help', 'How to use the student portal', """
    <article class="guide" id="guide">__STUDENT_GUIDE_HTML__</article>
""", ['help.js'])
