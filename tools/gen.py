#!/usr/bin/env python3
"""Generates every HTML page of the app from one consistent shell."""
import os

import os
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..'))   # the app folder

FIREBASE = [
    'https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js',
    'https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore-compat.js',
    'https://www.gstatic.com/firebasejs/9.23.0/firebase-app-check-compat.js',
]
XLSX = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'   # official SheetJS site (fixes known 0.18.5 bugs)
BASE_JS = ['js/firebase-keys.js', 'js/firebase-config.js', 'js/auth.js', 'js/core.js', 'js/grading.js']


def head(title, style=''):
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title} · Sanaullah's Classroom</title>
<link rel="manifest" href="manifest.json">
<meta name="theme-color" content="#0D1B2E">
<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<script src="js/theme.js"></script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap">
<link rel="stylesheet" href="css/style.css">{('\n<style>\n' + style.strip() + '\n</style>') if style else ''}
</head>
<body>
'''


def page(fname, title, role, active, h1, sub, body, js, modals='', style='', xlsx=False, sub_id='page-sub'):
    who = 'student' if role == 'student' else 'admin'
    # v4.5: the Excel library is no longer a page script — it loads only when needed (loadXlsx in core.js)
    scripts = FIREBASE + BASE_JS + [f'js/{j}' for j in js] + ['js/mobile-nav.js']
    html = head(title, style) + f'''
<div class="app-shell">
  <aside class="sidebar" data-role="{role}" data-active="{active}"></aside>

  <main class="main">
    <div class="topbar">
      <div><h1>{h1}</h1><div class="today" id="{sub_id}">{sub}</div></div>
      <div class="user-chip">
        <div><div id="{who}-name">Loading…</div><span class="logout-link" id="logout-btn">Sign out</span></div>
        <div class="avatar" id="{who}-initial">·</div>
      </div>
    </div>
{body.rstrip()}
  </main>
</div>
{modals.rstrip()}

''' + '\n'.join(f'<script src="{s}"></script>' for s in scripts) + '\n</body>\n</html>\n'
    with open(os.path.join(OUT, fname), 'w') as f:
        f.write(html)


# ---------------------------------------------------------------------------
# Shared grade-items markup (Assignments, Quizzes & Tasks, Presentations, Exams)
# ---------------------------------------------------------------------------

def gi_markup(add_label, tabs=None):
    tabs_html = ''
    if tabs:
        tabs_html = '<div class="tabs" id="gi-tabs">' + ''.join(
            f'<button class="tab-btn{" active" if i == 0 else ""}" data-type="{t}">{label}</button>' for i, (t, label) in enumerate(tabs)) + '</div>'
    return f'''
    {tabs_html}
    <div class="toolbar">
      <div class="gap-row">
        <select id="gi-filter-course" aria-label="Filter by course"><option value="">All courses</option></select>
        <label class="check-row"><input type="checkbox" id="gi-all-terms"> Show all terms</label>
      </div>
      <div class="toolbar-actions">
        <button class="btn btn-primary-sm" id="gi-add">{add_label}</button>
      </div>
    </div>
    <div class="table-panel">
      <table class="data-table">
        <thead><tr><th>Title</th><th>Course</th><th>Date</th><th class="r">Total</th><th>Assigned To</th><th>Gradebook</th><th></th></tr></thead>
        <tbody id="gi-body"><tr><td colspan="7"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
      </table>
    </div>
'''


GI_MODALS = '''
<!-- Add/Edit item -->
<div class="modal-backdrop" id="gi-modal">
  <div class="modal">
    <h2 id="gi-modal-title">New</h2>
    <form id="gi-form">
      <input type="hidden" id="gi-id">
      <div class="form-grid">
        <div class="field full" id="gi-title-wrap"><label id="gi-title-label">Title *</label><input type="text" id="gi-title"></div>
        <div class="field full hidden" id="gi-exam-wrap"><label>Exam *</label>
          <select id="gi-exam-title"></select>
        </div>
        <div class="field"><label>Course *</label><select id="gi-course"></select></div>
        <div class="field"><label id="gi-date-label">Date *</label><input type="date" id="gi-due"></div>
        <div class="field"><label id="gi-total-label">Total Marks *</label><input type="number" id="gi-total" min="0" step="any"></div>
        <div class="field"><label for="gi-category">Counts in</label><select id="gi-category"></select>
          <label class="check-row" style="margin-top:8px;"><input type="checkbox" id="gi-count" checked> Count this in the gradebook</label>
        </div>
        <div class="field full hidden" id="gi-desc-wrap"><label>Description</label><textarea id="gi-desc" rows="2"></textarea></div>
        <div class="field full hidden" id="gi-instr-wrap"><label>Instructions</label><textarea id="gi-instructions" rows="2"></textarea></div>
        <div class="field full" id="gi-rubric-wrap"><label for="gi-rubric">Rubric (optional) — one criterion per line: Criterion | marks</label><textarea id="gi-rubric" rows="3" placeholder="Content | 10&#10;Presentation | 5&#10;References | 5"></textarea><div class="muted small">With a rubric you mark each criterion and the total is added up for you. The criteria must add up to the total marks.</div></div>
        <div class="field full hidden" id="gi-attach-wrap"><label>Attachment link (optional)</label><input type="text" id="gi-attachment" placeholder="Google Drive or any https:// link"></div>
        <div class="field full hidden" id="gi-sub-wrap"><label class="check-row"><input type="checkbox" id="gi-allow-sub"> Students submit their work online (they paste a Google Drive / any https link before the due date)</label></div>
        <div class="field full">
          <label>Assign To</label>
          <div class="radio-row">
            <label><input type="radio" name="gi-mode" value="all" checked> Entire class</label>
            <label><input type="radio" name="gi-mode" value="selected"> Selected students</label>
          </div>
          <div class="assignee-picker hidden" id="gi-picker"></div>
        </div>
      </div>
      <div class="form-msg" id="gi-form-msg"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" id="gi-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary-sm" id="gi-save">Save</button>
      </div>
    </form>
  </div>
</div>

<!-- Marks grid -->
<div class="modal-backdrop" id="gi-marks-modal">
  <div class="modal wide">
    <h2 id="gi-marks-title">Enter Marks</h2>
    <div class="gap-row" style="margin-bottom:12px;">
      <button type="button" class="btn btn-outline" id="gi-template" style="font-size:12px;">Download Template</button>
      <button type="button" class="btn btn-outline" id="gi-import" style="font-size:12px;">Upload Filled Marks</button>
      <input type="file" id="gi-import-file" accept=".xlsx,.xls" class="hidden">
      <span class="muted small">Fill all blanks with</span>
      <input type="number" id="gi-fill-value" class="marks-input" step="any">
      <button type="button" class="btn btn-outline" id="gi-fill" style="font-size:12px;">Fill</button>
    </div>
    <div class="kpi-inline" id="gi-marks-stats" style="margin-bottom:10px;"></div>
    <div class="table-panel" style="box-shadow:none;border:1px solid var(--hairline);margin-bottom:14px;max-height:55vh;overflow:auto;">
      <table class="data-table compact">
        <thead id="gi-marks-head"></thead>
        <tbody id="gi-marks-body"></tbody>
      </table>
    </div>
    <div class="form-msg" id="gi-marks-msg"></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="gi-marks-close">Close</button>
      <button type="button" class="btn btn-primary-sm" id="gi-marks-save">Save Marks</button>
    </div>
  </div>
