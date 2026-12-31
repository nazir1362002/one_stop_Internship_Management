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

/* ---------- Company approval gate (SRS NFR-04) ----------
   A company must be approved by an administrator before it can post internships, see applicants or message
   students. The server enforces this; these helpers show the company what to do instead of an error. */
function verificationNotice(co) {
  const st = co.verificationStatus || 'unverified';
  const box = (title, text, extra, btn) => `<div class="card gate"><h2>${title}</h2><p>${text}</p>${extra || ''}<p style="margin:0"><a class="btn btn-primary" href="company-verification.html">${btn}</a></p></div>`;
  if (st === 'pending') return box('Waiting for admin approval', 'Your documents were submitted and an administrator is reviewing them. You will get an alert as soon as there is a decision. Until then you cannot post internships, review applicants or send messages.', '', 'View my submission');
  if (st === 'rejected') return box('Your company was not approved', 'An administrator reviewed your documents and could not approve them.', `<p class="notice notice-danger"><b>Reason:</b> ${esc(co.rejectionReason || 'No reason was given.')}</p>`, 'Fix documents and submit again');
  return box('Verify your company to get started', 'Your company account is created, but you cannot post internships, review applicants or send messages until an administrator approves it. Upload your company documents (for example the trade licence) and submit them for review.', '', 'Upload documents');
}
async function requireApproved() {
  if (!App.requireRole('recruiter')) return null;
  const u = await App.freshUser();
  if (!u) { location.href = 'login.html'; return null; }
  const co = u.company;
  if (co && co.verificationStatus === 'approved') return u;
  $('#main').innerHTML = pageHead('', '', 'recruiter') + verificationNotice(co || {});
  return null;
}

