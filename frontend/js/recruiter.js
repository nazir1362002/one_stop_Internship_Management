/* recruiter.js: recruiter dashboard, post/edit internship, manage applicants (all backed by the API),
   plus the admin page, which is still a simulated demo. Role checks in the UI are for convenience only;
   the server enforces the real permissions. */
const bars = (rows, max) => rows.map(([l, n]) => `<div class="bar-row"><span>${esc(l)}</span><div class="bar"><i style="width:${max ? Math.round(n / max * 100) : 0}%"></i></div><b>${n}</b></div>`).join('');

function modal(html) {
  const d = document.createElement('dialog'); d.className = 'modal'; d.innerHTML = html;
  d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => d.remove()); document.body.appendChild(d); d.showModal(); return d;
}

/* Candidate profile as submitted with the application (FR-37, FR-38) */
function candidateModal(a) {
  const p = a.applicant || {};
  const d = modal(`<h3>${esc(p.name)}</h3><p class="mono">Applied for ${esc(a.internship.title)}, ${statusTag(a.status)}</p>
    <ul class="list-plain"><li>${esc(p.degree || '-')}, ${esc(p.university || '-')}, CGPA: ${p.cgpa ?? '-'}</li>
    <li>Contact: ${esc(p.email || '-')}, ${esc(p.phone || '-')}</li>
    <li>Skills: ${(p.skills || []).map(x => `<span class="chip">${esc(x)}</span>`).join('') || '-'}</li>
    <li>Note: ${esc(p.coverNote || '-')}</li>
    <li>Resume: ${a.hasResume ? `<button class="btn btn-sm" data-resume>Download ${esc(a.resumeName)}</button>` : 'Not provided'}<div class="error-msg" id="rerr" role="alert"></div></li></ul>
    <div class="modal-actions"><button class="btn" data-close>Close</button></div>`);
  const rb = d.querySelector('[data-resume]');
  if (rb) rb.addEventListener('click', async () => { try { await Api.openResume(a.id, a.resumeName); } catch (e) { d.querySelector('#rerr').textContent = e.message; } });
}