</div>
'''

STATUS_STYLE = '''
.status-btn-group { display: flex; gap: 6px; }
.status-btn { padding: 5px 10px; border-radius: 6px; border: 1px solid var(--hairline); background: var(--paper); font-size: 11.5px; font-weight: 600; cursor: pointer; color: var(--slate); }
'''

# ===========================================================================
# ADMIN PAGES
# ===========================================================================

page('admin-dashboard.html', 'Dashboard', 'admin', 'dashboard', 'Dashboard', '', '''
    <div id="banners"></div>
    <div id="checklist"></div>
    <div id="next-class" data-feature="timetable"></div>

    <div class="stat-grid">
      <div class="stat-card"><div class="stat-label">Active Students</div><div class="stat-value" id="stat-students"><span class="loading-dot"></span></div></div>
      <div class="stat-card"><div class="stat-label">Courses This Term</div><div class="stat-value" id="stat-courses">—</div></div>
      <div class="stat-card"><div class="stat-label">Present Today</div><div class="stat-value ok" id="stat-present">—</div></div>
      <div class="stat-card"><div class="stat-label">Absent Today</div><div class="stat-value danger" id="stat-absent">—</div></div>
      <div class="stat-card"><div class="stat-label">Attendance Warnings</div><div class="stat-value warn" id="stat-warnings">—</div></div>
      <div class="stat-card"><div class="stat-label">Avg. Course Covered</div><div class="stat-value" id="stat-coverage">—</div></div>
    </div>

    <div class="panel-grid" style="margin-bottom:20px;">
      <div class="panel" data-feature="coursePlans">
        <h3>Course Progress</h3>
        <div id="progress-list" class="progress-list"><div class="empty-state"><span class="loading-dot"></span></div></div>
      </div>
      <div class="panel">
        <h3>Today</h3>
        <div id="today-list"><div class="empty-state"><span class="loading-dot"></span></div></div>
      </div>
    </div>

    <div class="panel-grid" style="margin-bottom:20px;">
      <div class="panel">
        <h3>Attendance Trend <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— last 30 class days, all courses</span></h3>
        <div id="trend-chart"><div class="empty-state">No attendance yet.</div></div>
      </div>
      <div class="panel">
        <h3>Upcoming Deadlines</h3>
        <div id="deadlines-list"><div class="empty-state">Nothing scheduled.</div></div>
      </div>
    </div>

    <div class="panel-grid">
      <div class="panel">
        <h3>Students Below Attendance Threshold</h3>
        <div id="risk-list"><div class="empty-state">No warnings.</div></div>
      </div>
      <div class="panel" data-feature="announcements">
        <h3>Recent Announcements</h3>
        <div id="announcements-list"><div class="empty-state">No announcements yet.</div></div>
      </div>
    </div>

    <div class="panel" style="margin-top:20px;" id="health-panel">
      <h3>Free Plan &amp; Safety</h3>
      <div id="health-body"><div class="empty-state"><span class="loading-dot"></span></div></div>
    </div>
''', ['admin-dashboard.js'])

page('course-plan.html', 'Course Plans', 'admin', 'plans', 'Course Plans', 'Plan each lecture, tick topics as you teach them, and track coverage', '''
    <div class="toolbar">
      <div class="gap-row">
        <select id="plan-course" aria-label="Course"><option value="">Select a course…</option></select>
        <label class="check-row"><input type="checkbox" id="plan-all-terms"> Show all terms</label>
      </div>
      <div class="toolbar-actions" id="plan-actions" style="display:none;">
        <button class="btn btn-outline" id="btn-plan-export">Download Excel</button>
        <button class="btn btn-outline" id="btn-plan-import" title="Excel, PDF or Word — your own format is fine">Upload My Plan</button>
        <button class="btn btn-outline" id="btn-plan-paste">Paste a List</button>
        <input type="file" id="plan-import-file" accept=".xlsx,.xls,.csv,.pdf,.docx,.txt" class="hidden">
        <button class="btn btn-outline" id="btn-plan-ics" title="Add every class to Google Calendar / phone calendar">Add to Calendar</button>
        <button class="btn btn-outline" id="btn-plan-print">Print</button>
        <button class="btn btn-outline" id="btn-plan-settings">Plan Settings</button>
        <button class="btn btn-primary-sm" id="btn-add-session">+ Add Session</button>
      </div>
    </div>

    <div id="plan-empty" class="panel">
      <div class="empty-state">Choose a course above to see or create its course plan.</div>
    </div>

    <!-- Setup (no plan yet) -->
    <div id="plan-setup" class="panel hidden">
      <h3>Create a Course Plan</h3>
      <p class="help"><b>Already have a course plan?</b> Set the start date and class days below, then press <b>Upload my plan</b> and choose your Excel, PDF or Word file — in your own format. The app reads the weeks and topics, shows them to you to check, and turns them into a tick-off checklist. No file? Press <b>Create Plan</b> for an empty week-by-week skeleton, or <b>Paste a list</b> of topics.</p>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));">
        <div class="field"><label>Semester starts (Week 1)</label><input type="date" id="setup-start"></div>
        <div class="field"><label>Total weeks</label><input type="number" id="setup-weeks" min="1" max="30" value="16"></div>
        <div class="field"><label>Mid-term week</label><input type="number" id="setup-mid" min="0" max="30" value="8"></div>
        <div class="field"><label>Final-term week</label><input type="number" id="setup-final" min="0" max="30" value="16"></div>
      </div>
      <div class="field"><label>Class days each week</label><div class="chip-row" id="setup-days"></div></div>
      <div class="gap-row">
        <button class="btn btn-primary-sm" id="btn-setup-upload">Upload my plan (Excel / PDF / Word)</button>
        <button class="btn btn-outline" id="btn-setup-paste">Paste a list</button>
        <button class="btn btn-outline" id="btn-setup-create">Create empty plan</button>
        <button class="btn btn-outline" id="btn-setup-template">Download Excel Template</button>
      </div>
      <div class="form-msg" id="setup-msg"></div>
    </div>

    <!-- Plan view -->
    <div id="plan-view" class="hidden">
      <div class="print-only" id="plan-print-head"></div>
      <div class="panel" style="margin-bottom:18px;">
        <div class="plan-hero">
          <div id="plan-ring"></div>
          <div>
            <div class="gap-row" style="justify-content:space-between;margin-bottom:12px;">
              <div><h2 style="font-size:19px;" id="plan-title"></h2><div class="muted small" id="plan-subtitle"></div></div>
              <span class="badge" id="plan-pace"></span>
            </div>
            <div class="plan-stats" id="plan-stats"></div>
            <div style="margin-top:14px;" id="plan-bar"></div>
          </div>
        </div>
      </div>
      <div class="panel" style="margin-bottom:18px;">
        <h3>Planned vs. Actually Covered</h3>
        <div id="plan-chart"></div>
      </div>
      <div class="chip-row no-print" id="plan-filter">
        <button class="chip-btn active" data-f="all">All sessions</button>
        <button class="chip-btn" data-f="pending">Not yet covered</button>
        <button class="chip-btn" data-f="covered">Covered</button>
        <button class="chip-btn" data-f="current">This week</button>
      </div>
      <div id="plan-weeks"></div>
    </div>
''', ['vendor/jszip.min.js', 'files.js', 'plan-import.js', 'course-plan.js'], xlsx=True, modals='''
<div class="modal-backdrop" id="paste-modal">
  <div class="modal">
    <h2>Paste your topics</h2>
    <p class="help">Copy the topics from anywhere (Word, PDF, WhatsApp, a website) and paste them here — one topic per line. Lines like "Week 3" start a new week; without them the topics are spread over your class days.</p>
    <textarea id="paste-text" rows="12" placeholder="Week 1&#10;Introduction to finance&#10;Financial statements&#10;Week 2&#10;Ratio analysis"></textarea>
    <div class="modal-actions"><button class="btn btn-outline" id="paste-cancel">Cancel</button><button class="btn btn-primary-sm" id="paste-go">Read topics</button></div>
  </div>
</div>
<div class="modal-backdrop" id="session-modal">
  <div class="modal">
    <h2 id="session-modal-title">Edit Session</h2>
    <form id="session-form">
      <input type="hidden" id="s-id">
      <div class="form-grid">
        <div class="field"><label>Week</label><input type="number" id="s-week" min="1" max="30" required></div>
        <div class="field"><label>Date</label><input type="date" id="s-date"></div>
        <div class="field"><label>Type</label><select id="s-type"></select></div>
        <div class="field"><label>Covered on</label><input type="date" id="s-covered-on"></div>
        <div class="field full"><label>Topic</label><input type="text" id="s-topic" placeholder="e.g. Time Value of Money — Present & Future Value"></div>
        <div class="field full"><label>Details / subtopics / reading</label><textarea id="s-details" rows="3"></textarea></div>
      </div>
      <div class="form-msg" id="s-msg"></div>
      <div class="modal-actions" style="justify-content:space-between;">
        <button type="button" class="btn btn-danger-sm" id="s-delete">Delete Session</button>
        <div class="gap-row">
          <button type="button" class="btn btn-outline" id="s-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary-sm">Save</button>
        </div>
      </div>
    </form>
  </div>
</div>

<div class="modal-backdrop" id="plan-settings-modal">
  <div class="modal">
    <h2>Plan Settings</h2>
    <div class="form-grid">
      <div class="field"><label>Semester starts (Week 1)</label><input type="date" id="ps-start"></div>
      <div class="field"><label>Total weeks</label><input type="number" id="ps-weeks" min="1" max="30"></div>
      <div class="field"><label>Mid-term week</label><input type="number" id="ps-mid" min="0" max="30"></div>
      <div class="field"><label>Final-term week</label><input type="number" id="ps-final" min="0" max="30"></div>
      <div class="field full"><label>Class days each week</label><div class="chip-row" id="ps-days"></div></div>
      <div class="field full"><label class="check-row"><input type="checkbox" id="ps-redate"> Re-calculate all session dates from the start date &amp; class days (topics and ticks are kept)</label></div>
    </div>
    <div class="form-msg" id="ps-msg"></div>
    <div class="modal-actions" style="justify-content:space-between;">
      <button type="button" class="btn btn-danger-sm" id="ps-delete">Delete Whole Plan</button>
      <div class="gap-row">
        <button type="button" class="btn btn-outline" id="ps-cancel">Cancel</button>
        <button type="button" class="btn btn-primary-sm" id="ps-save">Save</button>
      </div>
    </div>
  </div>
