# v4 pages (exec'd at the end of gen.py)
page('history.html', 'Change History', 'admin', 'history', 'Change History', 'Who changed what, and when — and any app errors', """
    <div class="tabs">
      <button class="tab-btn active" data-tab="changes">Changes</button>
      <button class="tab-btn" data-tab="errors">App Errors <span class="chip warn hidden" id="err-count"></span></button>
    </div>
    <div id="tab-changes">
    <div class="filter-row">
      <div class="field grow"><label>Search</label><input type="search" id="hs-search" placeholder="Roll number, course, action…"></div>
      <div class="field"><label>Type</label><select id="hs-type"><option value="">Everything</option></select></div>
      <div class="field"><label>Show</label><select id="hs-limit"><option value="100">Last 100</option><option value="300" selected>Last 300</option><option value="1000">Last 1000</option></select></div>
      <div class="field"><button class="btn btn-outline" id="hs-export">Export Excel</button></div>
    </div>
    <p class="help">Every change you make is recorded here automatically, so you can check what a mark or attendance was before it was changed. Entries cannot be edited. Each entry is a tiny record; you can clear old entries to save space.</p>
    <div class="table-panel">
      <table class="data-table compact">
        <thead><tr><th>When</th><th>What</th><th>Details</th><th>Page</th></tr></thead>
        <tbody id="hs-body"><tr><td colspan="4"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
      </table>
    </div>
    <div class="gap-row" style="margin-top:14px;justify-content:flex-end;">
      <button class="btn btn-outline" id="hs-clear" style="border-color:var(--danger);color:var(--danger);">Delete entries older than 1 year</button>
    </div>
    </div>
    <div id="tab-errors" class="hidden">
      <p class="help">When something goes wrong in the app on any computer or phone (yours or a student's), a short note is saved here automatically: the page, the error message, the app version and the type of device. No names or marks are recorded. If the same error appears again and again, send me a screenshot of it.</p>
      <div class="table-panel">
        <table class="data-table compact">
          <thead><tr><th>When</th><th>Page</th><th>Error</th><th>Who / device</th></tr></thead>
          <tbody id="err-body"><tr><td colspan="4"><div class="empty-state"><span class="loading-dot"></span> Loading…</div></td></tr></tbody>
        </table>
      </div>
      <div class="gap-row" style="margin-top:14px;justify-content:flex-end;">
        <button class="btn btn-outline" id="err-clear">Clear all error notes</button>
      </div>
    </div>
""", ['history.js'], xlsx=True)