/* ---------- Company verification page (UC-02, UC-16): upload documents, then submit for review ---------- */
Pages.verification = async () => {
  if (!App.requireRole('recruiter')) return;
  const main = $('#main');
  let v, company = {};
  const kb = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  const load = async () => { const r = await Api.companyVerification(); v = r.verification; company = r.company; await App.freshUser(); App.renderNav(); };
  const pill = { unverified: ['status', 'Not submitted'], pending: ['status status-review', 'Waiting for review'], approved: ['status status-selected', 'Approved'], rejected: ['status status-rejected', 'Not approved'] };
  const msg = {
    unverified: 'Upload your company documents, fill in the details below and submit them. An administrator reviews them and approves or rejects your company.',
    pending: 'Your documents were submitted. An administrator is reviewing them. You will get an alert when there is a decision.',
    approved: 'Your company is approved. You can post internships, review applicants and message students.',
    rejected: 'An administrator could not approve your company. Correct the problem below and submit again.'
  };
  const draw = () => {
    const [cls, label] = pill[v.status] || pill.unverified, d = v.details;
    main.innerHTML = pageHead('Company verification', `${esc(company.name || '')}: an administrator must approve your company before you can post internships.`, 'recruiter') +
    `<div class="card" style="margin-bottom:1.25rem"><div class="row-between"><h2 style="margin:0">Status</h2><span class="${cls}">${label}</span></div>
      <p style="margin:.75rem 0 0">${msg[v.status]}</p>
      ${v.status === 'rejected' ? `<p class="notice notice-danger" style="margin-top:.75rem"><b>Reason from the administrator:</b> ${esc(v.rejectionReason || 'No reason was given.')}</p>` : ''}
      ${v.status === 'approved' ? '<p style="margin:.75rem 0 0"><a class="btn btn-primary" href="post-internship.html">Post an internship</a> <a class="btn btn-ghost" href="recruiter-dashboard.html">Go to dashboard</a></p>' : ''}
      ${v.submittedAt ? `<p class="hint" style="margin-top:.6rem">Submitted on ${fmtTime(v.submittedAt)}${v.reviewedAt ? `, reviewed on ${fmtTime(v.reviewedAt)}` : ''}.</p>` : ''}</div>
    <div class="card" style="margin-bottom:1.25rem"><h2>Documents (${v.documents.length} of ${v.maxDocuments})</h2>
      ${v.documents.length ? `<ul class="list-plain">${v.documents.map(x => `<li class="row-between"><span><b>${esc(x.docType)}</b><br><span class="mono">${esc(x.name)}, ${kb(x.size)}, uploaded ${fmtTime(x.uploadedAt)}</span></span>
        <span class="actions" style="margin:0;padding:0"><button class="btn btn-sm" data-dl="${x.id}" data-name="${esc(x.name)}">Download</button>${v.canEdit ? `<button class="btn btn-sm btn-danger" data-rm="${x.id}">Remove</button>` : ''}</span></li>`).join('')}</ul>` : '<p class="mono">No documents yet.</p>'}
      <div class="error-msg" id="doc-err" role="alert"></div>
      ${v.canEdit && v.documents.length < v.maxDocuments ? `<form id="uf" novalidate style="margin-top:1rem;padding-top:1rem;border-top:1px solid var(--line)"><div class="grid grid-2">
        ${fld('docType','Type of document',{options:v.docTypes,placeholder:'Choose one'})}
        <div class="field"><label for="document">File (PDF, JPG or PNG, max 5 MB)</label><input id="document" name="document" type="file" accept=".pdf,.jpg,.jpeg,.png" aria-describedby="document-err"><div class="error-msg" id="document-err" role="alert"></div></div></div>
        <button class="btn" type="submit">Upload document</button></form>` : ''}</div>
    <div class="card"><h2>Company details</h2>
      ${v.canEdit ? `<form id="sf" novalidate><div class="grid grid-2">${fld('registrationNumber','Trade licence or registration number',{value:d.registrationNumber})}${fld('phone','Office phone number',{value:d.phone})}</div>
        ${fld('address','Office address',{value:d.address})}${fld('website','Website',{req:false,value:d.website,hint:'Starts with https://'})}
        <div class="error-msg" id="submit-err" role="alert"></div>
        <button class="btn btn-primary" type="submit">Submit for review</button> <span class="hint">An administrator will receive your documents and details.</span></form>`
      : `<ul class="list-plain"><li>Registration number: ${esc(d.registrationNumber || '-')}</li><li>Phone: ${esc(d.phone || '-')}</li><li>Address: ${esc(d.address || '-')}</li><li>Website: ${esc(d.website || '-')}</li></ul>`}</div>`;
    bind();
  };
  const bind = () => {
    main.querySelectorAll('[data-dl]').forEach(b => b.addEventListener('click', async () => { try { await Api.downloadMyDoc(b.dataset.dl, b.dataset.name); } catch (e) { App.toast(e.message, 'error'); } }));
    main.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => {
      if (!await App.confirmDialog('Remove this document?', 'You can upload it again later.', 'Remove')) return;
      try { await Api.deleteVerificationDoc(b.dataset.rm); await load(); draw(); App.toast('Document removed.', 'info'); } catch (e) { App.toast(e.message, 'error'); }
    }));
    const uf = $('#uf');
    if (uf) uf.addEventListener('submit', async e => {
      e.preventDefault(); clearErrs(uf); $('#doc-err').textContent = ''; let ok = true;
      const file = uf.elements.document.files[0], type = uf.elements.docType.value;
      if (!type) { setErr(uf, 'docType', 'Choose the type of document.'); ok = false; }
      if (!file) { setErr(uf, 'document', 'Please choose a file.'); ok = false; }
      else if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) { setErr(uf, 'document', 'Documents must be PDF, JPG or PNG files.'); ok = false; }
      else if (file.size > 5 * 1024 * 1024) { setErr(uf, 'document', 'The file is larger than 5 MB.'); ok = false; }
      if (!ok) return;
      const fd = new FormData(); fd.append('docType', type); fd.append('document', file);
      const btn = uf.querySelector('[type=submit]'); btn.disabled = true;
      try { await Api.uploadVerificationDoc(fd); await load(); draw(); App.toast('Document uploaded.'); }
      catch (err) { btn.disabled = false; Object.entries(err.errors || {}).forEach(([k, m]) => setErr(uf, k, m)); $('#doc-err').textContent = err.message; }
    });
    const sf = $('#sf');
    if (sf) sf.addEventListener('submit', async e => {
      e.preventDefault(); clearErrs(sf); $('#submit-err').textContent = ''; let ok = true;
      const val = n => sf.elements[n].value.trim(), bad = (n, m) => { setErr(sf, n, m); ok = false; };
      if (val('registrationNumber').length < 3) bad('registrationNumber', 'Enter your trade licence or registration number.');
      if (!/^[+()\d\s-]{7,20}$/.test(val('phone'))) bad('phone', 'Enter a valid phone number.');
      if (val('address').length < 5) bad('address', 'Enter your office address.');
      if (val('website') && !/^https?:\/\/\S+\.\S+$/.test(val('website'))) bad('website', 'The website must start with http:// or https://');
      if (!v.documents.length) { $('#submit-err').textContent = 'Upload at least one document first.'; ok = false; }
      if (!ok) return;
      const btn = sf.querySelector('[type=submit]'); btn.disabled = true;
      try {
        await Api.submitVerification({ registrationNumber: val('registrationNumber'), phone: val('phone'), address: val('address'), website: val('website') });
        await load(); draw(); App.toast('Submitted. An administrator will review your documents.'); window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) { btn.disabled = false; Object.entries(err.errors || {}).forEach(([k, m]) => setErr(sf, k, m)); $('#submit-err').textContent = err.message; }
    });
  };
  try { await load(); draw(); }
  catch (e) { main.innerHTML = pageHead('Company verification', '', 'recruiter') + empty('Could not load this page', esc(e.message)); }
};