</div>
''')

page('attendance.html', 'Attendance', 'admin', 'attendance', 'Attendance', '', '''
    <div class="tabs">
      <button class="tab-btn active" data-tab="mark">Mark Attendance</button>
      <button class="tab-btn" data-tab="report">Report &amp; Warnings</button>
      <button class="tab-btn" data-tab="bulk">Monthly Excel Upload</button>
      <button class="tab-btn" data-tab="leave" data-feature="leave">Leave Requests <span class="chip warn hidden" id="leave-count"></span></button>
    </div>

    <!-- MARK -->
    <div id="tab-mark">
      <div class="filter-row">
        <div class="field grow"><label>Course</label><select id="mark-course"><option value="">Select a course…</option></select></div>
        <div class="field"><label>Date</label><input type="date" id="mark-date"></div>
        <div class="field"><label class="check-row"><input type="checkbox" id="mark-all-terms"> All terms</label></div>
      </div>

      <div id="mark-area" class="hidden">
        <div class="panel" id="topics-panel" style="margin-bottom:16px;">
          <h3>Topics Taught in This Lecture</h3>
          <div id="topics-body"></div>
        </div>

        <div class="toolbar">
          <div class="att-summary" id="att-summary"></div>
          <div class="toolbar-actions">
            <button class="btn btn-outline" id="btn-checkin" data-feature="checkin" title="Students type a code on their phones to mark themselves present">Live Check-in</button>
            <button class="btn btn-outline" id="btn-all-present">All Present</button>
            <button class="btn btn-outline" id="btn-all-absent">All Absent</button>
            <button class="btn btn-outline" id="btn-clear-day" title="Remove this date's attendance for this course">Clear This Day</button>
            <button class="btn btn-primary-sm" id="btn-save-attendance">Save Attendance</button>
          </div>
        </div>
        <div class="form-msg" id="mark-msg"></div>
        <div class="table-panel">
          <table class="data-table">
            <thead><tr><th>Roll No.</th><th>Name</th><th>Mark</th></tr></thead>
            <tbody id="mark-body"></tbody>
          </table>
        </div>
        <div class="save-bar"><button class="btn btn-primary-sm" id="btn-save-attendance-2">Save Attendance</button><span class="att-summary" id="att-summary-2"></span></div>
      </div>
      <div id="mark-empty" class="panel"><div class="empty-state">Select a course to load its roster.</div></div>
    </div>

    <!-- REPORT -->
    <div id="tab-report" class="hidden">
      <div class="filter-row">
        <div class="field grow"><label>Course</label><select id="report-course"><option value="">All courses (this term)</option></select></div>
        <div class="field"><label>From</label><input type="date" id="report-from"></div>
        <div class="field"><label>To</label><input type="date" id="report-to"></div>
        <div class="field"><label class="check-row"><input type="checkbox" id="report-warn-only"> Warnings only</label></div>
        <div class="field"><button class="btn btn-primary-sm" id="btn-run-report">Run Report</button></div>
        <div class="field"><button class="btn btn-outline" id="btn-export-report">Export Excel</button></div>
      </div>
      <p class="help">Percentages follow your rules in <a href="settings.html">Settings</a> (e.g. whether Leave/Excused count). Warning below <b id="threshold-label">75</b>%.</p>
      <div class="table-panel">
        <table class="data-table compact">
          <thead id="report-head"><tr><th>Roll No.</th><th>Name</th><th>Course</th><th class="c">Counted</th><th>Attendance</th><th></th></tr></thead>
          <tbody id="report-body"><tr><td colspan="11"><div class="empty-state">Run the report to see percentages and warnings.</div></td></tr></tbody>
        </table>
      </div>
    </div>

    <!-- BULK -->
    <div id="tab-bulk" class="hidden">
      <div class="panel">
        <h3>Monthly Excel Upload</h3>
        <p class="help">Download a sheet for a course and month (one column per class day — taken from your Course Plan if you have one, otherwise every day), fill each cell with one of your codes (<span id="code-legend">P, A, L, Lt, E</span> — see the Legend sheet), and upload it back. Blank cells are ignored, so you can upload part of a month and finish later. Existing marks are pre-filled in the template.</p>
        <div class="filter-row">
          <div class="field grow"><label>Course</label><select id="bulk-course"><option value="">Select a course…</option></select></div>
          <div class="field"><label>Month</label><input type="month" id="bulk-month"></div>
          <div class="field"><label class="check-row"><input type="checkbox" id="bulk-all-days"> Every day of month</label></div>
          <div class="field"><button class="btn btn-outline" id="btn-download-template">Download Template</button></div>
          <div class="field"><button class="btn btn-primary-sm" id="btn-import-bulk">Upload Filled Template</button>
            <input type="file" id="bulk-file" accept=".xlsx,.xls" class="hidden"></div>
        </div>
        <div class="form-msg" id="bulk-msg"></div>
      </div>
    </div>

    <!-- LEAVE -->
    <div id="tab-leave" class="hidden">
      <div class="filter-row">
        <div class="field"><label>Show</label><select id="leave-filter"><option value="pending">Waiting for you</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All</option></select></div>
        <div class="field grow"><label>Note to the student (optional, sent with your next decision)</label><input type="text" id="leave-note" maxlength="300" placeholder="e.g. Bring the medical certificate"></div>
      </div>
      <p class="help">Students request leave from <b>My Attendance</b> in their app. When you <b>Approve</b>, any <i>Absent</i> marks already saved in those dates become <i>Leave</i>, and on the marking screen those students are set to Leave for you. Undo only changes the request — marks already changed stay as they are.</p>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>Student</th><th>Course</th><th>Dates</th><th>Reason</th><th>Status</th><th></th></tr></thead>
          <tbody id="leave-body"><tr><td colspan="6"><div class="empty-state"><span class="loading-dot"></span></div></td></tr></tbody>
        </table>
      </div>
    </div>
''', ['qr.js', 'attendance.js'], xlsx=True, style=STATUS_STYLE, modals='''
<div class="modal-backdrop" id="checkin-modal">
  <div class="modal" style="max-width:560px;">
    <h2>Live Check-in</h2>
    <div id="ci-setup">
      <p class="help">Show a QR code and a 6-digit code on the board or projector. Students scan the QR with their phone camera (it opens the app with the code filled in), or open the app → Dashboard → <b>Class Check-in</b> and type the code. The code expires quickly, so only students in the room can use it.</p>
      <div class="field"><label>Code valid for</label>
        <select id="ci-minutes"><option value="2">2 minutes</option><option value="3" selected>3 minutes</option><option value="5">5 minutes</option><option value="10">10 minutes</option></select></div>
      <button class="btn btn-primary-sm" id="ci-start">Show Code</button>
    </div>
    <div id="ci-live" class="hidden" style="text-align:center;">
      <div class="muted small" id="ci-course"></div>
      <div class="qr-box" id="ci-qr"></div>
      <div class="small muted">Scan with the phone camera — or type the code:</div>
      <div id="ci-code" style="font-family:var(--font-mono);font-size:56px;font-weight:700;letter-spacing:10px;color:var(--ink);margin:2px 0 6px;"></div>
      <div class="mono" id="ci-timer" style="font-size:18px;"></div>
      <div style="margin:14px 0 6px;"><b id="ci-count">0</b> of <span id="ci-total">0</span> checked in</div>
      <div id="ci-names" class="small muted" style="max-height:120px;overflow:auto;"></div>
      <div class="gap-row" style="justify-content:center;margin-top:14px;">
        <button class="btn btn-outline" id="ci-new">New Code</button>
        <button class="btn btn-outline" id="ci-stop">Stop</button>
        <button class="btn btn-primary-sm" id="ci-apply">Apply to Attendance</button>
      </div>
      <p class="help" style="margin-top:10px;">Apply marks checked-in students with your default option and everyone else as absent in the grid below — check it, then press Save Attendance.</p>
    </div>
    <div class="form-msg" id="ci-msg"></div>
    <div class="modal-actions"><button class="btn btn-outline" id="ci-close">Close</button></div>
  </div>
