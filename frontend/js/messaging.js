/* messaging.js: in-system messaging (backed by the API) and the still-simulated notifications page.
   Each conversation belongs to one application (SRS UC-14). Only the student and the company that
   handles the application can read it (NFR-10). New messages appear within a few seconds by polling. */
Pages.messages = async () => {
  let u = App.requireRole(); if (!u) return;
  if (u.role === 'recruiter') { u = await requireApproved(); if (!u) return; } // company must be approved first (NFR-04)
  if (u.role === 'admin') { $('#main').innerHTML = empty('Messages are for students and companies', 'Switch to a student or company account to use the chat.', 'login.html', 'Switch account'); return; }
  const role = u.role === 'student' ? 'student' : 'recruiter';
  let convs = [], active = qs.get('app') || null, meta = null, lastId = null, timer = null;

  $('#main').innerHTML = pageHead('Messages', 'Each conversation belongs to one application, so you always know what it is about.', role) +
    `<form id="nf" class="card row-between" style="margin-bottom:1rem" novalidate><div class="field" style="flex:1;min-width:220px;margin:0"><label for="target">Start or open a conversation</label><select id="target"></select></div><button class="btn btn-sm btn-primary" type="submit">Open chat</button></form>
     <div id="chat" class="card chat"><div class="conv-list" id="conv-list"></div><div class="thread" id="thread"></div></div>`;

  const timeShort = t => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  const bubble = m => `<div class="msg ${m.from === role ? 'me' : ''}" data-id="${m.id}">${esc(m.text)}<time>${esc(m.senderName)}, ${fmtTime(m.at)}</time></div>`;

  const drawList = () => {
    $('#conv-list').innerHTML = convs.length ? convs.map(c => `<button class="conv ${c.unread ? 'unread' : ''}" data-app="${c.applicationId}" aria-current="${c.applicationId === active}">
        <span class="conv-top"><b>${esc(c.otherName)}</b><span class="mono">${c.lastMessage ? timeShort(c.lastMessage.at) : ''}</span></span>
        <span class="conv-sub">${esc(c.internshipTitle)}</span>
        <span class="conv-prev">${c.unread ? `<span class="nav-count">${c.unread} new</span> ` : ''}${c.lastMessage ? esc(c.lastMessage.text) : 'No messages yet'}</span></button>`).join('')
      : '<div style="padding:1rem" class="mono">No conversations yet. Choose an application above to start one.</div>';
  };
  const loadConvs = async () => { convs = (await Api.conversations()).conversations; };

  const drawThread = (msgs) => {
    if (!active || !meta) { $('#thread').innerHTML = '<div class="empty" style="margin:1rem">Select a conversation to read it.</div>'; return; }
    $('#thread').innerHTML = `<div class="thread-head"><b>${esc(meta.otherName)}</b><br><span class="mono">${esc(meta.internshipTitle)}, ${statusTag(meta.status)}</span></div>
      <div class="msgs" id="msgs" aria-live="polite">${msgs.length ? msgs.map(bubble).join('') : '<p class="mono" id="nomsg">No messages yet. Say hello to start the chat.</p>'}</div>
      ${meta.canSend ? `<form class="composer" id="cf" novalidate><label class="sr-only" for="txt">Message</label><textarea id="txt" rows="2" maxlength="1000" placeholder="Write a message (Enter to send, Shift+Enter for a new line)"></textarea><button class="btn btn-primary" type="submit">Send</button></form><div class="error-msg composer-err" id="cerr" role="alert"></div>`
        : '<p class="notice" style="margin:.8rem">This application was withdrawn, so the conversation is read-only.</p>'}`;
    const box = $('#msgs'); box.scrollTop = box.scrollHeight;
    const txt = $('#txt'); if (txt) txt.focus();
  };

  const open = async id => {
    try {
      const r = await Api.thread(id);
      active = id; meta = r.meta; lastId = r.messages.length ? r.messages[r.messages.length - 1].id : null;
      drawThread(r.messages);
      await loadConvs(); drawList(); App.refreshUnread();
      if (window.matchMedia('(max-width:900px)').matches) $('#thread').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { active = null; meta = null; drawThread([]); App.toast(e.message, 'error'); }
  };

  /* Targets: the applications this user can message about (withdrawn ones are read-only) */
  const loadTargets = async () => {
    let items = [];
    if (role === 'student') items = (await Api.myApplications()).applications.filter(a => a.status !== 'withdrawn').map(a => ({ id: a.id, label: `${a.internship.company.name}: ${a.internship.title}` }));
    else items = (await Api.companyApplications({})).applications.filter(a => a.status !== 'withdrawn').map(a => ({ id: a.id, label: `${a.applicant.name}: ${a.internship.title}` }));
    $('#target').innerHTML = items.length ? items.map(t => `<option value="${t.id}" ${t.id === active ? 'selected' : ''}>${esc(t.label)}</option>`).join('') : '<option value="">No applications to message about yet</option>';
  };

  $('#chat').addEventListener('click', e => { const b = e.target.closest('[data-app]'); if (b) open(b.dataset.app); });
  $('#nf').addEventListener('submit', e => { e.preventDefault(); const v = $('#target').value; if (!v) return App.toast('There is no one to message yet.', 'error'); open(v); });

  const send = async () => {
    const txt = $('#txt'), err = $('#cerr'), btn = $('#cf button'); if (!txt) return;
    const text = txt.value.trim(); err.textContent = '';
    if (!text) { err.textContent = 'Please write a message first.'; return; }
    btn.disabled = true;
    try {
      const { message } = await Api.sendMessage(active, text);
      const nm = $('#nomsg'); if (nm) nm.remove();
      $('#msgs').insertAdjacentHTML('beforeend', bubble(message)); lastId = message.id;
      txt.value = ''; const box = $('#msgs'); box.scrollTop = box.scrollHeight;
      await loadConvs(); drawList();
    } catch (x) { err.textContent = x.message; }
    btn.disabled = false; txt.focus();
  };
  $('#thread').addEventListener('submit', e => { e.preventDefault(); send(); });
  $('#thread').addEventListener('keydown', e => { if (e.target.id === 'txt' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });

  /* Near real time: check for new messages every few seconds while the page is visible */
  const tick = async () => {
    if (document.hidden) return;
    try {
      await loadConvs(); drawList();
      if (active && meta) {
        const r = await Api.thread(active, lastId);
        if (r.messages.length) {
          const box = $('#msgs'); if (!box) return;
          const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
          const nm = $('#nomsg'); if (nm) nm.remove();
          box.insertAdjacentHTML('beforeend', r.messages.map(bubble).join('')); lastId = r.messages[r.messages.length - 1].id;
          if (atBottom) box.scrollTop = box.scrollHeight;
        }
        if (r.meta && r.meta.canSend !== meta.canSend) await open(active); // e.g. the student withdrew
      }
      App.refreshUnread();
    } catch { /* keep trying on the next tick */ }
  };
  timer = setInterval(tick, 5000);
  window.addEventListener('pagehide', () => clearInterval(timer));

  try { await loadTargets(); await loadConvs(); drawList(); }
  catch (e) { $('#chat').innerHTML = empty('Could not load your messages', esc(e.message)); clearInterval(timer); return; }
  if (active) open(active); else drawThread([]);
};

/* ---------- Notifications (FR-45, FR-46): stored in the database, one list per user ---------- */
Pages.notifications = async () => {
  const u = App.requireRole(); if (!u) return;
  const role = u.role === 'student' ? 'student' : u.role === 'admin' ? 'admin' : 'recruiter';
  const label = { received: 'New applicant', status: 'Status updated', interview: 'Interview invitation', message: 'New message', verification: 'Company verification', moderation: 'Internship moderation' };
  const safeLink = l => /^[\w-]+\.html(\?[\w=&%-]+)?$/.test(l || '') ? l : ''; // only pages of this site
  let items = [];

  $('#main').innerHTML = pageHead('Notifications', role === 'student' ? 'Updates about your applications, interviews and messages.' : role === 'admin' ? 'Companies waiting for your review.' : 'Verification decisions, new applicants, withdrawals and messages.', role) +
    `<div class="actions" style="margin-bottom:1rem"><button class="btn btn-sm" id="all">Mark all as read</button><button class="btn btn-sm btn-ghost" id="clear">Clear notifications</button></div><div id="out"><div class="skeleton" style="height:90px"></div></div>`;

  const draw = () => {
    $('#out').innerHTML = items.length ? `<ul class="list-plain">${items.map(x => {
      const link = safeLink(x.link);
      return `<li class="card card-flat note-item ${x.read ? '' : 'unread'}"><div><span class="badge">${label[x.type] || 'Update'}</span>${x.read ? '' : ' <b class="mono">NEW</b>'}<p style="margin:.4rem 0 0">${esc(x.text)}</p><span class="mono">${fmtTime(x.at)}</span></div>
        <div class="actions" style="margin:0;padding:0">${link ? `<a class="btn btn-sm" href="${link}" data-open="${x.id}">View</a>` : ''}${x.read ? '' : `<button class="btn btn-sm btn-ghost" data-read="${x.id}">Mark read</button>`}</div></li>`; }).join('')}</ul>`
      : empty('You are all caught up', 'New updates will show up here.');
  };
  const load = async () => { items = (await Api.notifications()).notifications; };
  const refresh = async () => { try { await load(); draw(); App.refreshUnread(); } catch (e) { App.toast(e.message, 'error'); } };

  $('#out').addEventListener('click', async e => {
    const open = e.target.closest('[data-open]'), rd = e.target.closest('[data-read]');
    try {
      if (open) { // mark it read, then follow the link
        const x = items.find(n => n.id === open.dataset.open);
        if (x && !x.read) { e.preventDefault(); await Api.markNotificationRead(x.id); location.href = open.getAttribute('href'); }
      } else if (rd) { await Api.markNotificationRead(rd.dataset.read); await refresh(); }
    } catch (err) { App.toast(err.message, 'error'); }
  });
  $('#all').addEventListener('click', async () => {
    try { await Api.markAllNotificationsRead(); await refresh(); App.toast('All marked as read.'); } catch (err) { App.toast(err.message, 'error'); }
  });
  $('#clear').addEventListener('click', async () => {
    if (!items.length) return;
    if (!await App.confirmDialog('Clear all notifications?', 'This permanently removes them.', 'Clear')) return;
    try { await Api.clearNotifications(); await refresh(); App.toast('Notifications cleared.', 'info'); } catch (err) { App.toast(err.message, 'error'); }
  });

  try { await load(); draw(); App.refreshUnread(); }
  catch (e) { $('#out').innerHTML = empty('Could not load notifications', esc(e.message)); return; }
  const timer = setInterval(() => { if (!document.hidden) refresh(); }, 10000); // new notifications appear without a refresh
  window.addEventListener('pagehide', () => clearInterval(timer));
};
