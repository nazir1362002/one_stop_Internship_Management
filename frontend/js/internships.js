/* internships.js: shared UI helpers + landing, listing, details, saved pages.
   Internship data now comes from the backend API (GET /api/internships). */
const esc = App.escapeHtml;
const qs = new URLSearchParams(location.search);
const money = n => n > 0 ? `৳${Number(n).toLocaleString('en-US')}/mo` : 'Unpaid';
/* Paid or unpaid is shown exactly as the company entered it (SRS NFR-05) */
const payLabel = i => i.paid ? (i.stipend > 0 ? money(i.stipend) : 'Paid') : 'Unpaid';
const payClass = i => i.paid ? 'badge-paid' : 'badge-unpaid';
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const modeBadge = m => `<span class="badge badge-${m}">${cap(m)}</span>`;
const mark = (c, lg = '') => `<span class="mark ${lg}" style="background:${c.color}" aria-hidden="true">${esc(c.initials)}</span>`;
const statusTag = s => `<span class="status status-${s}">${DATA.STATUS_LABELS[s] || s}</span>`;
const daysLeft = d => Math.ceil((new Date(d) - new Date()) / 864e5);
const fmtTime = t => t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
const dashFor = u => ({ student: 'student-dashboard.html', recruiter: 'recruiter-dashboard.html', admin: 'admin-dashboard.html' })[u.role];
const empty = (title, text, href, label) => `<div class="empty"><h3>${title}</h3><p style="margin-inline:auto">${text}</p>${href ? `<a class="btn" href="${href}">${label}</a>` : ''}</div>`;