</div>
''')

page('students.html', 'Students', 'admin', 'students', 'Students', '', '''
    <div class="toolbar">
      <div class="gap-row" style="flex:1;">
        <input type="text" class="search-input" id="search-input" placeholder="Search roll number, name, program, phone…">
        <select id="filter-course" aria-label="Filter by course"><option value="">All courses</option></select>
        <select id="filter-status" aria-label="Filter by status">
          <option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="graduated">Graduated</option>
        </select>
      </div>
      <div class="toolbar-actions">
        <button class="btn btn-outline" id="btn-export">Export Excel</button>
        <button class="btn btn-outline" id="btn-import">Import Excel</button>
        <input type="file" id="import-file" accept=".xlsx,.xls" class="hidden">
        <button class="btn btn-primary-sm" id="btn-add">+ Add Student</button>
      </div>
    </div>
    <div id="import-progress" class="form-msg info" style="display:none;"></div>
    <button class="btn btn-primary-sm hidden" id="btn-slips" style="margin:-4px 0 14px;">Download login slips (Excel)</button>
    <div class="table-panel">
      <table class="data-table">
        <thead><tr><th>Roll No.</th><th>Name</th><th>Program</th><th class="c">Sem</th><th>Section</th><th>Courses</th><th>Status</th><th>Login</th><th></th></tr></thead>
        <tbody id="table-body"><tr><td colspan="9"><div class="empty-state"><span class="loading-dot"></span> Loading students…</div></td></tr></tbody>
      </table>
    </div>
''', ['students.js'], xlsx=True, sub_id='student-count', modals='''
<div class="modal-backdrop" id="modal-backdrop">
  <div class="modal">
    <h2 id="modal-title">Add Student</h2>
    <form id="student-form">
      <input type="hidden" id="original-roll">
      <div class="form-grid">
        <div class="field"><label>Roll Number *</label><input type="text" id="f-roll" required placeholder="e.g. BSF-21-014"></div>
        <div class="field"><label>Status</label>
          <select id="f-status"><option value="active">Active</option><option value="inactive">Inactive</option><option value="graduated">Graduated</option></select></div>
        <div class="field full"><label>Full Name *</label><input type="text" id="f-name" required></div>
        <div class="field full"><label>Father's Name</label><input type="text" id="f-father"></div>
        <div class="field"><label>Email</label><input type="email" id="f-email" placeholder="personal email (optional)"></div>
        <div class="field"><label>Phone (WhatsApp)</label><input type="text" id="f-phone" placeholder="e.g. 0300 1234567"></div>
        <div class="field"><label>Program *</label><input type="text" id="f-program" required placeholder="e.g. BS Finance, BBA, MBA"></div>
        <div class="field"><label>Semester *</label><input type="number" id="f-semester" required min="1" max="12"></div>
        <div class="field"><label>Section</label><input type="text" id="f-section" placeholder="e.g. A"></div>
        <div class="field"><label>Session</label><input type="text" id="f-session" placeholder="e.g. Fall 2023–2027"></div>
        <div class="field full"><label>Enrolled Courses</label>
          <input type="text" id="f-courses" placeholder="comma-separated codes, e.g. FIN301, FIN405" list="course-codes">
          <datalist id="course-codes"></datalist>
          <div class="chip-row" id="course-chips" style="margin:8px 0 0;"></div>
        </div>
        <div class="field full"><label>Notes</label><input type="text" id="f-notes"></div>
        <div class="field full" id="password-field">
          <label>Temporary Password * <span style="font-weight:400;text-transform:none;">(student signs in with roll number + this, then chooses their own)</span></label>
          <div style="display:flex; gap:8px;">
            <input type="text" id="f-password" placeholder="temporary password, at least 6 characters" style="flex:1;">
            <button type="button" class="btn btn-outline" id="btn-generate-password" style="white-space:nowrap;">Generate</button>
          </div>
        </div>
        <div class="field full hidden" id="password-view-field">
          <label>Login</label>
          <div id="login-status" class="small" style="line-height:1.6;"></div>
          <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline" id="btn-reset-login">Give a new temporary password</button>
            <button type="button" class="btn btn-outline hidden" id="btn-send-reset">Send a reset email</button>
          </div>
          <div class="form-msg" id="password-change-msg"></div>
        </div>
      </div>
      <div class="form-msg" id="form-msg"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" id="btn-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary-sm" id="btn-save">Save Student</button>
      </div>
    </form>
  </div>
</div>
''')

page('student-profile.html', 'Student Profile', 'admin', 'students', 'Student Profile',
     '<a class="link-btn" href="students.html">&larr; Back to Students</a>', '''
    <div id="content"><div class="empty-state"><span class="loading-dot"></span> Loading student profile…</div></div>
''', ['student-profile.js'], style='''
.profile-header { display: flex; align-items: center; gap: 16px; margin-bottom: 22px; flex-wrap: wrap; }
.profile-avatar { width: 56px; height: 56px; border-radius: 50%; background: var(--gradient-gold); color: var(--ink); display: flex; align-items: center; justify-content: center; font-weight: 700; font-family: var(--font-display); font-size: 22px; flex-shrink: 0; }
.profile-name { font-size: 22px; margin-bottom: 2px; font-family: var(--font-display); color: var(--ink); }
.profile-meta { color: var(--slate); font-size: 13px; }
.section-title { font-size: 15px; margin: 26px 0 12px; padding-bottom: 8px; border-bottom: 1px solid var(--hairline); }
.info-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 10px; }
.info-item { background: var(--paper); border-radius: 8px; padding: 12px 14px; box-shadow: var(--shadow-card); }
.info-item .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--slate); margin-bottom: 4px; }
.info-item .value { font-size: 14.5px; font-weight: 500; word-break: break-word; }
''')

page('courses.html', 'Courses', 'admin', 'courses', 'Courses', '', '''
    <div class="toolbar">
      <div class="gap-row" style="flex:1;">
        <input type="text" class="search-input" id="search-input" placeholder="Search title, code, teacher, program…">
        <select id="filter-term" aria-label="Filter by term"><option value="">All terms</option></select>
      </div>
      <div class="toolbar-actions">
        <button class="btn btn-outline" id="btn-export">Export Excel</button>
        <button class="btn btn-outline" id="btn-import">Import Excel</button>
        <input type="file" id="import-file" accept=".xlsx,.xls" class="hidden">
        <button class="btn btn-primary-sm" id="btn-add">+ Add Course</button>
      </div>
    </div>
    <div id="import-progress" class="form-msg info" style="display:none;"></div>
    <div class="table-panel">
      <table class="data-table">
        <thead><tr><th>Code</th><th>Subject</th><th>Class</th><th>Term</th><th class="c">Cr. Hrs</th><th class="c">Sem</th><th>Sec</th><th class="c">Students</th><th>Plan</th><th></th></tr></thead>
        <tbody id="table-body"><tr><td colspan="10"><div class="empty-state"><span class="loading-dot"></span> Loading courses…</div></td></tr></tbody>
      </table>
    </div>
''', ['courses.js'], xlsx=True, sub_id='course-count', modals='''
<div class="modal-backdrop" id="modal-backdrop">
  <div class="modal">
    <h2 id="modal-title">Add Course</h2>
    <form id="course-form">
      <input type="hidden" id="original-code">
      <div class="form-grid">
        <div class="field"><label>Course Code *</label><input type="text" id="f-code" required placeholder="e.g. FIN301"></div>
        <div class="field"><label>Term</label><input type="text" id="f-term" placeholder="e.g. Fall 2026" list="term-list"><datalist id="term-list"></datalist></div>
        <div class="field full"><label>Subject / Title *</label><input type="text" id="f-title" required placeholder="e.g. Financial Management"></div>
        <div class="field"><label>Class / Program *</label><input type="text" id="f-class" required placeholder="e.g. BS Finance"></div>
        <div class="field"><label>Credit Hours *</label><input type="number" id="f-credits" required min="1" max="6"></div>
        <div class="field"><label>Semester *</label><input type="number" id="f-semester" required min="1" max="12"></div>
        <div class="field"><label>Section</label><input type="text" id="f-section" placeholder="e.g. A"></div>
        <div class="field full"><label>Teacher</label><input type="text" id="f-teacher" placeholder="e.g. Dr. Sanaullah"></div>
        <div class="field full"><label>Reference Books (separate with ;)</label><input type="text" id="f-books" placeholder="e.g. Brigham &amp; Houston; Ross et al."></div>
        <div class="field full"><label>Course Outline (summary or link)</label><input type="text" id="f-outline"></div>
      </div>
      <div class="form-msg" id="form-msg"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" id="btn-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary-sm" id="btn-save">Save Course</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-backdrop" id="delete-modal">
  <div class="modal">
    <h2>Delete Course</h2>
    <p id="delete-text" style="font-size:13.5px;line-height:1.6;"></p>
    <label class="check-row" style="margin:10px 0;"><input type="checkbox" id="delete-cascade" checked> Also delete this course's attendance, assignments/quizzes/exams and their marks, course plan, files list and gradebook adjustments</label>
    <p class="help">Tip: download a backup first if you might need this data later. Students stay; only the course code is removed from their enrolment.</p>
    <div class="form-msg" id="delete-msg"></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="delete-cancel">Cancel</button>
      <button type="button" class="btn btn-primary-sm" id="delete-confirm" style="background:var(--danger);">Delete</button>
    </div>
  </div>