/* ---------- Module 1: recruiter dashboard + "My Internships" (UC-11, FR-33 to FR-35) ---------- */
Pages.rdash = async () => {
  const u = App.requireRole('recruiter'); if (!u) return;
  const main = $('#main');
  let data, apps;
  const loadAll = async () => {
    [data, apps] = await Promise.all([Api.myInternships(), Api.companyApplications({}).then(r => r.applications)]);
  };
  const draw = () => {
    const co = data.company, ls = data.internships, today = Db.today();
    const n = s => apps.filter(a => a.status === s).length, upcoming = apps.filter(a => a.status === 'interview' && a.interviewAt && a.interviewAt >= Db.now());
    const recent = [...apps].sort((a, b) => b.appliedAt.localeCompare(a.appliedAt)).slice(0, 5);
    main.innerHTML = pageHead('', '', 'recruiter') +
      `<div class="row-between" style="margin-bottom:1.5rem"><div class="job-head">${mark(co, 'lg')}<div><h1 class="h1-sm" style="margin:0">${esc(co.name)}</h1>
      <p style="margin:0">${co.verified ? '<span class="badge badge-paid">Verified</span>' : '<span class="badge badge-hybrid">Verification pending</span>'}</p></div></div>
      <div class="actions"><a class="btn btn-primary" href="post-internship.html">Post a new internship</a><a class="btn btn-ghost" href="manage-applicants.html">Review applicants</a></div></div>
    <div class="stat-row"><div class="stat"><b>${ls.length}</b><span>Total listings</span></div><div class="stat"><b>${ls.filter(i => !i.closed).length}</b><span>Open listings</span></div>
      <div class="stat"><b>${apps.filter(a => a.status !== 'withdrawn').length}</b><span>Applications</span></div><div class="stat"><b>${n('shortlisted')}</b><span>Shortlisted</span></div><div class="stat"><b>${upcoming.length}</b><span>Upcoming interviews</span></div></div>
    <div class="card" style="margin-bottom:1.5rem"><h2 style="font-size:1.3rem">My internships</h2>
      ${ls.length ? `<div class="table-wrap"><table class="apps"><thead><tr><th>Title</th><th>Pay</th><th>Deadline</th><th>Status</th><th>Applications</th><th>Actions</th></tr></thead><tbody>${ls.map(i => `<tr>
        <td data-label="Title"><a href="internship-details.html?id=${i.id}"><b>${esc(i.title)}</b></a></td><td data-label="Pay">${esc(payLabel(i))}</td>
        <td data-label="Deadline">${App.fmtDate(i.deadline)}</td><td data-label="Status"><span class="badge ${i.closed ? '' : 'badge-paid'}">${i.closed ? (i.deadline < today ? 'Closed (deadline)' : 'Closed') : 'Open'}</span></td>
        <td data-label="Applications"><a href="manage-applicants.html?internship=${i.id}">${i.applicationCount}</a></td>
        <td data-label="Actions"><a class="btn btn-sm btn-ghost" href="post-internship.html?edit=${i.id}">Edit</a>
          ${i.status === 'open' ? `<button class="btn btn-sm" data-close="${i.id}">Close</button>` : `<button class="btn btn-sm btn-green" data-reopen="${i.id}">Reopen</button>`}
          <button class="btn btn-sm btn-danger" data-del="${i.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>`
        : empty('No internships yet', 'Post your first internship and students will see it in the listing.', 'post-internship.html', 'Post an internship')}</div>
    <div class="grid grid-2"><div class="card"><h2 style="font-size:1.3rem">Recent applications</h2>${recent.length ? `<ul class="list-plain">${recent.map(a => `<li><b>${esc(a.applicant.name)}</b> for ${esc(a.internship.title)} ${statusTag(a.status)}</li>`).join('')}</ul>` : '<p class="mono">No applications yet.</p>'}</div>
      <div class="card"><h2 style="font-size:1.3rem">Application statistics</h2>${bars(DATA.STATUSES.map(s => [DATA.STATUS_LABELS[s], n(s)]), Math.max(1, ...DATA.STATUSES.map(n)))}</div></div>`;
  };
  main.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    try {
      if (d.close) { if (!await App.confirmDialog('Close this internship?', 'Students will no longer see it in the listing. Applications you already received stay visible.', 'Close')) return; await Api.closeInternship(d.close); App.toast('Internship closed.', 'info'); }
      else if (d.reopen) { await Api.reopenInternship(d.reopen); App.toast('Internship reopened.'); }
      else if (d.del) { if (!await App.confirmDialog('Delete this internship?', 'It will be removed from the listing. This cannot be undone.', 'Delete')) return; await Api.deleteInternship(d.del); App.toast('Internship deleted.', 'info'); }
      else return;
      await loadAll(); draw();
    } catch (err) { App.toast(err.message, 'error'); }
  });
  await loadAll(); draw();
};

/* ---------- Module 1: post / edit internship (UC-10, FR-29 to FR-32) ---------- */
Pages.post = async () => {
  const u = App.requireRole('recruiter'); if (!u) return;
  const editId = qs.get('edit'); let ex = null;
  if (editId) {
    try { ex = (await Api.getInternship(editId)).internship; if (ex.companyId !== u.companyId) throw new Error('forbidden'); }
    catch { $('#main').innerHTML = pageHead('', '', 'recruiter') + empty('Internship not found', 'You can only edit your own internships.', 'recruiter-dashboard.html', 'Back to dashboard'); return; }
  }
  const val = k => ex ? (ex[k] ?? '') : '';
  const lines = k => ex ? (ex[k] || []).join('\n') : '';
  $('#main').innerHTML = pageHead(ex ? 'Edit internship' : 'Post an internship', ex ? 'Changes are saved to the database and shown to students straight away.' : 'The listing is saved to the database and appears on the student search page.', 'recruiter') +
    `<form id="f" class="card" novalidate>
    <div class="grid grid-2"><div>${fld('title', 'Internship title', { value: val('title') })}${fld('category', 'Department or category', { options: DATA.CATEGORIES, placeholder: 'Choose one', value: val('category') })}
      ${fld('location', 'Location', { value: val('location') })}${fld('mode', 'Work arrangement', { options: ['remote', 'hybrid', 'onsite'], placeholder: 'Choose one', value: val('mode') })}${fld('duration', 'Duration', { hint: 'Start with the number of months, for example: 3 months', value: val('duration') })}</div>
    <div>${fld('payType', 'Paid or unpaid', { options: ['Paid', 'Unpaid'], placeholder: 'Choose one', value: ex ? (ex.paid ? 'Paid' : 'Unpaid') : '' })}
      ${fld('stipend', 'Monthly stipend in BDT', { type: 'number', req: false, value: ex ? String(ex.stipend) : '0', hint: 'Only for paid internships. Optional.', attrs: 'min="0"' })}
      ${fld('openings', 'Number of openings', { type: 'number', value: ex ? String(ex.openings) : '1', attrs: 'min="1"' })}${fld('deadline', 'Application deadline', { type: 'date', value: val('deadline') })}
      ${fld('skills', 'Required skills', { hint: 'Separate with commas', value: ex ? ex.skills.join(', ') : '' })}</div></div>
    ${fld('contact', 'Contact or application instructions', { value: val('contact') })}
    ${fld('description', 'Description', { type: 'textarea', value: val('description') })}${fld('responsibilities', 'Responsibilities', { type: 'textarea', hint: 'One per line', value: lines('responsibilities') })}${fld('qualifications', 'Qualifications', { type: 'textarea', hint: 'One per line', value: lines('qualifications') })}
    <h2 style="font-size:1.2rem">Eligibility (optional)</h2><p class="hint">Your own criteria. If you leave these empty, students see "No specific eligibility criteria".</p>
    ${fld('eligibility', 'Eligibility criteria', { type: 'textarea', req: false, value: val('eligibility') })}${fld('minCgpa', 'Minimum CGPA (4.00 scale)', { type: 'number', req: false, value: ex && ex.minCgpa !== null ? String(ex.minCgpa) : '', attrs: 'step="0.01" min="0" max="4"' })}
    <button class="btn btn-primary" type="submit">${ex ? 'Save changes' : 'Publish internship'}</button> <a class="btn btn-ghost" href="recruiter-dashboard.html">Cancel</a></form>`;
  const f = $('#f');
  const syncPay = () => { const unpaid = f.payType.value !== 'Paid'; f.stipend.disabled = unpaid; if (unpaid) f.stipend.value = '0'; };
  f.payType.addEventListener('change', syncPay); syncPay();
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f); let ok = true; const bad = (n, m) => { setErr(f, n, m); ok = false; };
    ['title', 'category', 'location', 'mode', 'duration', 'payType', 'deadline', 'skills', 'contact', 'description', 'responsibilities', 'qualifications'].forEach(n => { if (!f.elements[n].value.trim()) bad(n, n === 'payType' ? 'Please choose Paid or Unpaid.' : 'This field is required.'); });
    if (f.title.value.trim() && f.title.value.trim().length < 4) bad('title', 'Use at least 4 characters.');
    if (f.payType.value === 'Paid' && f.stipend.value !== '' && !(Number(f.stipend.value) >= 0)) bad('stipend', 'Enter 0 or a positive number.');
    if (!(Number(f.openings.value) >= 1)) bad('openings', 'At least 1 opening.');
    if (f.deadline.value && f.deadline.value < Db.today() && !(ex && f.deadline.value === ex.deadline)) bad('deadline', 'Deadline cannot be in the past.');
    if (f.minCgpa.value !== '' && !(Number(f.minCgpa.value) >= 0 && Number(f.minCgpa.value) <= 4)) bad('minCgpa', 'Enter a CGPA between 0 and 4.00.');
    if (!ok) return App.toast('Please fix the highlighted fields.', 'error');
    const body = {
      title: f.title.value.trim(), category: f.category.value, location: f.location.value.trim(), mode: f.mode.value, duration: f.duration.value.trim(),
      payType: f.payType.value, stipend: f.payType.value === 'Paid' ? Number(f.stipend.value || 0) : 0, openings: Number(f.openings.value), deadline: f.deadline.value,
      skills: f.skills.value, contact: f.contact.value.trim(), description: f.description.value.trim(), responsibilities: f.responsibilities.value,
      qualifications: f.qualifications.value, eligibility: f.eligibility.value.trim(), minCgpa: f.minCgpa.value
    };
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try {
      const r = ex ? await Api.updateInternship(ex.id, body) : await Api.createInternship(body);
      App.toast(ex ? 'Changes saved.' : 'Internship published.');
      setTimeout(() => location.href = `internship-details.html?id=${r.internship.id}`, 700);
    } catch (err) {
      btn.disabled = false;
      Object.entries(err.errors || {}).forEach(([k, m]) => setErr(f, k, m));
      App.toast(err.message, 'error');
    }
  });
};

/* ---------- Applicants (UC-12, UC-13): the link between the two modules ---------- */
Pages.applicants = async () => {
  const u = App.requireRole('recruiter'); if (!u) return;
  const only = qs.get('internship') || '';
  $('#main').innerHTML = pageHead('Manage applicants', 'Changing a status here updates what the student sees on My Applications.', 'recruiter') +
    `${only ? '<p class="notice" style="margin-bottom:1rem">Showing applicants for one internship. <a href="manage-applicants.html">Show all</a></p>' : ''}
    <form id="f" class="grid grid-2" style="margin-bottom:1rem" novalidate>${fld('q', 'Search name or skill', { req: false })}${fld('status', 'Status', { req: false, options: [...DATA.STATUSES, 'withdrawn'], placeholder: 'All statuses' })}</form><div id="out"><div class="skeleton" style="height:120px"></div></div>`;
  let apps = [];
  const draw = () => {
    const v = Object.fromEntries(new FormData($('#f'))), q = (v.q || '').toLowerCase();
    const r = apps.filter(a => (!only || a.internshipId === only) && (!v.status || a.status === v.status) && (!q || (a.applicant.name + ' ' + a.applicant.skills.join(' ')).toLowerCase().includes(q)));
    $('#out').innerHTML = !r.length ? empty('No applicants found', 'Try another filter, or post a new internship to attract more.', 'post-internship.html', 'Post an internship') :
      `<div class="table-wrap"><table class="apps"><thead><tr><th>Candidate</th><th>Internship</th><th>University / CGPA</th><th>Skills</th><th>Status</th><th>Interview</th><th>Actions</th></tr></thead><tbody>${r.map(a => {
        const p = a.applicant, st = a.status, open = !['selected', 'rejected', 'withdrawn'].includes(st);
        const b = (act, label, cls = '') => `<button class="btn btn-sm ${cls}" data-act="${act}" data-id="${a.id}">${label}</button>`;
        return `<tr><td data-label="Candidate"><b>${esc(p.name)}</b></td><td data-label="Internship">${esc(a.internship.title)}</td><td data-label="University / CGPA">${esc(p.university || '-')}<br><span class="mono">CGPA ${p.cgpa ?? '-'}</span></td><td data-label="Skills">${p.skills.slice(0, 3).map(x => `<span class="chip">${esc(x)}</span>`).join('')}</td>
        <td data-label="Status">${statusTag(st)}</td><td data-label="Interview">${a.interviewAt ? fmtTime(a.interviewAt) : '-'}</td>
        <td data-label="Actions">${b('view', 'Profile', 'btn-ghost')} ${st === 'applied' ? b('review', 'Start review') : ''} ${['applied', 'review'].includes(st) ? b('shortlisted', 'Shortlist', 'btn-teal') : ''}
        ${open && st !== 'interview' ? b('interview', 'Interview', 'btn-green') : ''} ${st === 'interview' ? b('interview', 'Reschedule', 'btn-ghost') + b('selected', 'Select', 'btn-green') : ''} ${open ? b('rejected', 'Reject', 'btn-danger') : ''}
        ${st === 'rejected' ? b('review', 'Reopen', 'btn-ghost') : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  };
  const replace = updated => { const k = apps.findIndex(x => x.id === updated.id); if (k >= 0) apps[k] = updated; };
  $('#f').addEventListener('input', draw); $('#f').addEventListener('submit', e => e.preventDefault());
  $('#out').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = apps.find(x => x.id === b.dataset.id), act = b.dataset.act; if (!a) return;
    if (act === 'view') return candidateModal(a);
    try {
      if (act === 'rejected') {
        if (!await App.confirmDialog('Reject this candidate?', `${esc(a.applicant.name)} will see the status Rejected.`, 'Reject')) return;
        replace((await Api.setStatus(a.id, 'rejected')).application); App.toast('Candidate rejected.', 'info'); return draw();
      }
      if (act === 'interview') {
        const d = modal(`<h3>Schedule interview</h3><form id="idf" novalidate><div class="field"><label for="when">Date and time</label><input id="when" type="datetime-local" value="${a.interviewAt || ''}"><div class="error-msg" id="when-err" role="alert"></div></div>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-green" type="submit">Save</button></div></form>`);
        d.querySelector('#idf').addEventListener('submit', async ev => {
          ev.preventDefault(); const w = d.querySelector('#when').value, err = d.querySelector('#when-err');
          if (!w || w < Db.now()) return err.textContent = 'Pick a date and time in the future.';
          try { replace((await Api.setStatus(a.id, 'interview', w)).application); d.close(); App.toast('Interview scheduled.'); draw(); }
          catch (x) { err.textContent = x.message; }
        });
        return;
      }
      replace((await Api.setStatus(a.id, act)).application); App.toast(`Status updated to ${DATA.STATUS_LABELS[act]}.`); draw();
    } catch (err) { App.toast(err.message, 'error'); }
  });
  try { apps = (await Api.companyApplications({})).applications; draw(); }
  catch (err) { $('#out').innerHTML = empty('Could not load applicants', esc(err.message)); }
};

Pages.admin = () => {
  const u = App.requireRole('admin'); if (!u) return;
  const render = () => {
    const users = Db.list('users'), cos = Db.list('companies'), ints = Db.list('internships').filter(i => !i.removed), reps = Db.list('reports').filter(r => ints.some(i => i.id === r.internshipId));
    const pending = cos.filter(c => c.verified === false), apps = Db.list('applications');
    $('#main').innerHTML = pageHead('Admin dashboard', 'Manage platform activities, companies, users and internship listings.', 'admin') +
      `<p class="notice" style="margin-bottom:1rem">Demo only: these controls change data in your browser, nothing else.</p>
    <div class="stat-row"><div class="stat"><b>${users.filter(x => x.role === 'student').length}</b><span>Students</span></div><div class="stat"><b>${cos.length}</b><span>Companies</span></div><div class="stat"><b>${ints.length}</b><span>Listings</span></div>
      <div class="stat"><b>${pending.length}</b><span>Pending verification</span></div><div class="stat"><b>${reps.length}</b><span>Reported listings</span></div></div>
    <div class="grid grid-2" style="margin-bottom:1.5rem"><div class="card"><h2 style="font-size:1.3rem">Company verification</h2>${pending.length ? `<ul class="list-plain">${pending.map(c => `<li class="row-between"><span>${esc(c.name)}</span><span><button class="btn btn-sm btn-green" data-v="${c.id}">Approve</button> <button class="btn btn-sm btn-danger" data-x="${c.id}">Decline</button></span></li>`).join('')}</ul>` : '<p class="mono">No pending requests.</p>'}</div>
      <div class="card"><h2 style="font-size:1.3rem">Reported listings</h2>${reps.length ? `<ul class="list-plain">${reps.map(r => `<li><b>${esc(Db.internship(r.internshipId).title)}</b><br>${esc(r.reason)}<br><button class="btn btn-sm btn-danger" data-rm="${r.id}">Remove listing</button> <button class="btn btn-sm btn-ghost" data-dis="${r.id}">Dismiss report</button></li>`).join('')}</ul>` : '<p class="mono">No reports. Nice.</p>'}</div></div>
    <div class="card" style="margin-bottom:1.5rem"><h2 style="font-size:1.3rem">User management</h2><div class="table-wrap"><table class="apps"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>${users.map(x => `<tr><td data-label="Name">${esc(x.name)}</td><td data-label="Email">${esc(x.email)}</td><td data-label="Role">${x.role}</td><td data-label="Status">${x.suspended ? 'Suspended' : 'Active'}</td><td data-label="Action">${x.role === 'admin' ? '-' : `<button class="btn btn-sm btn-ghost" data-su="${x.id}">${x.suspended ? 'Reactivate' : 'Suspend'}</button>`}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="grid grid-2"><div class="card"><h2 style="font-size:1.3rem">Listings by category</h2>${bars(DATA.CATEGORIES.map(c => [c, ints.filter(i => i.category === c).length]), Math.max(1, ...DATA.CATEGORIES.map(c => ints.filter(i => i.category === c).length)))}</div>
      <div class="card"><h2 style="font-size:1.3rem">Applications by status</h2>${bars([...DATA.STATUSES, 'withdrawn'].map(s => [DATA.STATUS_LABELS[s], apps.filter(a => a.status === s).length]), Math.max(1, apps.length))}</div></div>`;
  };
  const upd = (k, fn) => { const l = Db.list(k); fn(l); Store.write(k, l); render(); };
  $('#main').addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.v) { upd('companies', l => { l.find(c => c.id === d.v).verified = true; }); App.toast('Company verified.'); }
    else if (d.x) { upd('companies', l => { l.find(c => c.id === d.x).verified = 'rejected'; }); App.toast('Verification declined.', 'info'); }
    else if (d.rm) {
      if (!await App.confirmDialog('Remove this listing?', 'It disappears from search for everyone in this demo.', 'Remove')) return;
      const r = Db.list('reports').find(x => x.id === d.rm); upd('internships', l => { l.find(i => i.id === r.internshipId).removed = true; }); App.toast('Listing removed.', 'info');
    }
    else if (d.dis) { upd('reports', l => l.splice(l.findIndex(r => r.id === d.dis), 1)); App.toast('Report dismissed.', 'info'); }
    else if (d.su) { upd('users', l => { const x = l.find(y => y.id === d.su); x.suspended = !x.suspended; }); App.toast('User updated.'); }
  });
  render();
};