/* Section header with role sub-navigation */
function pageHead(title, sub, role) {
  const nav = {
    student: [['student-dashboard.html', 'Dashboard'], ['student-profile.html', 'Profile'], ['applications.html', 'Applications'], ['saved-internships.html', 'Saved'], ['messages.html', 'Messages'], ['notifications.html', 'Notifications']],
    recruiter: [['recruiter-dashboard.html', 'Dashboard'], ['post-internship.html', 'Post internship'], ['manage-applicants.html', 'Applicants'], ['messages.html', 'Messages'], ['notifications.html', 'Notifications']],
    admin: [['admin-dashboard.html', 'Admin']]
  }[role] || [];
  const here = location.pathname.split('/').pop();
  return `<ul class="subnav" aria-label="Section">${nav.map(([h, t]) => `<li><a href="${h}" ${h === here ? 'aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul>
    ${title ? `<h1 class="h1-sm">${title}</h1>` : ''}${sub ? `<p>${sub}</p>` : ''}`;
}

/* Form helpers */
function fld(name, label, o = {}) {
  const { type = 'text', value = '', options = null, hint = '', req = true, attrs = '' } = o;
  const common = `id="${name}" name="${name}" aria-describedby="${name}-err" ${attrs}`;
  let ctl;
  if (type === 'textarea') ctl = `<textarea ${common}>${esc(value)}</textarea>`;
  else if (options) ctl = `<select ${common}>${o.placeholder ? `<option value="">${o.placeholder}</option>` : ''}${options.map(x => `<option ${x === value ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  else if (type === 'password') ctl = `<div class="pw"><input type="password" ${common}><button type="button" class="btn btn-sm btn-ghost" data-toggle-pw="${name}" aria-pressed="false">Show</button></div>`;
  else ctl = `<input type="${type}" ${common} value="${esc(value)}">`;
  return `<div class="field"><label for="${name}">${label}${req ? '' : ' <span class="opt">(optional)</span>'}</label>${ctl}${hint ? `<div class="hint">${hint}</div>` : ''}<div class="error-msg" id="${name}-err" role="alert"></div></div>`;
}
function setErr(f, n, m) {
  const el = f.elements[n];
  // A group of radio buttons (like Student / Company) comes back as a list, not one input: nothing to mark
  if (!el || typeof el.setAttribute !== 'function') return;
  el.setAttribute('aria-invalid', m ? 'true' : 'false');
  const e = f.querySelector(`#${n}-err`); if (e) e.textContent = m || '';
}
function clearErrs(f) { [...f.elements].forEach(el => el.name && setErr(f, el.name, '')); }
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/* Internship card */
const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  pin: ico('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  cal: ico('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>')
};
function card(i, o = {}) {
  const u = App.session(), saved = u && Db.isSaved(u.id, i.id), d = daysLeft(i.deadline);
  const soon = !i.closed && d <= 7;
  return `<article class="card job">
    <div class="job-head">${mark(i.company)}<div><h3><a href="internship-details.html?id=${i.id}">${esc(i.title)}</a></h3>
      <p class="co">${esc(i.company.name)}${i.company.verified === true ? ' (verified)' : ''}</p></div></div>
    <p class="tags">${modeBadge(i.mode)} <span class="badge">${esc(i.category)}</span> <span class="badge ${payClass(i)}">${payLabel(i)}</span></p>
    <ul class="facts"><li>${ICON.pin}${esc(i.location)}</li><li>${ICON.clock}${esc(i.duration)}</li>
      <li class="${soon ? 'soon' : ''}">${ICON.cal}Deadline ${App.fmtDate(i.deadline)}${i.closed ? ' (closed)' : soon ? ` (${d <= 0 ? 'last day' : d + (d === 1 ? ' day left' : ' days left')})` : ''}</li></ul>
    <div>${i.skills.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>
    <div class="actions"><a class="btn btn-sm" href="internship-details.html?id=${i.id}">View details</a>
      <button class="btn btn-sm btn-ghost" data-save="${i.id}" aria-pressed="${!!saved}">${saved ? '★ Saved' : '☆ Save'}</button>
      ${o.apply ? `<button class="btn btn-sm btn-primary" data-apply="${i.id}">Apply</button>` : ''}</div></article>`;
}

/* ---------- Apply form (UC-08, FR-22 to FR-26) ---------- */
async function applyTo(id) {
  const u = App.session();
  if (!u || u.role !== 'student') { App.toast('Log in as a student to apply.', 'error'); return; }
  let i;
  try { i = (await Api.getInternship(id)).internship; } catch (e) { return App.toast(e.message, 'error'); }
  if (i.closed) return App.toast('This internship is closed for applications.', 'error');
  const p = u.profile || {}, lp = Db.profile(u.id);
  const skills = (p.skills && p.skills.length ? p.skills : lp.skills || []).join(', ');
  const d = modal(`<h3>Apply: ${esc(i.title)}</h3>
    <p class="mono">${esc(i.company.name)}, <b>${esc(payLabel(i))}</b> (${i.paid ? 'paid' : 'unpaid'} internship)</p>
    <form id="af" novalidate>
      ${fld('name', 'Full name', { value: u.name })}
      ${fld('phone', 'Phone number', { value: p.phone || '', attrs: 'autocomplete="tel"' })}
      ${fld('university', 'University', { value: p.university || lp.university || '' })}
      ${fld('degree', 'Program of study', { value: p.degree || lp.degree || '' })}
      ${fld('cgpa', 'CGPA (4.00 scale)', { type: 'number', value: p.cgpa ?? '', attrs: 'step="0.01" min="0" max="4"' })}
      ${fld('skills', 'Skills', { value: skills, hint: 'Separate with commas' })}
      ${fld('coverNote', 'Short note to the company', { type: 'textarea', req: false })}
      <div class="field"><label for="resume">Resume (PDF, DOC or DOCX, max 10 MB)${u.hasResume ? ' (optional)' : ''}</label>
        <input id="resume" name="resume" type="file" accept=".pdf,.doc,.docx" aria-describedby="resume-err">
        <div class="hint">${u.hasResume ? `Your saved resume (${esc(u.resumeName)}) will be used unless you choose a new file.` : 'A resume is required.'}</div>
        <div class="error-msg" id="resume-err" role="alert"></div></div>
      <div class="error-msg" id="form-err" role="alert"></div>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" type="submit">Submit application</button></div></form>`);
  const f = d.querySelector('#af'), v = n => f.elements[n].value.trim();
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f); d.querySelector('#form-err').textContent = ''; let ok = true;
    const bad = (n, m) => { setErr(f, n, m); ok = false; };
    const file = f.elements.resume.files[0], cg = v('cgpa');
    if (v('name').length < 2) bad('name', 'Enter your full name.');
    if (!/^[+()\d\s-]{7,20}$/.test(v('phone'))) bad('phone', 'Enter a valid phone number.');
    if (!v('university')) bad('university', 'Enter your university.');
    if (!v('degree')) bad('degree', 'Enter your program of study.');
    if (cg === '' || Number.isNaN(Number(cg)) || Number(cg) < 0 || Number(cg) > 4) bad('cgpa', 'Enter your CGPA on the 4.00 scale.');
    if (!v('skills').split(',').some(s => s.trim())) bad('skills', 'Add at least one skill.');
    if (!file && !u.hasResume) bad('resume', 'Please attach your resume.');
    if (file) {
      if (!/\.(pdf|docx?|PDF|DOCX?)$/.test(file.name)) bad('resume', 'Resume must be a PDF, DOC or DOCX file.');
      else if (file.size > 10 * 1024 * 1024) bad('resume', 'Resume is larger than 10 MB. Please choose a smaller file.');
    }
    if (!ok) return;
    const fd = new FormData(); fd.append('internshipId', id);
    ['name', 'phone', 'university', 'degree', 'cgpa', 'skills', 'coverNote'].forEach(k => fd.append(k, v(k)));
    if (file) fd.append('resume', file);
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try {
      const r = await Api.apply(fd);
      Api.setUser(r.user); d.close();
      App.toast('Application submitted. Track it under My Applications.'); App.renderNav();
      document.dispatchEvent(new CustomEvent('apps-changed'));
    } catch (err) {
      btn.disabled = false;
      Object.entries(err.errors || {}).forEach(([k, m]) => setErr(f, k, m));
      d.querySelector('#form-err').textContent = err.message; // toasts would be hidden behind the dialog
    }
  });
}
document.addEventListener('click', e => {
  const s = e.target.closest('[data-save]');
  if (s) {
    const u = App.session();
    if (!u || u.role !== 'student') { App.toast('Log in as a student to save internships.', 'error'); return; }
    const on = Db.toggleSave(u.id, s.dataset.save);
    s.textContent = on ? '★ Saved' : '☆ Save'; s.setAttribute('aria-pressed', on);
    App.toast(on ? 'Saved to your list.' : 'Removed from saved.');
    document.dispatchEvent(new CustomEvent('saved-changed')); return;
  }
  const a = e.target.closest('[data-apply]'); if (a) applyTo(a.dataset.apply);
  const t = e.target.closest('[data-toggle-pw]');
  if (t) { const inp = document.getElementById(t.dataset.togglePw), show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; t.textContent = show ? 'Hide' : 'Show'; t.setAttribute('aria-pressed', show); }
});

