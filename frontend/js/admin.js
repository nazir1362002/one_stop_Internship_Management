/* admin.js: the administrator dashboard (SRS UC-16, UC-17, UC-18; FR-47 to FR-49; NFR-14).
   Company verification, user management, internship moderation and the activity log, all on the real API. */
Pages.admin = async () => {
  const u = App.requireRole('admin'); if (!u) return;
  let tab = 'companies', timer;
  const label = { unverified: ['status', 'Not submitted'], pending: ['status status-review', 'Waiting for review'], approved: ['status status-selected', 'Approved'], rejected: ['status status-rejected', 'Rejected'] };
  const pill = s => `<span class="${label[s][0]}">${label[s][1]}</span>`;
  const kb = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

  $('#main').innerHTML = pageHead('Admin dashboard', 'Approve or reject companies, manage accounts and moderate internships.', 'admin') +
    `<div id="stats" class="stat-row"></div>
     <div class="tabs" role="tablist" aria-label="Admin sections">
       <button class="tab" role="tab" data-tab="companies">Company requests</button>
       <button class="tab" role="tab" data-tab="users">Users</button>
       <button class="tab" role="tab" data-tab="internships">Internships</button>
       <button class="tab" role="tab" data-tab="activity">Activity</button></div>
     <div id="panel"></div>`;

  const loadStats = async () => {
    try {
      const s = await Api.adminStats(), c = s.companies;
      $('#stats').innerHTML = `<div class="stat ${c.pending ? 'alert-stat' : ''}"><b>${c.pending}</b><span>Companies waiting for review</span></div>
        <div class="stat"><b>${c.approved}</b><span>Approved companies</span></div><div class="stat"><b>${c.rejected}</b><span>Rejected companies</span></div>
        <div class="stat"><b>${s.students}</b><span>Students</span></div><div class="stat"><b>${s.internshipsLive}</b><span>Live internships</span></div>
        <div class="stat"><b>${s.internshipsHidden}</b><span>Hidden internships</span></div>`;
    } catch (e) { $('#stats').innerHTML = ''; }
  };
  const fail = e => { $('#panel').innerHTML = empty('Could not load this section', esc(e.message)); };
  const opts = (list, sel) => list.map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('');
  const filterBar = (selects, q) => `<form id="ff" class="grid grid-2" style="margin-bottom:1rem" novalidate>${selects}<div class="field"><label for="q">Search</label><input id="q" name="q" value="${esc(q || '')}"></div></form>`;

  /* ---- Company requests ---- */
  let cStatus = 'pending', cQ = '';
  const companiesPanel = async () => {
    $('#panel').innerHTML = filterBar(`<div class="field"><label for="status">Show</label><select id="status" name="status">${opts([['pending', 'Waiting for review'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['unverified', 'Not submitted yet'], ['all', 'All companies']], cStatus)}</select></div>`, cQ) + '<div id="list"><div class="skeleton" style="height:100px"></div></div>';
    const load = async () => {
      try {
        const r = await Api.adminCompanies({ status: cStatus, q: cQ });
        $('#list').innerHTML = !r.companies.length ? empty('Nothing here', cStatus === 'pending' ? 'No company is waiting for review.' : 'No companies match.') :
          `<div class="table-wrap"><table class="apps"><thead><tr><th>Company</th><th>Representative</th><th>Submitted</th><th>Documents</th><th>Status</th><th>Action</th></tr></thead><tbody>${r.companies.map(c => `<tr>
            <td data-label="Company"><b>${esc(c.name)}</b></td>
            <td data-label="Representative">${c.representatives.map(x => `${esc(x.name)}<br><span class="mono">${esc(x.email)}</span>`).join('<br>') || '-'}</td>
            <td data-label="Submitted">${c.submittedAt ? fmtTime(c.submittedAt) : '-'}</td><td data-label="Documents">${c.documents.length}</td>
            <td data-label="Status">${pill(c.status)}</td><td data-label="Action"><button class="btn btn-sm ${c.status === 'pending' ? 'btn-primary' : ''}" data-review="${c.id}">${c.status === 'pending' ? 'Review' : 'View'}</button></td></tr>`).join('')}</tbody></table></div>`;
        $('#list').dataset.items = JSON.stringify(r.companies.map(c => c.id));
        list = r.companies;
      } catch (e) { $('#list').innerHTML = empty('Could not load companies', esc(e.message)); }
    };
    let list = [];
    $('#ff').addEventListener('input', ev => { cStatus = $('#status').value; cQ = $('#q').value.trim(); clearTimeout(timer); timer = setTimeout(load, ev.target.id === 'q' ? 250 : 0); });
    $('#ff').addEventListener('submit', e => e.preventDefault());
    $('#list').addEventListener('click', e => { const b = e.target.closest('[data-review]'); if (b) review(list.find(c => c.id === b.dataset.review), async () => { await load(); loadStats(); }); });
    await load();
  };

  /* The review dialog: details, documents, approve or reject with a reason */
  function review(c, done) {
    if (!c) return;
    const d = c.details, canApprove = ['pending', 'rejected'].includes(c.status), canReject = ['pending', 'approved'].includes(c.status);
    const dlg = modal(`<h3>${esc(c.name)} ${pill(c.status)}</h3>
      <ul class="list-plain">
        <li><b>Representative:</b> ${c.representatives.map(x => `${esc(x.name)} (${esc(x.email)})`).join(', ') || '-'}</li>
        <li><b>Registration number:</b> ${esc(d.registrationNumber || '-')}<br><b>Phone:</b> ${esc(d.phone || '-')}<br><b>Address:</b> ${esc(d.address || '-')}<br><b>Website:</b> ${esc(d.website || '-')}</li>
        <li><b>Submitted:</b> ${c.submittedAt ? fmtTime(c.submittedAt) : 'not submitted yet'}</li>
        <li><b>Documents (${c.documents.length}):</b>${c.documents.length ? c.documents.map(x => `<div class="row-between" style="margin-top:.4rem"><span>${esc(x.docType)}<br><span class="mono">${esc(x.name)}, ${kb(x.size)}</span></span><button class="btn btn-sm" data-doc="${x.id}" data-name="${esc(x.name)}">Download</button></div>`).join('') : ' none'}</li>
        ${c.status === 'rejected' && c.rejectionReason ? `<li><b>Reason given earlier:</b> ${esc(c.rejectionReason)}</li>` : ''}</ul>
      ${canApprove || canReject ? `<div class="field"><label for="reason">${canReject ? 'Reason (required to reject)' : 'Note'}</label><textarea id="reason" rows="3" maxlength="500" placeholder="Explain what is wrong, for example: the trade licence has expired."></textarea><div class="error-msg" id="reason-err" role="alert"></div></div>` : ''}
      <div class="error-msg" id="merr" role="alert"></div>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Close</button>
        ${canReject ? '<button class="btn btn-danger" id="rej">Reject</button>' : ''}${canApprove ? '<button class="btn btn-primary" id="app">Approve company</button>' : ''}</div>`);
    dlg.classList.add('wide');
    dlg.querySelectorAll('[data-doc]').forEach(b => b.addEventListener('click', async () => { try { await Api.downloadAdminDoc(c.id, b.dataset.doc, b.dataset.name); } catch (e) { dlg.querySelector('#merr').textContent = e.message; } }));
    const run = async fn => {
      dlg.querySelectorAll('button').forEach(b => { b.disabled = true; });
      try { await fn(); dlg.close(); await done(); } catch (e) { dlg.querySelectorAll('button').forEach(b => { b.disabled = false; }); dlg.querySelector('#merr').textContent = e.message; }
    };
    const app = dlg.querySelector('#app'), rej = dlg.querySelector('#rej');
    if (app) app.addEventListener('click', () => run(async () => { await Api.adminApprove(c.id); App.toast(`${c.name} is approved. The company was notified.`); }));
    if (rej) rej.addEventListener('click', () => {
      const reason = dlg.querySelector('#reason').value.trim(), er = dlg.querySelector('#reason-err'); er.textContent = '';
      if (reason.length < 10) { er.textContent = 'Please explain the reason (at least 10 characters).'; return; }
      run(async () => { await Api.adminReject(c.id, reason); App.toast(`${c.name} was rejected. The company was notified.`, 'info'); });
    });
  }

  /* ---- Users ---- */
  let uRole = '', uStatus = '', uQ = '';
  const usersPanel = async () => {
    $('#panel').innerHTML = filterBar(`<div class="grid grid-2" style="grid-column:1/-1"><div class="field"><label for="role">Role</label><select id="role" name="role">${opts([['', 'All roles'], ['student', 'Students'], ['recruiter', 'Company staff'], ['admin', 'Administrators']], uRole)}</select></div>
      <div class="field"><label for="ustatus">Status</label><select id="ustatus" name="ustatus">${opts([['', 'All'], ['active', 'Active'], ['suspended', 'Suspended']], uStatus)}</select></div></div>`, uQ) + '<div id="list"><div class="skeleton" style="height:100px"></div></div>';
    const load = async () => {
      try {
        const r = await Api.adminUsers({ role: uRole, status: uStatus, q: uQ });
        $('#list').innerHTML = !r.users.length ? empty('No users found', 'Try another search.') :
          `<div class="table-wrap"><table class="apps"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Company</th><th>Status</th><th>Action</th></tr></thead><tbody>${r.users.map(x => `<tr>
            <td data-label="Name">${esc(x.name)}</td><td data-label="Email">${esc(x.email)}</td><td data-label="Role">${x.role === 'recruiter' ? 'company staff' : x.role}</td><td data-label="Company">${esc(x.companyName || '-')}</td>
            <td data-label="Status">${x.suspended ? '<span class="status status-rejected">Suspended</span>' : '<span class="status status-selected">Active</span>'}</td>
            <td data-label="Action">${x.role === 'admin' ? '-' : `<button class="btn btn-sm ${x.suspended ? 'btn-green' : 'btn-danger'}" data-su="${x.id}" data-sus="${x.suspended ? 1 : 0}" data-name="${esc(x.name)}">${x.suspended ? 'Reactivate' : 'Suspend'}</button>`}</td></tr>`).join('')}</tbody></table></div>`;
      } catch (e) { $('#list').innerHTML = empty('Could not load users', esc(e.message)); }
    };
    $('#ff').addEventListener('input', ev => { uRole = $('#role').value; uStatus = $('#ustatus').value; uQ = $('#q').value.trim(); clearTimeout(timer); timer = setTimeout(load, ev.target.id === 'q' ? 250 : 0); });
    $('#ff').addEventListener('submit', e => e.preventDefault());
    $('#list').addEventListener('click', async e => {
      const b = e.target.closest('[data-su]'); if (!b) return; const sus = b.dataset.sus === '1';
      if (!await App.confirmDialog(sus ? 'Reactivate this account?' : 'Suspend this account?', sus ? `${esc(b.dataset.name)} will be able to log in again.` : `${esc(b.dataset.name)} will not be able to log in until you reactivate the account.`, sus ? 'Reactivate' : 'Suspend')) return;
      try { await (sus ? Api.adminReactivate(b.dataset.su) : Api.adminSuspend(b.dataset.su)); App.toast(sus ? 'Account reactivated.' : 'Account suspended.', 'info'); await load(); }
      catch (err) { App.toast(err.message, 'error'); }
    });
    await load();
  };

  /* ---- Internships (moderation) ---- */
  let iState = '', iQ = '';
  const internshipsPanel = async () => {
    $('#panel').innerHTML = filterBar(`<div class="field"><label for="state">Show</label><select id="state" name="state">${opts([['', 'All internships'], ['hidden', 'Hidden by an administrator']], iState)}</select></div>`, iQ) + '<div id="list"><div class="skeleton" style="height:100px"></div></div>';
    const load = async () => {
      try {
        const r = await Api.adminInternships({ state: iState, q: iQ });
        $('#list').innerHTML = !r.internships.length ? empty('No internships found', 'Try another search.') :
          `<div class="table-wrap"><table class="apps"><thead><tr><th>Internship</th><th>Company</th><th>Deadline</th><th>State</th><th>Action</th></tr></thead><tbody>${r.internships.map(i => `<tr>
            <td data-label="Internship"><b>${esc(i.title)}</b></td><td data-label="Company">${esc(i.companyName)}</td><td data-label="Deadline">${App.fmtDate(i.deadline)}</td>
            <td data-label="State">${i.hidden ? `<span class="badge badge-onsite">Hidden</span><br><span class="mono">${esc(i.reason)}</span>` : `<span class="badge ${i.closed ? '' : 'badge-paid'}">${i.closed ? 'Closed' : 'Visible'}</span>`}</td>
            <td data-label="Action">${i.hidden ? `<button class="btn btn-sm btn-green" data-restore="${i.id}">Restore</button>` : `<button class="btn btn-sm btn-danger" data-hide="${i.id}" data-title="${esc(i.title)}">Hide</button>`}</td></tr>`).join('')}</tbody></table></div>`;
      } catch (e) { $('#list').innerHTML = empty('Could not load internships', esc(e.message)); }
    };
    $('#ff').addEventListener('input', ev => { iState = $('#state').value; iQ = $('#q').value.trim(); clearTimeout(timer); timer = setTimeout(load, ev.target.id === 'q' ? 250 : 0); });
    $('#ff').addEventListener('submit', e => e.preventDefault());
    $('#list').addEventListener('click', async e => {
      const h = e.target.closest('[data-hide]'), r = e.target.closest('[data-restore]');
      if (r) { try { await Api.adminRestore(r.dataset.restore); App.toast('Internship is visible again.'); await load(); loadStats(); } catch (err) { App.toast(err.message, 'error'); } return; }
      if (!h) return;
      const dlg = modal(`<h3>Hide this internship?</h3><p>${esc(h.dataset.title)} disappears from the student listing. The company sees your reason.</p>
        <div class="field"><label for="reason">Reason</label><textarea id="reason" rows="3" maxlength="300"></textarea><div class="error-msg" id="reason-err" role="alert"></div></div>
        <div class="error-msg" id="merr" role="alert"></div><div class="modal-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-danger" id="go">Hide internship</button></div>`);
      dlg.querySelector('#go').addEventListener('click', async () => {
        const reason = dlg.querySelector('#reason').value.trim(), er = dlg.querySelector('#reason-err'); er.textContent = '';
        if (reason.length < 5) { er.textContent = 'Please explain the reason (at least 5 characters).'; return; }
        try { await Api.adminHide(h.dataset.hide, reason); dlg.close(); App.toast('Internship hidden. The company was notified.', 'info'); await load(); loadStats(); }
        catch (err) { dlg.querySelector('#merr').textContent = err.message; }
      });
    });
    await load();
  };

  /* ---- Activity log (NFR-14) ---- */
  const activityPanel = async () => {
    $('#panel').innerHTML = '<div id="list"><div class="skeleton" style="height:100px"></div></div>';
    try {
      const r = await Api.adminAudit();
      $('#list').innerHTML = !r.entries.length ? empty('No activity yet', 'Approvals, rejections and other admin actions appear here.') :
        `<div class="card"><ul class="list-plain">${r.entries.map(a => `<li><b>${esc(a.action)}</b>: ${esc(a.target)}${a.details ? `<br><span class="mono">${esc(a.details)}</span>` : ''}<br><span class="mono">${esc(a.admin)}, ${fmtTime(a.at)}</span></li>`).join('')}</ul></div>`;
    } catch (e) { fail(e); }
  };

  const show = async t => {
    tab = t; clearTimeout(timer);
    $$('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    try { await ({ companies: companiesPanel, users: usersPanel, internships: internshipsPanel, activity: activityPanel })[t](); } catch (e) { fail(e); }
  };
  $('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  loadStats(); show(tab);
};