</div>
''')

page('assignments.html', 'Assignments', 'admin', 'assignments', 'Assignments', '', gi_markup('+ New Assignment'),
     ['grade-items.js', 'assignments.js'], xlsx=True, modals=GI_MODALS)
page('quizzes-tasks.html', 'Quizzes & Tasks', 'admin', 'quizzes', 'Quizzes &amp; Tasks', '', gi_markup('+ New Quiz', [('quiz', 'Quizzes'), ('task', 'Classroom Tasks')]),
     ['grade-items.js', 'quizzes-tasks.js'], xlsx=True, modals=GI_MODALS)
page('presentations.html', 'Presentations', 'admin', 'presentations', 'Presentations', '', gi_markup('+ New Presentation Round'),
     ['grade-items.js', 'presentations.js'], xlsx=True, modals=GI_MODALS)

page('marks.html', 'Exams & Gradebook', 'admin', 'marks', 'Exams &amp; Gradebook', '', '''
    <div class="tabs">
      <button class="tab-btn active" data-tab="gradebook">Gradebook</button>
      <button class="tab-btn" data-tab="exams">Internal Exams</button>
    </div>

    <div id="tab-gradebook">
      <div class="filter-row">
        <div class="field grow"><label>Course</label><select id="gb-course"><option value="">Select a course…</option></select></div>
        <div class="field"><label>From (optional)</label><input type="date" id="gb-from"></div>
        <div class="field"><label>To (optional)</label><input type="date" id="gb-to"></div>
        <div class="field"><label class="check-row"><input type="checkbox" id="gb-inactive"> Include inactive</label></div>
        <div class="field"><button class="btn btn-primary-sm" id="btn-run-gb">Run Gradebook</button></div>
      </div>

      <div class="panel" style="margin-bottom:18px;">
        <h3>Marks for this course <span class="muted small" style="font-family:var(--font-body);font-weight:400;">— any total (e.g. 50). 0 = not charged. Categories are set up in Settings.</span></h3>
        <div class="weights-form" id="course-weights"></div>
        <div class="gap-row">
          <span class="muted small">Course total: <b id="w-sum">100</b> marks</span>
          <span class="muted small" id="w-off"></span>
          <button class="btn btn-outline" id="btn-save-weights">Save for this Course</button>
          <button class="btn btn-outline" id="btn-default-weights">Use the default marks</button>
          <a class="link-btn small" href="settings.html#grading">Categories &amp; grading rules →</a>
          <span class="form-msg" id="weights-msg" style="display:inline-block;margin:0;"></span>
        </div>
      </div>

      <div class="print-only" id="gb-print-head"></div>
      <div id="gb-summary" class="hidden" style="margin-bottom:18px;">
        <div class="panel-grid">
          <div class="panel"><h3>Class Summary</h3><div class="kpi-inline" id="gb-kpis"></div></div>
          <div class="panel"><h3>Grade Distribution</h3><div id="gb-dist"></div></div>
        </div>
      </div>

      <div class="toolbar no-print">
        <div class="gap-row"><label class="check-row small"><input type="checkbox" id="gb-pct"> Show categories as %</label>
          <span class="muted small" id="gb-note">Bonus / Negative are marks — type them in the table. ✎ sets a student's category marks by hand.</span></div>
        <div class="toolbar-actions">
          <button class="btn btn-outline" id="btn-export-gb">Export Excel</button>
          <button class="btn btn-outline" id="btn-print-gb">Print</button>
        </div>
      </div>
      <div class="table-panel table-scroll">
        <table class="data-table compact">
          <thead id="gb-head"><tr><th>Roll No.</th><th>Name</th><th class="r">Total</th><th>Grade</th></tr></thead>
          <tbody id="gb-body"><tr><td colspan="14"><div class="empty-state">Select a course and click "Run Gradebook".</div></td></tr></tbody>
        </table>
      </div>
      <div class="brand-print" id="gb-print-sign"></div>
    </div>

    <div id="tab-exams" class="hidden">
''' + gi_markup('+ New Internal Exam') + '''
    </div>
''', ['grade-items.js', 'marks.js'], xlsx=True, modals=GI_MODALS + '''
<div class="modal-backdrop" id="ov-modal">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="ov-title" style="max-width:520px;">
    <h2 id="ov-title">Set marks by hand</h2>
    <p class="help" id="ov-sub"></p>
    <div class="table-scroll"><table class="data-table compact"><thead><tr><th>Category</th><th class="r">Calculated</th><th class="r">Your marks</th></tr></thead><tbody id="ov-body"></tbody></table></div>
    <p class="muted small" style="margin-top:8px;">Leave a box empty to use the calculated marks. Your marks replace the calculation for this student only, and are shown with ✎.</p>
    <div class="form-msg" id="ov-msg"></div>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="ov-clear" style="margin-right:auto;">Clear all</button><button type="button" class="btn btn-outline" id="ov-cancel">Cancel</button><button type="button" class="btn btn-primary-sm" id="ov-save">Save</button></div>
  </div>
</div>
''', style='''
.adj-input { width: 62px; padding: 5px 7px; border: 1px solid var(--hairline); border-radius: 6px; font-family: var(--font-mono); font-size: 12.5px; text-align: right; }
tr.fail td { background: rgba(181,72,77,0.05); }
''')

page('announcements.html', 'Announcements', 'admin', 'announcements', 'Announcements', '', '''
    <div class="panel" style="margin-bottom:22px;">
      <h3>Post a New Announcement</h3>
      <form id="announce-form">
        <div class="form-grid">
          <div class="field full"><label>Title *</label><input type="text" id="f-title" required></div>
          <div class="field full"><label>Message *</label><textarea id="f-body" rows="3" required placeholder="Students see this on their dashboard."></textarea></div>
          <div class="field"><label>Audience</label><select id="f-target"><option value="all">All students (every course)</option></select></div>
        </div>
        <div class="form-msg" id="form-msg"></div>
        <div class="gap-row">
          <button type="submit" class="btn btn-primary-sm" id="btn-save">Post Announcement</button>
          <label class="check-row"><input type="checkbox" id="f-wa"> Also open WhatsApp to forward it to my class group</label>
        </div>
      </form>
    </div>
    <div class="table-panel">
      <table class="data-table">
        <thead><tr><th>Title</th><th>Message</th><th>Audience</th><th>Posted</th><th></th></tr></thead>
        <tbody id="table-body"><tr><td colspan="5"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
      </table>
    </div>
''', ['announcements.js'], sub_id='item-count')

page('course-content.html', 'Course Content', 'admin', 'content', 'Course Content', '', '''
    <div class="tabs">
      <button class="tab-btn active" data-tab="files">Lecture Notes &amp; Files</button>
      <button class="tab-btn" data-tab="ebooks">Ebook Library</button>
    </div>

    <div id="tab-files">
      <div class="panel" style="margin-bottom:22px;">
        <h3>Add Course Material</h3>
        <div class="seg" id="file-mode"><button type="button" class="active" data-mode="upload">Upload a PDF / file</button><button type="button" data-mode="link">Paste a link</button></div>
        <div class="form-grid">
          <div class="field"><label>Course *</label><select id="upload-course"></select></div>
          <div class="field"><label>Category</label>
            <select id="upload-category"></select></div>
          <div class="field full" id="upload-file-wrap">
            <div class="drop-zone" id="drop-zone"><b>Choose a file</b> or drag it here — PDF, Word, PowerPoint, Excel or image, up to 10 MB<br><span class="small" id="drop-name"></span></div>
            <input type="file" id="upload-file" class="hidden" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.zip,.txt">
          </div>
          <div class="field full"><label>Name students will see *</label><input type="text" id="upload-filename" placeholder="e.g. Week 3 - Time Value of Money"></div>
          <div class="field full hidden" id="upload-link-wrap"><label>Link *</label><input type="text" id="upload-link" placeholder="https://drive.google.com/file/d/...  (Drive, YouTube or any https link)"></div>
        </div>
        <div class="gap-row"><button class="btn btn-primary-sm" id="btn-upload">Upload</button><div style="flex:1;min-width:120px;" class="hidden" id="upload-progress"></div></div>
        <div class="form-msg" id="upload-msg"></div>
        <p class="help" style="margin-top:12px;">Uploaded files are kept inside the app (free) and open in a built-in reader on any phone. Space used: <b id="storage-used">…</b>. For files over 10 MB, use a Google Drive link (Share → Anyone with the link → Copy link).</p>
      </div>
      <div class="toolbar"><select id="filter-course" aria-label="Filter by course"><option value="">All courses</option></select></div>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>File</th><th>Course</th><th>Category</th><th>Added</th><th></th></tr></thead>
          <tbody id="files-body"><tr><td colspan="5"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
        </table>
      </div>
    </div>

    <div id="tab-ebooks" class="hidden">
      <div class="panel" style="margin-bottom:22px;">
        <h3>Add Ebook</h3>
        <p class="help">Upload a PDF up to 10 MB, or paste a Google Drive link for bigger books (Share → Anyone with the link).</p>
        <div class="form-grid">
          <div class="field full"><label>Title *</label><input type="text" id="ebook-title"></div>
          <div class="field"><label>Author</label><input type="text" id="ebook-author"></div>
          <div class="field"><label>Subject *</label><input type="text" id="ebook-subject" placeholder="e.g. Corporate Finance"></div>
          <div class="field"><label>PDF file (or use a link)</label><input type="file" id="ebook-file" accept=".pdf"></div>
          <div class="field full"><label>…or Link</label><input type="text" id="ebook-link" placeholder="https://drive.google.com/file/d/..."></div>
        </div>
        <button class="btn btn-primary-sm" id="btn-ebook-upload">Add Ebook</button>
        <div class="form-msg" id="ebook-msg"></div>
      </div>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>Title</th><th>Author</th><th>Subject</th><th></th></tr></thead>
          <tbody id="ebooks-body"><tr><td colspan="4"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
        </table>
      </div>
    </div>
