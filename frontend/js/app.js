/* app.js — shared UI: navbar, footer, toast, confirm dialog, role guard.
   Include on every page AFTER data.js and storage.js. */
const Pages = {};                       // page renderers register here: Pages.name = () => {...}
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const App = (() => {
  const LINKS = [
    ['index.html', 'Home'], ['internships.html', 'Find internships'],
    ['index.html#how', 'How it works'], ['register.html?role=company', 'For companies']
  ];

  const logoSvg = `
<svg viewBox="0 0 48 48" role="img"
     aria-label="One Stop emblem"
     xmlns="http://www.w3.org/2000/svg">
  <path d="M24 2 43 9v13c0 11-8 19-19 24C13 41 5 33 5 22V9L24 2Z"
        fill="#087c50"/>
  <path d="m11 14 13-6 13 6-13 6-13-6Z"
        fill="#fff"/>
  <path d="M15 17v7c5 4 13 4 18 0v-7"
        fill="none" stroke="#fff" stroke-width="2"
        stroke-linejoin="round"/>
  <path d="M24 23a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
        fill="#fff"/>
  <path d="M16 36c1-5 4-7 8-7s7 2 8 7"
        fill="none" stroke="#fff" stroke-width="2.5"
        stroke-linecap="round"/>
  <path d="m38 12 2-3m-2 3 3 1"
        stroke="#d5f4df" stroke-width="1.5"
        stroke-linecap="round"/>
</svg>`;


  /* The logged-in user now comes from the backend login (JWT), stored with the token in 'session'. */
  const session = () => {
    const s = Store.read('session');
    return s && s.token && s.user ? s.user : null;
  };
  const unreadCount = u => u ? Store.read('notifications', []).filter(n => n.userId === u.id && !n.read).length : 0;

  function renderNav() {
    const el = document.getElementById('site-nav'); if (!el) return;
    const u = session(), here = location.pathname.split('/').pop() || 'index.html';
    const dash = u ? { student: 'student-dashboard.html', recruiter: 'recruiter-dashboard.html', admin: 'admin-dashboard.html' }[u.role] : null;
    const items = LINKS.map(([h, t]) => `<li><a href="${h}" ${h === here ? 'aria-current="page"' : ''}>${t}</a></li>`).join('');
    const n = unreadCount(u);
    const auth = u
      ? `<li class="sep" aria-hidden="true"></li><li><a href="${dash}" ${here === dash ? 'aria-current="page"' : ''}>Dashboard</a></li>
         <li><a href="notifications.html">Alerts${n ? `<span class="nav-count" aria-label="${n} unread">${n}</span>` : ''}</a></li>
         <li><button class="btn btn-sm btn-ghost" id="logout-btn">Log out</button></li>`
      : `<li class="sep" aria-hidden="true"></li><li><a class="btn btn-sm btn-ghost" href="login.html">Log in</a></li><li><a class="btn btn-sm btn-primary" href="register.html">Sign up</a></li>`;
    el.innerHTML = `<nav class="navbar" aria-label="Main"><div class="container nav-inner">
        <a class="logo" href="index.html">${logoSvg}<span>One Stop<small>Find Internship</small></span></a>
        <button class="btn btn-sm btn-ghost nav-toggle" aria-expanded="false" aria-controls="nav-list">Menu</button>
        <ul class="nav-links" id="nav-list">${items}${auth}</ul></div></nav>`;
    const t = el.querySelector('.nav-toggle'), l = el.querySelector('#nav-list');
    t.addEventListener('click', () => t.setAttribute('aria-expanded', l.classList.toggle('open')));
    el.querySelector('#logout-btn')?.addEventListener('click', () => {
      Store.write('session', null); toast('You are logged out.', 'info');
      setTimeout(() => location.href = 'index.html', 600);
    });
  }

  function renderFooter() {
    const el = document.getElementById('site-footer'); if (!el) return;
    el.innerHTML = `<footer class="footer"><div class="container"><div class="footer-grid">
      <div>
  <div class="logo footer-brand">
    ${logoSvg}
    <span>
      One Stop
      <small>Find Internship</small>
      <small class="brand-tagline">LEARN • APPLY • GROW</small>
    </span>
  </div><p style="margin-top:1rem;color:#9fb0c5">Internships from many companies in one place, with every application tracked from submission to decision.</p></div>
      <div><h4>Students</h4><ul><li><a href="internships.html">Find internships</a></li><li><a href="saved-internships.html">Saved</a></li><li><a href="applications.html">My applications</a></li></ul></div>
      <div><h4>Companies</h4><ul><li><a href="post-internship.html">Post an internship</a></li><li><a href="manage-applicants.html">Review applicants</a></li><li><a href="register.html?role=company">Create company account</a></li></ul></div></div>
      </div></footer>`;
  }

  function toast(msg, type = '') {
    let w = document.querySelector('.toast-wrap');
    if (!w) {
      w = document.createElement('div'); w.className = 'toast-wrap';
      w.setAttribute('role', 'status'); w.setAttribute('aria-live', 'polite'); document.body.appendChild(w);
    }
    const t = document.createElement('div'); t.className = `toast ${type}`; t.textContent = msg; w.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  /* Accessible confirm via native <dialog>. Returns Promise<boolean>. */
  function confirmDialog(title, text, okLabel = 'Confirm') {
    return new Promise(res => {
      const d = document.createElement('dialog'); d.className = 'modal';
      d.innerHTML = `<h3>${title}</h3><p>${text}</p><div class="modal-actions">
        <button class="btn btn-ghost" value="no">Cancel</button><button class="btn btn-danger" value="yes">${okLabel}</button></div>`;
      d.addEventListener('click', e => { if (e.target.value) d.close(e.target.value); });
      d.addEventListener('close', () => { res(d.returnValue === 'yes'); d.remove(); });
      document.body.appendChild(d); d.showModal();
    });
  }

  /* Route guard. UI-only demo check, NOT real security. */
  function requireRole(role) {
    const u = session();
    if (!u || (role && u.role !== role)) {
      location.href = `login.html?next=${encodeURIComponent(location.pathname.split('/').pop())}`; return null;
    }
    return u;
  }

  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';

  document.addEventListener('DOMContentLoaded', () => {
    Store.init(); renderNav(); renderFooter();
    const fn = Pages[document.body.dataset.page];
    // Page renderers may be async (they call the API). Show a friendly message instead of a blank page on failure.
    if (fn) Promise.resolve().then(fn).catch(err => {
      console.error(err);
      const m = document.getElementById('main');
      if (m) m.innerHTML = `<div class="empty"><h3>Something went wrong</h3><p style="margin-inline:auto">${escapeHtml(err && err.message || 'Unexpected error.')}</p><a class="btn" href="index.html">Back to home</a></div>`;
    });
  });
  return { session, toast, confirmDialog, requireRole, escapeHtml, fmtDate, renderNav };
})();