/* ---------- Landing: featured ---------- */
Pages.home = async () => {
  const el = $('#featured');
  $('#cats').innerHTML = DATA.CATEGORIES.map(c => `<a href="internships.html?cat=${encodeURIComponent(c)}">${c}</a>`).join('');
  try {
    const { internships } = await Api.listInternships({ sort: 'Deadline' });
    const companies = new Set(internships.map(i => i.companyId)).size;
    $('#hero-meta').textContent = internships.length ? `${internships.length} open internship${internships.length === 1 ? '' : 's'} from ${companies} ${companies === 1 ? 'company' : 'companies'}.` : 'No open internships right now.';
    el.innerHTML = internships.length ? internships.slice(0, 3).map(i => card(i)).join('') : `<div style="grid-column:1/-1">${empty('No internships yet', 'Check back soon.')}</div>`;
  } catch (e) {
    $('#hero-meta').textContent = '';
    el.innerHTML = `<div style="grid-column:1/-1">${empty('Could not load internships', esc(e.message))}</div>`;
  }
};

/* ---------- Listing (search + filters run on the server) ---------- */
Pages.internships = () => {
  const m = $('#main'), PAGE = 6; let shown = PAGE, all = [], seq = 0, timer;
  m.innerHTML = `<h1 class="h1-sm">Find internships</h1>
  <div class="layout">
    <form id="f" class="card filters" aria-label="Filter internships" novalidate>
      ${fld('q', 'Title, company or skill', { req: false, value: qs.get('q') || '' })}
      ${fld('cat', 'Category', { req: false, options: DATA.CATEGORIES, placeholder: 'All categories', value: qs.get('cat') || '' })}
      ${fld('loc', 'Location', { req: false, value: qs.get('loc') || '' })}
      ${fld('mode', 'Work mode', { req: false, options: ['remote', 'hybrid', 'onsite'], placeholder: 'Any mode' })}
      ${fld('pay', 'Pay', { req: false, options: ['Paid', 'Unpaid'], placeholder: 'Paid or unpaid' })}
      ${fld('dur', 'Duration', { req: false, options: ['Up to 2 months', '3 months', '4 months or more'], placeholder: 'Any duration' })}
      ${fld('sort', 'Sort by', { req: false, options: ['Newest', 'Deadline', 'Stipend'] })}
      <button type="button" id="reset" class="btn btn-ghost btn-sm">Clear filters</button>
    </form>
    <section aria-live="polite"><p id="count" class="mono"></p><div id="list" class="grid grid-auto"></div>
      <div class="center"><button id="more" class="btn">Load more</button></div></section></div>`;
  const f = $('#f');
  const render = () => {
    $('#count').textContent = `${all.length} internship${all.length === 1 ? '' : 's'} found`;
    $('#list').innerHTML = all.length ? all.slice(0, shown).map(i => card(i)).join('') :
      `<div style="grid-column:1/-1">${empty('No internships found', 'Try fewer filters or a different keyword.', '', '')}<div class="center"><button class="btn" id="clear2">Clear filters</button></div></div>`;
    $('#more').hidden = shown >= all.length;
  };
  const load = async () => {
    const mine = ++seq, v = Object.fromEntries(new FormData(f));
    try {
      const r = await Api.listInternships({ q: v.q, cat: v.cat, loc: v.loc, mode: v.mode, pay: v.pay, dur: v.dur, sort: v.sort });
      if (mine !== seq) return; all = r.internships; render();
    } catch (e) {
      if (mine !== seq) return;
      $('#count').textContent = ''; $('#more').hidden = true;
      $('#list').innerHTML = `<div style="grid-column:1/-1">${empty('Could not load internships', esc(e.message))}</div>`;
    }
  };
  const reset = () => { f.reset(); shown = PAGE; load(); };
  f.addEventListener('input', () => { shown = PAGE; clearTimeout(timer); timer = setTimeout(load, 250); });
  f.addEventListener('submit', e => e.preventDefault());
  $('#more').addEventListener('click', () => { shown += PAGE; render(); });
  $('#reset').addEventListener('click', reset);
  $('#list').addEventListener('click', e => { if (e.target.id === 'clear2') reset(); });
  $('#list').innerHTML = '<div class="skeleton" style="height:140px;grid-column:1/-1"></div>';
  load();
};