''', ['files.js', 'course-content.js'], sub_id='item-count')

page('reports.html', 'Reports', 'admin', 'reports', 'Reports', 'Pick a report, set filters, preview it — then download Excel or print / save as PDF', '''
    <div class="report-types" id="report-types"></div>

    <div class="panel no-print" id="report-filters">
      <div class="filter-row" style="margin-bottom:6px;">
        <div class="field" data-f="term"><label>Term</label><select id="r-term"><option value="">All terms</option></select></div>
        <div class="field grow" data-f="course"><label>Course</label><select id="r-course"></select></div>
        <div class="field grow" data-f="student"><label>Student</label><input type="text" id="r-student" list="r-student-list" placeholder="Type roll number or name"><datalist id="r-student-list"></datalist></div>
        <div class="field" data-f="itemtype"><label>Assessment type</label>
          <select id="r-itemtype"><option value="">All types</option><option value="quiz">Quizzes</option><option value="assignment">Assignments</option><option value="presentation">Presentations</option><option value="task">Tasks</option><option value="exam">Internal Exams</option></select></div>
        <div class="field" data-f="from"><label>From</label><input type="date" id="r-from"></div>
        <div class="field" data-f="to"><label>To</label><input type="date" id="r-to"></div>
        <div class="field" data-f="inactive"><label class="check-row"><input type="checkbox" id="r-inactive"> Include inactive students</label></div>
      </div>
      <div class="gap-row">
        <button class="btn btn-primary-sm" id="btn-generate">Generate Report</button>
        <span class="muted small" id="r-hint"></span>
      </div>
      <div class="form-msg" id="report-msg"></div>
    </div>

    <div class="report-output hidden" id="report-output">
      <div class="report-head">
        <div><h2 id="out-title"></h2><div class="sub" id="out-sub"></div></div>
        <div class="gap-row no-print">
          <button class="btn btn-outline" id="btn-out-excel">Download Excel</button>
          <button class="btn btn-outline" id="btn-out-csv">CSV</button>
          <button class="btn btn-primary-sm" id="btn-out-print">Print / Save PDF</button>
        </div>
      </div>
      <div class="print-only" id="out-print-head"></div>
      <div id="out-body"></div>
    </div>
''', ['reports.js'], xlsx=True)

page('backup.html', 'Backup', 'admin', 'backup', 'Backup &amp; Restore', 'Full snapshot of your data — JSON or Excel', '''
    <div class="panel" style="margin-bottom:20px;">
      <h3>Download Complete Backup</h3>
      <p class="help">Exports every collection — students, courses, attendance, course plans, assignments/quizzes/tasks/presentations/exams and marks, gradebook adjustments, announcements, file/ebook links and your settings — into one file. Keep it somewhere safe (Google Drive, USB). <b>It contains student passwords — keep it private.</b></p>
      <div class="gap-row">
        <button class="btn btn-primary-sm" id="btn-backup">Download Backup (.json)</button>
        <label class="check-row"><input type="checkbox" id="backup-files"> Include uploaded PDFs/files in the .json backup (bigger file)</label>
        <button class="btn btn-primary-sm" id="btn-backup-excel">Download Backup (Excel)</button>
      </div>
      <div class="form-msg" id="backup-msg"></div>
      <p class="help" style="margin-top:10px;" id="last-backup"></p>
    </div>

    <div class="panel" style="margin-bottom:20px;">
      <h3>Restore from Backup</h3>
      <p class="help"><b>Restoring merges the backup into your current data</b> — records with the same ID are overwritten with the backup's version; nothing else is deleted. Accepts a .json or .xlsx backup from the buttons above.</p>
      <input type="file" id="restore-file" aria-label="Backup file to restore" accept=".json,.xlsx,.xls" style="margin-bottom:12px;"><br>
      <button class="btn btn-outline" id="btn-restore">Restore from File</button>
      <div id="restore-progress" class="hidden" style="margin-top:12px;"></div>
      <div class="form-msg" id="restore-msg"></div>
    </div>

    <div class="panel" style="margin-bottom:20px;">
      <h3>Blank Excel Template</h3>
      <p class="help">Headers only, one tab per collection — useful to see the exact layout.</p>
      <button class="btn btn-outline" id="btn-blank-template">Download Blank Template (Excel)</button>
    </div>

    <div class="panel" style="border-top:3px solid var(--danger);">
      <h3 style="color:var(--danger);">Danger Zone — Reset All Data</h3>
      <p class="help">Permanently deletes every record in every collection (your settings, question bank, change history and admin login are kept). <b>This cannot be undone</b> — download a backup first. Student login accounts in Firebase Authentication are not removed (browser-only limitation); they simply become unused.</p>
      <button class="btn btn-primary-sm" id="btn-reset" style="background:var(--danger);">Reset All Data</button>
      <div class="form-msg" id="reset-msg"></div>
    </div>
