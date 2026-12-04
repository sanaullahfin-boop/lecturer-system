// ==========================================================================
// MOBILE NAVIGATION — adds a hamburger button + slide-in sidebar on phones.
// Included on every page that has a .sidebar; does nothing on pages that
// don't (like the login page), so it's safe to include everywhere.
// ==========================================================================

(function () {
  function init() {
    const sidebar = document.querySelector('.sidebar');
    const topbar = document.querySelector('.topbar');
    if (!sidebar || !topbar) return;

    const overlay = document.createElement('div');
    overlay.className = 'mobile-nav-overlay';
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.className = 'mobile-menu-btn';
    btn.setAttribute('aria-label', 'Open menu');
    btn.innerHTML = '&#9776;'; // hamburger icon (☰)
    topbar.insertBefore(btn, topbar.firstChild);

    function openMenu() {
      sidebar.classList.add('mobile-open');
      overlay.classList.add('open');
    }
    function closeMenu() {
      sidebar.classList.remove('mobile-open');
      overlay.classList.remove('open');
    }

    btn.addEventListener('click', openMenu);
    overlay.addEventListener('click', closeMenu);
    // Close the menu automatically once a link is tapped, so it doesn't
    // stay open covering the page you just navigated to.
    sidebar.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => btn.setAttribute('aria-expanded', 'true'));
    overlay.addEventListener('click', () => btn.setAttribute('aria-expanded', 'false'));

    // v5.0: students get a bottom bar with the 5 most-used pages on phones
    if (sidebar.dataset.role === 'student') addPhoneBar(sidebar.dataset.active);
  }

  const ICONS = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    att: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M8 15l2.5 2.5L16 13"/>',
    marks: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
    content: '<path d="M4 4h6l2 2h8v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>'
  };
  function addPhoneBar(active) {
    const items = [['dashboard', 'student-dashboard.html', 'Home', 'home'], ['attendance', 'student-attendance.html', 'Attendance', 'att'],
      ['marks', 'student-marks.html', 'Marks', 'marks'], ['quizzes', 'student-quizzes.html', 'Quizzes', 'quiz'], ['content', 'student-course-content.html', 'Content', 'content']];
    const bar = document.createElement('nav');
    bar.className = 'phone-bar';
    bar.dataset.feature = 'phoneBar';
    bar.setAttribute('aria-label', 'Quick menu');
    bar.innerHTML = items.map(([key, href, label, icon]) => `<a href="${href}"${key === active ? ' class="active" aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[icon]}</svg>${label}</a>`).join('');
    document.body.appendChild(bar);
    document.body.classList.add('has-phone-bar');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