/* ---------- Details ---------- */
Pages.details = async () => {
  const m = $('#main'); let i;
  try { i = (await Api.getInternship(qs.get('id'))).internship; }
  catch (e) {
    const nf = e.status === 404;
    m.innerHTML = empty(nf ? 'Internship not found' : 'Could not load internship', nf ? 'It may have been removed.' : esc(e.message), 'internships.html', 'Browse internships'); return;
  }
  const u = App.session(); if (u && u.role === 'student') Db.addViewed(u.id, i.id);
  const li = a => a && a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="mono">None listed.</p>';
  let similar = [];
  try { similar = (await Api.listInternships({ cat: i.category })).internships.filter(x => x.id !== i.id).slice(0, 2); } catch { /* optional section */ }
  // SRS UC-07: show the company's own criteria, or say there are none
  const crit = [i.eligibility, i.minCgpa !== null && i.minCgpa !== undefined ? `Minimum CGPA: ${Number(i.minCgpa).toFixed(2)}` : ''].filter(Boolean);
  let myApps = [];
  const draw = async () => {
    const u2 = App.session();
    myApps = u2 && u2.role === 'student' ? await Api.myApplications().then(r => r.applications).catch(() => []) : [];
    const ex = myApps.find(a => a.internshipId === i.id && a.status !== 'withdrawn');
    $('#cta').innerHTML = ex ? `<p>You applied on ${App.fmtDate(ex.appliedAt)}. ${statusTag(ex.status)}</p><a class="btn btn-sm" href="applications.html">Track application</a>`
      : i.closed ? `<p class="notice">Applications are closed for this internship.</p>`
        : (u2 && u2.role !== 'student') ? `<p class="notice">Log in as a student to apply.</p>`
          : `<button class="btn btn-primary" data-apply="${i.id}">${u2 ? 'Apply now' : 'Log in to apply'}</button>`;
    const sv = u2 && Db.isSaved(u2.id, i.id);
    $('#save').textContent = sv ? '★ Saved' : '☆ Save internship'; $('#save').setAttribute('aria-pressed', !!sv);
  };
  m.innerHTML = `<p><a href="internships.html">Back to all internships</a></p>
  <div class="two-col"><div>
    <div class="job-head" style="margin-bottom:1rem">${mark(i.company, 'lg')}<div><h1 class="h1-sm" style="margin:0">${esc(i.title)}</h1><p style="margin:0">${esc(i.company.name)}</p></div></div>
    <p class="tags">${modeBadge(i.mode)} <span class="badge">${esc(i.category)}</span> <span class="badge ${payClass(i)}">${payLabel(i)}</span>${i.closed ? ' <span class="badge">Closed</span>' : ''}</p>
    <h2>About the role</h2><p>${esc(i.description)}</p>
    <h3>Responsibilities</h3>${li(i.responsibilities)}
    <h3>Required qualifications and skills</h3>${li([...i.qualifications, ...i.skills.map(s => 'Skill: ' + s)])}
    <h3>Preferred</h3>${li(i.preferred || [])}
    <h3>Eligibility criteria</h3>${crit.length ? `<ul>${crit.map(c => `<li>${esc(c)}</li>`).join('')}</ul><p class="hint">Set by ${esc(i.company.name)} only, not a platform rule.</p>` : '<p>No specific eligibility criteria.</p>'}
    <h3>About ${esc(i.company.name)}</h3><p>${esc(i.company.about || '')}</p></div>
  <aside class="card"><h2 style="font-size:1.4rem">At a glance</h2>
    <ul class="list-plain mono"><li>Pay: ${i.paid ? 'Paid' : 'Unpaid'}</li><li>Stipend: ${payLabel(i)}</li><li>Duration: ${esc(i.duration)}</li><li>Location: ${esc(i.location)} (${cap(i.mode)})</li><li>Openings: ${i.openings || 1}</li><li>Deadline: ${App.fmtDate(i.deadline)}</li></ul>
    <div id="cta" style="margin:1rem 0"></div><button id="save" class="btn btn-ghost btn-sm" data-save="${i.id}"></button></aside></div>
  ${similar.length ? `<h2 style="margin-top:2rem">Similar internships</h2><div class="grid grid-auto">${similar.map(x => card(x)).join('')}</div>` : ''}`;
  await draw(); document.addEventListener('apps-changed', draw); document.addEventListener('saved-changed', draw);
};

