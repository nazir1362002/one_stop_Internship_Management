/* app.js — shared UI: navbar, footer, toast, confirm dialog, role guard.
   Include on every page AFTER data.js and storage.js. */
const Pages = {};                       // page renderers register here: Pages.name = () => {...}
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const App = (() => {
  const LINKS = [
    ['index.html','Home'], ['internships.html','Find internships'],
    ['index.html#how','How it works'], ['register.html?role=company','For companies']
  ];
  const logoSvg = `<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#0b6b57"/><path d="M9 29h8v-7h7v-7h8" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="15" r="3.2" fill="#e8a020"/></svg>`;

  /* The logged-in user now comes from the backend login (JWT), stored with the token in 'session'. */
  const session = () => {
    const s = Store.read('session');
    return s && s.token && s.user ? s.user : null;
  };

  /* Unread counts for "Messages" and "Alerts" in the navigation bar (FR-45). A toast appears when a new alert arrives. */
  let lastAlerts = null;
  const setBadge = (id, count) => {
    const b = document.getElementById(id);
    if (b) { b.textContent = count; b.hidden = !count; b.setAttribute('aria-label', `${count} unread`); }
  };
  async function refreshUnread() {
    const u = session(); if (!u || typeof Api === 'undefined') return;
    const safe = promise => promise.then(r => r.count).catch(() => null); // a failed count just leaves the badge alone
    const [m, n] = await Promise.all([u.role === 'admin' ? 0 : safe(Api.unreadCount()), safe(Api.notificationCount())]);
    if (m !== null) setBadge('msg-count', m);
    if (n !== null) {
      setBadge('alert-count', n);
      if (lastAlerts !== null && n > lastAlerts) toast('You have a new notification.', 'info');
      lastAlerts = n;
    }
  }

  /* Reloads the logged-in user from the server, so changes made elsewhere (for example an admin approving
     the company) show up straight away. Falls back to the stored user if the server cannot be reached. */
  async function freshUser() {
    try {
      const { user } = await Api.me();
      if (!user || !user.id) return session(); // an unexpected answer must never overwrite the stored user
      Api.setUser(user); return user;
    } catch { return session(); }
  }

  function renderNav() {
    const el = document.getElementById('site-nav'); if (!el) return;
    const u = session(), here = location.pathname.split('/').pop() || 'index.html';
    const dash = u ? { student:'student-dashboard.html', recruiter:'recruiter-dashboard.html', admin:'admin-dashboard.html' }[u.role] : null;
    const items = LINKS.map(([h,t]) => `<li><a href="${h}" ${h === here ? 'aria-current="page"' : ''}>${t}</a></li>`).join('');
    const auth = u
      ? `<li class="sep" aria-hidden="true"></li><li><a href="${dash}" ${here === dash ? 'aria-current="page"' : ''}>Dashboard</a></li>
         ${u.role !== 'admin' ? `<li><a href="messages.html" ${here === 'messages.html' ? 'aria-current="page"' : ''}>Messages<span class="nav-count" id="msg-count" hidden></span></a></li>` : ''}
         <li><a href="notifications.html" ${here === 'notifications.html' ? 'aria-current="page"' : ''}>Alerts<span class="nav-count" id="alert-count" hidden></span></a></li>
         <li><button class="btn btn-sm btn-ghost" id="logout-btn">Log out</button></li>`
      : `<li class="sep" aria-hidden="true"></li><li><a class="btn btn-sm btn-ghost" href="login.html">Log in</a></li><li><a class="btn btn-sm btn-primary" href="register.html">Sign up</a></li>`;
    el.innerHTML = `<nav class="navbar" aria-label="Main"><div class="container nav-inner">
        <a class="logo" href="index.html">${logoSvg}<span>One Stop<small>Find Internship</small></span></a>
        <button class="btn btn-sm btn-ghost nav-toggle" aria-expanded="false" aria-controls="nav-list">Menu</button>
        <ul class="nav-links" id="nav-list">${items}${auth}</ul></div></nav>`;
    const t = el.querySelector('.nav-toggle'), l = el.querySelector('#nav-list');
    t.addEventListener('click', () => t.setAttribute('aria-expanded', l.classList.toggle('open')));
    refreshUnread();
    el.querySelector('#logout-btn')?.addEventListener('click', () => {
      Store.write('session', null); toast('You are logged out.', 'info');
      setTimeout(() => location.href = 'index.html', 600);
    });
  }

  function renderFooter() {
    const el = document.getElementById('site-footer'); if (!el) return;
    el.innerHTML = `<footer class="footer"><div class="container"><div class="footer-grid">
      <div><div class="logo">${logoSvg}<span>One Stop<small>Find Internship</small></span></div><p style="margin-top:1rem;color:#9fb0c5">Internships from many companies in one place, with every application tracked from submission to decision.</p></div>
      <div><h4>Students</h4><ul><li><a href="internships.html">Find internships</a></li><li><a href="saved-internships.html">Saved</a></li><li><a href="applications.html">My applications</a></li></ul></div>
      <div><h4>Companies</h4><ul><li><a href="post-internship.html">Post an internship</a></li><li><a href="manage-applicants.html">Review applicants</a></li><li><a href="register.html?role=company">Create company account</a></li></ul></div></div>
      <p class="legal">University project. All companies and people shown are fictional. Accounts, internships and applications are stored in MongoDB; messages, notifications, saved items and the admin tools are simulated in your browser. <a href="#" id="reset-demo">Reset browser demo data</a></p></div></footer>`;
    document.getElementById('reset-demo').addEventListener('click', async e => {
      e.preventDefault();
      if (await confirmDialog('Reset all demo data?', 'This clears saved items, applications and messages in this browser.', 'Reset')) {
        Store.resetDemo(); toast('Demo data reset.'); setTimeout(() => location.href = 'index.html', 600);
      }
    });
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

  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtDate = d => d ? new Date(d).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }) : '-';

  document.addEventListener('DOMContentLoaded', () => {
    Store.init(); renderNav(); renderFooter();
    if (session()) setInterval(refreshUnread, 20000); // keep the badges fresh on every page
    const fn = Pages[document.body.dataset.page];
    // Page renderers may be async (they call the API). Show a friendly message instead of a blank page on failure.
    if (fn) Promise.resolve().then(fn).catch(err => {
      console.error(err);
      const m = document.getElementById('main');
      if (m) m.innerHTML = `<div class="empty"><h3>Something went wrong</h3><p style="margin-inline:auto">${escapeHtml(err && err.message || 'Unexpected error.')}</p><a class="btn" href="index.html">Back to home</a></div>`;
    });
  });
  return { session, toast, confirmDialog, requireRole, escapeHtml, fmtDate, renderNav, refreshUnread, freshUser };
})();