''', ['backup.js'], xlsx=True)

page('settings.html', 'Settings', 'admin', 'settings', 'Settings', 'Your rules — the whole app (gradebook, reports, warnings, student views) follows them', '''
    <div class="panel settings-section" id="general">
      <h3>General</h3>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
        <div class="field"><label>Your name (on reports)</label><input type="text" id="s-teacher"></div>
        <div class="field"><label>Department</label><input type="text" id="s-department" placeholder="e.g. Department of Business Administration"></div>
        <div class="field"><label>Institution</label><input type="text" id="s-institution" placeholder="e.g. Kohat University of Science &amp; Technology"></div>
        <div class="field"><label>Active term</label><input type="text" id="s-term" list="s-term-list" placeholder="e.g. Fall 2026"><datalist id="s-term-list"></datalist></div>
        <div class="field"><label>Your designation (under your signature)</label><input type="text" id="s-designation" placeholder="e.g. Assistant Professor"></div>
        <div class="field"><label>Second signature (optional)</label><input type="text" id="s-signature2" placeholder="e.g. Head of Department"></div>
      </div>
      <div class="logo-row">
        <div class="logo-preview" id="s-logo-preview" aria-live="polite"><span class="muted small">No logo</span></div>
        <div>
          <label class="btn btn-outline" for="s-logo-file" style="cursor:pointer;">Upload university logo</label>
          <input type="file" id="s-logo-file" accept="image/png,image/jpeg,image/webp" class="visually-hidden">
          <button type="button" class="btn btn-outline hidden" id="s-logo-remove">Remove logo</button>
          <p class="help" style="margin:6px 0 0;">Printed at the top of reports, result cards, course plans, the gradebook, course files and certificates. PNG or JPG; it is resized automatically.</p>
        </div>
      </div>
      <p class="help">Active term: dashboards, attendance and course pickers show only courses of this term (courses with no term are always shown). Leave blank to show everything.</p>
    </div>

    <div class="panel settings-section" id="features">
      <h3>Features &amp; Control</h3>
      <p class="help">Switch any part of the app on or off. A switched-off part disappears from menus and dashboards (yours and your students'), its pages say it is switched off, and the security rules refuse student actions for it. Nothing is deleted — switch it back on and everything is there again. Students see a change within about 10 minutes (or when they reopen the app).</p>
      <div class="switch-grid" id="feature-switches"></div>
      <div class="gap-row" style="margin-top:10px;"><button type="button" class="link-btn small" id="features-all-on">Switch everything on</button></div>
    </div>

    <div class="panel settings-section" id="attendance">
      <h3>Attendance Options</h3>
      <p class="help">These are the buttons you see when marking attendance. <b>Untick</b> an option to hide it (records already marked with it are kept and still counted). <b>Add</b> your own (e.g. "Medical", "Official Duty"). <b>Counts as</b> decides how it affects attendance %: "Not counted" removes that class from the total, "Half" counts half a class. <b>Code</b> is what you type in the monthly Excel sheet. The <b>Default</b> option is pre-selected for every student when you open a class.</p>
      <div class="table-panel table-scroll" style="margin-bottom:10px;">
        <table class="data-table compact status-table">
          <thead><tr><th>On</th><th>Name</th><th>Code</th><th>Counts as</th><th>Colour</th><th class="c">Default</th><th>Order</th><th></th></tr></thead>
          <tbody id="status-body"></tbody>
        </table>
      </div>
      <button class="btn btn-outline" id="btn-add-status">+ Add an attendance option</button>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-top:16px;">
        <div class="field"><label>Warning below (%)</label><input type="number" id="s-threshold" min="0" max="100"></div>
        <div class="field"><label>Attendance marks in gradebook</label>
          <select id="s-att-scoring"><option value="proportional">Proportional (attendance % = score %)</option><option value="bands">Bands (fixed score per range)</option></select></div>
      </div>
      <div id="bands-wrap" class="hidden">
        <p class="help">Bands: if attendance is at least <i>Min %</i>, the attendance component scores <i>Score %</i> of its weight. Highest matching band wins.</p>
        <div class="table-scroll"><table class="data-table compact scale-table" style="max-width:420px;"><thead><tr><th>Min attendance %</th><th>Score %</th><th></th></tr></thead><tbody id="bands-body"></tbody></table></div>
        <button class="btn btn-outline" id="btn-add-band" style="margin-top:8px;">+ Add band</button>
      </div>
    </div>

    <div class="panel settings-section" id="grading">
      <h3>Gradebook Rules</h3>
      <p class="help"><b>Marks for each category.</b> These are marks, not percentages, and they do not have to add up to 100.
        Example: Attendance 10 + Assignments 10 + Presentations 5 + Mid-term 25 = every course total is out of <b>50</b>.
        Untick <b>Count</b> for a category that is not in your hands yet (e.g. <i>External exam — 50</i>): it stays listed but is left out of the total.
        Add your own categories (Mid-term, Sessional, Class participation, Lab, Project…) and, on each quiz, assignment or exam, choose which category it <b>counts in</b>.
        Each course can use different marks on the Gradebook page.</p>
      <div class="table-scroll"><table class="data-table compact cat-table"><thead><tr><th class="c">Count</th><th>Category</th><th class="r">Marks</th><th class="r" title="Drop each student's lowest N in this category">Drop lowest</th><th></th><th></th></tr></thead><tbody id="cat-body"></tbody></table></div>
      <div class="gap-row" style="margin:10px 0 16px;">
        <button class="btn btn-outline" id="btn-add-cat">+ Add category</button>
        <span class="muted small">Course total: <b id="dw-sum">100</b> marks</span>
        <button class="btn btn-outline" id="btn-apply-weights-all">Use these marks for ALL courses</button></div>

      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));">
        <div class="field"><label for="s-missing">Category with nothing marked yet</label>
          <select id="s-missing"><option value="zero">Count as 0 marks (total = marks so far out of the full total)</option><option value="rescale">Leave it out until something is marked (total = % of what is marked so far)</option></select></div>
        <div class="field"><label for="s-blank">A student's blank mark on an assessment</label>
          <select id="s-blank"><option value="ignore">Leave out (not graded yet)</option><option value="zero">0 marks once the due date has passed</option><option value="zeroAlways">Always 0 marks (blank = not done)</option></select></div>
        <div class="field"><label for="s-aggregation">Combine several items in one category by</label>
          <select id="s-aggregation"><option value="average">Average of percentages (each item equal)</option><option value="sum">Total marks (bigger items count more)</option></select></div>
        <div class="field"><label for="s-gb-view">Gradebook shows</label>
          <select id="s-gb-view"><option value="marks">Marks (e.g. Assignments 7.5 / 10, Total 38 / 50)</option><option value="percent">Percentages for each category</option></select></div>
        <div class="field"><label for="s-pass">Pass mark (% of the course total)</label><input type="number" id="s-pass" min="0" max="100"></div>
        <div class="field"><label for="s-decimals">Decimal places</label><select id="s-decimals"><option value="0">0</option><option value="1">1</option><option value="2">2</option></select></div>
        <div class="field"><label for="s-show-standing">Students can see their running total &amp; grade</label>
          <select id="s-show-standing"><option value="false">No — only individual marks</option><option value="true">Yes — show standing on their Marks page</option></select></div>
      </div>

      <h3 style="margin-top:8px;">Grading Scale</h3>
      <p class="help">Minimum percentage for each letter grade and its grade points (used for GPA on transcripts).</p>
      <div class="table-scroll"><table class="data-table compact scale-table" style="max-width:480px;"><thead><tr><th>Min %</th><th>Grade</th><th>Grade Points</th><th></th></tr></thead><tbody id="scale-body"></tbody></table></div>
      <button class="btn btn-outline" id="btn-add-grade" style="margin-top:8px;">+ Add grade</button>
    </div>

    <div class="panel settings-section" id="whatsapp">
      <h3>WhatsApp Messages</h3>
      <p class="help">WhatsApp buttons open a ready-to-send message (free — nothing is sent automatically). Placeholders: {name} {roll} {course} {pct} {threshold} {marks} (e.g. 38 / 50) {total} (%) {grade} {teacher}</p>
      <div class="form-grid">
        <div class="field"><label>Country code</label><input type="text" id="s-cc"></div>
        <div class="field"></div>
        <div class="field full"><label>Attendance warning message</label><textarea id="s-wa-att" rows="3"></textarea></div>
        <div class="field full"><label>Result / standing message</label><textarea id="s-wa-result" rows="3"></textarea></div>
      </div>
    </div>

    <div class="panel settings-section" id="lists">
      <h3>Your Lists</h3>
      <p class="help">Choices offered in drop-downs around the app — one per line. Changing a list never changes records you already saved.</p>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
        <div class="field"><label>Internal exam names</label><textarea id="l-exams" rows="6"></textarea></div>
        <div class="field"><label>Course file categories</label><textarea id="l-cats" rows="6"></textarea></div>
        <div class="field"><label>Presentation statuses</label><textarea id="l-pres" rows="6"></textarea></div>
      </div>
    </div>

    <div class="panel settings-section" id="quiz-defaults">
      <h3>Online Quiz Defaults</h3>
      <p class="help">Starting values for each new online quiz — every quiz can still be changed on its own Settings tab.</p>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));">
        <div class="field"><label>Time limit (minutes)</label><input type="number" id="qz-duration" min="1" max="600"></div>
        <div class="field"><label>Negative marking (fraction per wrong answer)</label><input type="number" id="qz-negative" min="0" max="1" step="0.05"></div>
        <div class="field"><label>Shuffle questions</label><select id="qz-shuffle-q"><option value="true">Yes</option><option value="false">No</option></select></div>
        <div class="field"><label>Shuffle options</label><select id="qz-shuffle-o"><option value="true">Yes</option><option value="false">No</option></select></div>
        <div class="field"><label>Show correct answers with results</label><select id="qz-show"><option value="true">Yes</option><option value="false">No — score only</option></select></div>
      </div>
    </div>

    <div class="panel settings-section" id="plan-defaults">
      <h3>Course Plan Defaults</h3>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));">
        <div class="field"><label>Weeks</label><input type="number" id="s-weeks" min="1" max="30"></div>
        <div class="field"><label>Mid-term week</label><input type="number" id="s-mid" min="0" max="30"></div>
        <div class="field"><label>Final week</label><input type="number" id="s-final" min="0" max="30"></div>
      </div>
      <div class="field"><label>Usual class days</label><div class="chip-row" id="s-days"></div></div>
    </div>

    <div class="save-bar">
      <button class="btn btn-primary-sm" id="btn-save-settings">Save Settings</button>
      <button class="btn btn-outline" id="btn-reset-defaults">Restore Defaults</button>
      <span class="form-msg" id="settings-msg" style="margin:0;"></span>
    </div>

    <div class="panel settings-section" id="maintenance" style="margin-top:22px;border-top:3px solid var(--brass);">
      <h3>Maintenance</h3>
      <div id="members-box" style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid var(--line);"><div class="empty-state"><span class="loading-dot"></span></div></div>
      <div id="pw-box" style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid var(--line);"></div>
      <div id="migration-box"><div class="empty-state"><span class="loading-dot"></span></div></div>
    </div>