/* ---------- Module 1: recruiter dashboard + "My Internships" (UC-11, FR-33 to FR-35) ---------- */
Pages.rdash = async () => {
  if (!App.requireRole('recruiter')) return;
  const main = $('#main');
  const me = await App.freshUser(); if (!me) { location.href = 'login.html'; return; }
  if (!me.company || me.company.verificationStatus !== 'approved') { // locked until an administrator approves the company
    const co = me.company || { name: 'Your company', initials: '?', color: '#777' };
    main.innerHTML = pageHead('', '', 'recruiter') + `<div class="job-head" style="margin-bottom:1.5rem">${mark(co, 'lg')}<div><h1 class="h1-sm" style="margin:0">${esc(co.name)}</h1><p style="margin:0"><span class="badge badge-hybrid">Not verified yet</span></p></div></div>` + verificationNotice(co);
    return;
  }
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
        <td data-label="Deadline">${App.fmtDate(i.deadline)}</td><td data-label="Status">${i.hidden ? `<span class="badge badge-onsite">Hidden by admin</span><br><span class="mono">${esc(i.moderationReason)}</span>` : `<span class="badge ${i.closed ? '' : 'badge-paid'}">${i.closed ? (i.deadline < today ? 'Closed (deadline)' : 'Closed') : 'Open'}</span>`}</td>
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
  const u = await requireApproved(); if (!u) return;
  const editId = qs.get('edit'); let ex = null;
  if (editId) {
    try { ex = (await Api.getInternship(editId)).internship; if (ex.companyId !== u.companyId) throw new Error('forbidden'); }
    catch { $('#main').innerHTML = pageHead('', '', 'recruiter') + empty('Internship not found', 'You can only edit your own internships.', 'recruiter-dashboard.html', 'Back to dashboard'); return; }
  }
  const val = k => ex ? (ex[k] ?? '') : '';
  const lines = k => ex ? (ex[k] || []).join('\n') : '';
  $('#main').innerHTML = pageHead(ex ? 'Edit internship' : 'Post an internship', ex ? 'Changes are saved to the database and shown to students straight away.' : 'The listing is saved to the database and appears on the student search page.', 'recruiter') +
  `<form id="f" class="card" novalidate>
    <div class="grid grid-2"><div>${fld('title','Internship title',{value:val('title')})}${fld('category','Department or category',{options:DATA.CATEGORIES,placeholder:'Choose one',value:val('category')})}
      ${fld('location','Location',{value:val('location')})}${fld('mode','Work arrangement',{options:['remote','hybrid','onsite'],placeholder:'Choose one',value:val('mode')})}${fld('duration','Duration',{hint:'Start with the number of months, for example: 3 months',value:val('duration')})}</div>
    <div>${fld('payType','Paid or unpaid',{options:['Paid','Unpaid'],placeholder:'Choose one',value: ex ? (ex.paid ? 'Paid' : 'Unpaid') : ''})}
      ${fld('stipend','Monthly stipend in BDT',{type:'number',req:false,value: ex ? String(ex.stipend) : '0',hint:'Only for paid internships. Optional.',attrs:'min="0"'})}
      ${fld('openings','Number of openings',{type:'number',value: ex ? String(ex.openings) : '1',attrs:'min="1"'})}${fld('deadline','Application deadline',{type:'date',value:val('deadline')})}
      ${fld('skills','Required skills',{hint:'Separate with commas',value: ex ? ex.skills.join(', ') : ''})}</div></div>
    ${fld('contact','Contact or application instructions',{value:val('contact')})}
    ${fld('description','Description',{type:'textarea',value:val('description')})}${fld('responsibilities','Responsibilities',{type:'textarea',hint:'One per line',value:lines('responsibilities')})}${fld('qualifications','Qualifications',{type:'textarea',hint:'One per line',value:lines('qualifications')})}
    <h2 style="font-size:1.2rem">Eligibility (optional)</h2><p class="hint">Your own criteria. If you leave these empty, students see "No specific eligibility criteria".</p>
    ${fld('eligibility','Eligibility criteria',{type:'textarea',req:false,value:val('eligibility')})}${fld('minCgpa','Minimum CGPA (4.00 scale)',{type:'number',req:false,value: ex && ex.minCgpa !== null ? String(ex.minCgpa) : '',attrs:'step="0.01" min="0" max="4"'})}
    <button class="btn btn-primary" type="submit">${ex ? 'Save changes' : 'Publish internship'}</button> <a class="btn btn-ghost" href="recruiter-dashboard.html">Cancel</a></form>`;
  const f = $('#f');
  const syncPay = () => { const unpaid = f.payType.value !== 'Paid'; f.stipend.disabled = unpaid; if (unpaid) f.stipend.value = '0'; };
  f.payType.addEventListener('change', syncPay); syncPay();
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f); let ok = true; const bad = (n, m) => { setErr(f, n, m); ok = false; };
    ['title','category','location','mode','duration','payType','deadline','skills','contact','description','responsibilities','qualifications'].forEach(n => { if (!f.elements[n].value.trim()) bad(n, n === 'payType' ? 'Please choose Paid or Unpaid.' : 'This field is required.'); });
    if (f.title.value.trim() && f.title.value.trim().length < 4) bad('title', 'Use at least 4 characters.');
    if (f.payType.value === 'Paid' && f.stipend.value !== '' && !(Number(f.stipend.value) >= 0)) bad('stipend', 'Enter 0 or a positive number.');
    if (!(Number(f.openings.value) >= 1)) bad('openings', 'At least 1 opening.');
    if (f.deadline.value && f.deadline.value < Db.today() && !(ex && f.deadline.value === ex.deadline)) bad('deadline', 'Deadline cannot be in the past.');
    if (f.minCgpa.value !== '' && !(Number(f.minCgpa.value) >= 0 && Number(f.minCgpa.value) <= 4)) bad('minCgpa', 'Enter a CGPA between 0 and 4.00.');
    if (!ok) return App.toast('Please fix the highlighted fields.', 'error');
    const body = { title: f.title.value.trim(), category: f.category.value, location: f.location.value.trim(), mode: f.mode.value, duration: f.duration.value.trim(),
      payType: f.payType.value, stipend: f.payType.value === 'Paid' ? Number(f.stipend.value || 0) : 0, openings: Number(f.openings.value), deadline: f.deadline.value,
      skills: f.skills.value, contact: f.contact.value.trim(), description: f.description.value.trim(), responsibilities: f.responsibilities.value,
      qualifications: f.qualifications.value, eligibility: f.eligibility.value.trim(), minCgpa: f.minCgpa.value };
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
  const u = await requireApproved(); if (!u) return;
  const only = qs.get('internship') || '';
  $('#main').innerHTML = pageHead('Manage applicants', 'Changing a status here updates what the student sees on My Applications.', 'recruiter') +
    `${only ? '<p class="notice" style="margin-bottom:1rem">Showing applicants for one internship. <a href="manage-applicants.html">Show all</a></p>' : ''}
    <form id="f" class="grid grid-2" style="margin-bottom:1rem" novalidate>${fld('q','Search name or skill',{req:false})}${fld('status','Status',{req:false,options:[...DATA.STATUSES,'withdrawn'],placeholder:'All statuses'})}</form><div id="out"><div class="skeleton" style="height:120px"></div></div>`;
  let apps = [];
  const draw = () => {
    const v = Object.fromEntries(new FormData($('#f'))), q = (v.q || '').toLowerCase();
    const r = apps.filter(a => (!only || a.internshipId === only) && (!v.status || a.status === v.status) && (!q || (a.applicant.name + ' ' + a.applicant.skills.join(' ')).toLowerCase().includes(q)));
    $('#out').innerHTML = !r.length ? empty('No applicants found', 'Try another filter, or post a new internship to attract more.', 'post-internship.html', 'Post an internship') :
      `<div class="table-wrap"><table class="apps"><thead><tr><th>Candidate</th><th>Internship</th><th>University / CGPA</th><th>Skills</th><th>Status</th><th>Interview</th><th>Actions</th></tr></thead><tbody>${r.map(a => {
        const p = a.applicant, st = a.status, open = !['selected','rejected','withdrawn'].includes(st);
        const b = (act, label, cls = '') => `<button class="btn btn-sm ${cls}" data-act="${act}" data-id="${a.id}">${label}</button>`;
        return `<tr><td data-label="Candidate"><b>${esc(p.name)}</b></td><td data-label="Internship">${esc(a.internship.title)}</td><td data-label="University / CGPA">${esc(p.university || '-')}<br><span class="mono">CGPA ${p.cgpa ?? '-'}</span></td><td data-label="Skills">${p.skills.slice(0, 3).map(x => `<span class="chip">${esc(x)}</span>`).join('')}</td>
        <td data-label="Status">${statusTag(st)}</td><td data-label="Interview">${a.interviewAt ? fmtTime(a.interviewAt) : '-'}</td>
        <td data-label="Actions">${b('view', 'Profile', 'btn-ghost')} ${st !== 'withdrawn' ? `<a class="btn btn-sm btn-ghost" href="messages.html?app=${a.id}">Message</a>` : ''} ${st === 'applied' ? b('review', 'Start review') : ''} ${['applied','review'].includes(st) ? b('shortlisted', 'Shortlist', 'btn-teal') : ''}
        ${open && st !== 'interview' ? b('interview', 'Interview', 'btn-green') : ''} ${st === 'interview' ? b('interview', 'Reschedule', 'btn-ghost') + b('selected', 'Select', 'btn-green') : ''} ${open ? b('rejected', 'Reject', 'btn-danger') : ''}
        ${st === 'rejected' ? b('review', 'Reopen', 'btn-ghost') : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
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

