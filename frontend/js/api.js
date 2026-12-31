/* api.js: talks to the Node.js/Express/MongoDB backend. Needs storage.js (Store) loaded first.
   The login token lives in the 'session' record: { userId, token, user }. */
const Api = (() => {
  const web = location.protocol === 'http:' || location.protocol === 'https:';
  // Same server (http://localhost:5000) -> relative URL. Opened from Live Server or a file -> call port 5000.
  const BASE = window.API_BASE || (web && (location.port === '5000' || location.port === '') ? '/api' : 'http://localhost:5000/api');

  class ApiError extends Error {
    constructor(message, status, errors) { super(message); this.status = status; this.errors = errors || {}; }
  }
  const token = () => (Store.read('session') || {}).token || null;

  async function req(path, { method = 'GET', body, form } = {}) {
    const headers = {}, t = token();
    if (t) headers.Authorization = `Bearer ${t}`;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    let res;
    try { res = await fetch(BASE + path, { method, headers, body: payload }); }
    catch { throw new ApiError('Cannot reach the server. Start the backend with "npm start" and refresh this page.', 0); }
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      if (res.status === 401 && t) Store.write('session', null); // expired or invalid token
      throw new ApiError((data && data.message) || `Request failed (${res.status}).`, res.status, data && data.errors);
    }
    return data;
  }

  const qsOf = o => { const p = new URLSearchParams(); Object.entries(o || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v); }); const s = p.toString(); return s ? `?${s}` : ''; };

  /* Downloads a protected file (needs the login token, so a plain link would not work) */
  async function download(path, name) {
    let res;
    try { res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token()}` } }); }
    catch { throw new ApiError('Cannot reach the server.', 0); }
    if (!res.ok) { let m = 'Could not download the file.'; try { m = (await res.json()).message || m; } catch { /* ignore */ } throw new ApiError(m, res.status); }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a'); a.href = url; a.download = name || 'download'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  return {
    ApiError, token,
    // auth
    register: b => req('/auth/register', { method: 'POST', body: b }),
    login: b => req('/auth/login', { method: 'POST', body: b }),
    me: () => req('/auth/me'),
    setUser(user) { const s = Store.read('session'); if (s) Store.write('session', { ...s, user }); },
    // internships (Module 1 + public browsing)
    listInternships: params => req('/internships' + qsOf(params)),
    getInternship: id => req(`/internships/${encodeURIComponent(id)}`),
    myInternships: () => req('/internships/company/mine'),
    createInternship: b => req('/internships', { method: 'POST', body: b }),
    updateInternship: (id, b) => req(`/internships/${id}`, { method: 'PUT', body: b }),
    closeInternship: id => req(`/internships/${id}/close`, { method: 'PATCH' }),
    reopenInternship: id => req(`/internships/${id}/reopen`, { method: 'PATCH' }),
    deleteInternship: id => req(`/internships/${id}`, { method: 'DELETE' }),
    // applications (Module 2)
    apply: formData => req('/applications', { method: 'POST', form: formData }),
    myApplications: () => req('/applications/mine'),
    withdraw: id => req(`/applications/${id}/withdraw`, { method: 'PATCH' }),
    companyApplications: params => req('/applications/company' + qsOf(params)),
    setStatus: (id, status, interviewAt) => req(`/applications/${id}/status`, { method: 'PATCH', body: { status, interviewAt } }),
    openResume: (id, name) => download(`/applications/${id}/resume`, name),
    // messaging (Module 3)
    conversations: () => req('/messages/conversations'),
    thread: (appId, after) => req(`/messages/application/${appId}` + qsOf({ after })),
    sendMessage: (appId, text) => req(`/messages/application/${appId}`, { method: 'POST', body: { text } }),
    unreadCount: () => req('/messages/unread-count'),
    // notifications (Module 4)
    notifications: () => req('/notifications'),
    notificationCount: () => req('/notifications/unread-count'),
    markNotificationRead: id => req(`/notifications/${id}/read`, { method: 'PATCH' }),
    markAllNotificationsRead: () => req('/notifications/read-all', { method: 'POST' }),
    clearNotifications: () => req('/notifications', { method: 'DELETE' }),
    // company verification (Module 5)
    companyVerification: () => req('/company/verification'),
    uploadVerificationDoc: fd => req('/company/verification/documents', { method: 'POST', form: fd }),
    deleteVerificationDoc: id => req(`/company/verification/documents/${id}`, { method: 'DELETE' }),
    submitVerification: b => req('/company/verification/submit', { method: 'POST', body: b }),
    downloadMyDoc: (id, name) => download(`/company/verification/documents/${id}/download`, name),
    // administration (Module 5)
    adminStats: () => req('/admin/stats'),
    adminAudit: () => req('/admin/audit'),
    adminCompanies: params => req('/admin/companies' + qsOf(params)),
    adminCompany: id => req(`/admin/companies/${id}`),
    adminApprove: id => req(`/admin/companies/${id}/approve`, { method: 'POST' }),
    adminReject: (id, reason) => req(`/admin/companies/${id}/reject`, { method: 'POST', body: { reason } }),
    downloadAdminDoc: (companyId, docId, name) => download(`/admin/companies/${companyId}/documents/${docId}`, name),
    adminUsers: params => req('/admin/users' + qsOf(params)),
    adminSuspend: id => req(`/admin/users/${id}/suspend`, { method: 'PATCH' }),
    adminReactivate: id => req(`/admin/users/${id}/reactivate`, { method: 'PATCH' }),
    adminInternships: params => req('/admin/internships' + qsOf(params)),
    adminHide: (id, reason) => req(`/admin/internships/${id}/hide`, { method: 'PATCH', body: { reason } }),
    adminRestore: id => req(`/admin/internships/${id}/restore`, { method: 'PATCH' })
  };
})();