/* ---------- Saved (ids stay in this browser, internship data comes from the API) ---------- */
Pages.saved = async () => {
  const u = App.requireRole('student'); if (!u) return;
  $('#main').innerHTML = pageHead('Saved internships', 'Your bookmarks stay in this browser, even after a refresh.', 'student') +
    `<form id="f" class="grid grid-2" style="margin-bottom:1rem" novalidate>${fld('q', 'Search saved', { req: false })}${fld('cat', 'Category', { req: false, options: DATA.CATEGORIES, placeholder: 'All categories' })}</form><div id="list" class="grid grid-auto"></div>`;
  let items = [];
  const load = async () => {
    const ids = Db.savedIds(u.id).filter(x => /^[a-f\d]{24}$/i.test(x)); // ignore old demo ids
    if (!ids.length) { items = []; return; }
    try { items = (await Api.listInternships({ ids: ids.join(',') })).internships; } catch (e) { items = []; App.toast(e.message, 'error'); }
  };
  const draw = () => {
    const v = Object.fromEntries(new FormData($('#f'))), q = (v.q || '').toLowerCase();
    const saved = Db.savedIds(u.id);
    const r = items.filter(i => saved.includes(i.id) && (!v.cat || i.category === v.cat) && (!q || (i.title + i.company.name + i.skills.join(' ')).toLowerCase().includes(q)));
    $('#list').innerHTML = r.length ? r.map(i => card(i, { apply: !i.closed })).join('') : `<div style="grid-column:1/-1">${empty('Nothing saved here', 'Tap Save on any internship to keep it for later.', 'internships.html', 'Browse internships')}</div>`;
  };
  $('#f').addEventListener('input', draw); $('#f').addEventListener('submit', e => e.preventDefault());
  document.addEventListener('saved-changed', async () => { await load(); draw(); });
  await load(); draw();
};