''', ['settings.js'])

# ===========================================================================
# STUDENT PAGES
# ===========================================================================

page('student-dashboard.html', 'My Dashboard', 'student', 'dashboard', 'My Dashboard', '', '''
    <div id="quiz-banner" data-feature="onlineQuizzes"></div>
    <div id="feedback-banner" data-feature="feedback"></div>
    <div id="next-class" data-feature="timetable"></div>
    <div class="panel" id="checkin-panel" data-feature="checkin" style="margin-bottom:20px;">
      <h3>Class Check-in</h3>
      <div class="filter-row" style="margin-bottom:0;">
        <div class="field grow"><label>Course</label><select id="ci-course-sel"></select></div>
        <div class="field"><label>Code on the board</label><input type="text" id="ci-code-in" inputmode="numeric" maxlength="6" placeholder="6 digits" style="font-family:var(--font-mono);font-size:18px;letter-spacing:3px;"></div>
        <div class="field"><button class="btn btn-primary-sm" id="ci-submit">Check in</button></div>
      </div>
      <div class="form-msg" id="ci-result"></div>
    </div>
    <div class="stat-grid">
      <div class="stat-card"><div class="stat-label">Roll Number</div><div class="stat-value mono" id="stat-roll" style="font-size:20px;">—</div></div>
      <div class="stat-card"><div class="stat-label">Overall Attendance</div><div class="stat-value" id="stat-attendance">—</div></div>
      <div class="stat-card"><div class="stat-label">Program / Semester</div><div class="stat-value" style="font-size:16px;" id="stat-program">—</div></div>
      <div class="stat-card"><div class="stat-label">Section</div><div class="stat-value" id="stat-section">—</div></div>
    </div>
    <div class="panel" style="margin-bottom:20px;">
      <h3>My Courses — Progress &amp; Attendance</h3>
      <div id="courses-list" class="progress-list"><div class="empty-state"><span class="loading-dot"></span></div></div>
    </div>
    <div class="panel-grid">
      <div class="panel" data-feature="announcements"><h3>Recent Announcements</h3><div id="announcements-list"><div class="empty-state">Nothing posted yet.</div></div></div>
      <div class="panel"><h3>My Upcoming Deadlines</h3><div id="tasks-list"><div class="empty-state">Nothing due right now.</div></div></div>
    </div>
''', ['student-dashboard.js'])

page('student-course-plan.html', 'Course Progress', 'student', 'plan', 'Course Progress', 'What has been taught so far, and what is coming next', '''
    <div class="chip-row" id="course-chips"></div>
    <div id="plan-area"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></div>
''', ['student-course-plan.js'])

page('student-attendance.html', 'My Attendance', 'student', 'attendance', 'My Attendance', '', '''
    <div class="stat-grid" id="course-stats"></div>
    <div class="panel-grid" style="margin-bottom:20px;" data-feature="leave">
      <div class="panel">
        <h3>Request Leave</h3>
        <div class="filter-row" style="margin-bottom:8px;">
          <div class="field grow"><label>Course</label><select id="lv-course"><option value="">All my courses</option></select></div>
          <div class="field"><label>From</label><input type="date" id="lv-from"></div>
          <div class="field"><label>To</label><input type="date" id="lv-to"></div>
        </div>
        <div class="field"><label>Reason</label><textarea id="lv-reason" rows="2" maxlength="600" placeholder="e.g. Medical — fever, certificate attached in WhatsApp"></textarea></div>
        <button class="btn btn-primary-sm" id="lv-send">Send Request</button>
        <div class="form-msg" id="lv-msg"></div>
      </div>
      <div class="panel">
        <h3>My Leave Requests</h3>
        <div id="lv-list"><div class="empty-state">No requests yet.</div></div>
      </div>
    </div>
    <div class="toolbar"><h3 style="font-size:15px;">Day-by-Day Log</h3><select id="log-course" aria-label="Course for the day-by-day log"><option value="">All courses</option></select></div>
    <div class="table-panel">
      <table class="data-table">
        <thead><tr><th>Date</th><th>Course</th><th>Status</th></tr></thead>
        <tbody id="log-body"><tr><td colspan="3"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
      </table>
    </div>
''', ['student-attendance.js'])

page('student-marks.html', 'My Marks', 'student', 'marks', 'Marks &amp; Result', '', '''
    <div id="standing" class="hidden" style="margin-bottom:20px;"></div>
    <div class="table-panel">
      <table class="data-table">
        <thead><tr><th>Title</th><th>Type</th><th>Course</th><th>Date</th><th class="r">Marks</th><th>Remarks</th></tr></thead>
        <tbody id="table-body"><tr><td colspan="6"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
      </table>
    </div>
''', ['student-marks.js'], sub_id='item-count')

page('student-assignments.html', 'My Assignments', 'student', 'assignments', 'My Assignments', '', '''
    <div id="list"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></div>
''', ['student-assignments.js'], sub_id='item-count')

page('student-presentations.html', 'My Presentations', 'student', 'presentations', 'My Presentations', '', '''
    <div id="list"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></div>
''', ['student-presentations.js'], sub_id='item-count')

page('student-course-content.html', 'Course Content', 'student', 'content', 'Course Content', '', '''
    <div class="tabs">
      <button class="tab-btn active" data-tab="files">My Course Files</button>
      <button class="tab-btn" data-tab="ebooks">Ebook Library</button>
    </div>
    <div id="tab-files">
      <div class="toolbar"><input type="text" class="search-input" id="file-search" placeholder="Search files…"></div>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>File</th><th>Course</th><th>Category</th><th>Added</th></tr></thead>
          <tbody id="files-body"><tr><td colspan="4"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
        </table>
      </div>
    </div>
    <div id="tab-ebooks" class="hidden">
      <div class="toolbar"><input type="text" class="search-input" id="ebook-search" placeholder="Search title, author, subject…"></div>
      <div class="table-panel">
        <table class="data-table">
          <thead><tr><th>Title</th><th>Author</th><th>Subject</th></tr></thead>
          <tbody id="ebooks-body"><tr><td colspan="3"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
        </table>
      </div>
    </div>
''', ['files.js', 'student-course-content.js'], sub_id='item-count')

page('student-announcements.html', 'Announcements', 'student', 'announcements', 'Announcements', '', '''
    <div class="panel"><div id="list"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></div></div>
''', ['student-announcements.js'], sub_id='item-count')

page('student-account.html', 'My Account', 'student', 'account', 'My Account', '', '''
    <div class="banner danger hidden" id="first-banner"><span><b>Choose your own password to continue.</b> Your lecturer gave you a temporary password: type it below as the current password, then choose a new one that only you know.</span></div>
    <div class="panel-grid">
      <div class="panel">
        <h3>My Details</h3>
        <div id="details"><div class="empty-state"><span class="loading-dot"></span></div></div>
        <p class="help" style="margin-top:12px;">Something wrong? Ask your lecturer to correct it.</p>
      </div>
      <div class="panel">
        <h3>Change My Password</h3>
        <form id="pw-form">
          <div class="field"><label id="pw-current-label">Current password</label><input type="password" id="pw-current" autocomplete="current-password" required></div>
          <div class="field"><label>New password (min. 6 characters)</label><input type="password" id="pw-new" autocomplete="new-password" required minlength="6"></div>
          <div class="field"><label>Repeat new password</label><input type="password" id="pw-new2" autocomplete="new-password" required minlength="6"></div>
          <button type="submit" class="btn btn-primary-sm" id="pw-save">Change Password</button>
          <div class="form-msg" id="pw-msg"></div>
        </form>
        <p class="help" style="margin-top:12px;">Your password is private: your lecturer cannot see it. If you forget it, use your recovery email (below) or ask your lecturer for a temporary one.</p>
      </div>
      <div class="panel">
        <h3>Recovery Email</h3>
        <div id="em-status"></div>
        <form id="em-form">
          <p class="help" style="margin-top:0;">Link your own email (university or Gmail) so you can reset a forgotten password yourself. After you confirm it, you sign in with this email instead of your roll number.</p>
          <div class="field"><label>Your email</label><input type="email" id="em-email" autocomplete="email" required></div>
          <div class="field"><label>Your current password</label><input type="password" id="em-password" autocomplete="current-password" required></div>
          <button type="submit" class="btn btn-primary-sm" id="em-save">Send confirmation email</button>
          <div class="form-msg" id="em-msg"></div>
        </form>
      </div>
    </div>
''', ['student-account.js'])

exec(open(os.path.join(HERE, 'gen_v3.py')).read())
exec(open(os.path.join(HERE, 'gen_v4.py')).read())
exec(open(os.path.join(HERE, 'gen_v5.py')).read())
print('pages generated')
