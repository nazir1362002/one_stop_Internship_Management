/* auth.js: login and registration against the backend (POST /api/auth/login and /register).
   The JWT is kept in localStorage inside the 'session' record (see api.js). */

/* The pages that are still simulated (profile, saved, messages, admin) read the local 'users' and
   'companies' lists, so the logged-in account is mirrored there. */
const mirrorLocal = user => {
  const us = Store.read('users', []);
  if (!us.some(x => x.id === user.id)) { us.push({ id: user.id, role: user.role, name: user.name, email: user.email, companyId: user.companyId }); Store.write('users', us); }
  if (user.company) {
    const cs = Store.read('companies', []);
    if (!cs.some(c => c.id === user.company.id)) { cs.push({ ...user.company }); Store.write('companies', cs); }
  }
};
const startSession = data => { Store.write('session', { userId: data.user.id, token: data.token, user: data.user }); mirrorLocal(data.user); };
const goAfterLogin = u => { const n = qs.get('next'); location.href = n && /^[\w-]+\.html$/.test(n) ? n : dashFor(u); };
const DEMO_PASSWORD = 'demo1234';

/* Show server-side field errors next to the fields (NFR-17) */
function showServerErrors(f, err, fallbackField) {
  const fields = err.errors && Object.keys(err.errors);
  if (fields && fields.length) fields.forEach(k => setErr(f, k, err.errors[k]));
  else if (fallbackField) setErr(f, fallbackField, err.message);
  if (err.status === 0 || err.status >= 500 || !(fields && fields.length)) App.toast(err.message, 'error');
}

Pages.login = () => {
  const m = $('#main'), role0 = qs.get('role') === 'company' ? 'recruiter' : 'student';
  m.innerHTML = `<div class="auth"><div class="card"><h1 class="h1-sm">Log in</h1>
    <p class="notice">University project: your email and password are checked by the server. Demo accounts use the password <b>${DEMO_PASSWORD}</b>.</p>
    <form id="f" novalidate style="margin-top:1rem">
      <fieldset class="seg" style="border:0;padding:0"><legend class="sr-only">Account type</legend>
        <label><input type="radio" name="role" value="student" ${role0 === 'student' ? 'checked' : ''}> Student</label>
        <label><input type="radio" name="role" value="recruiter" ${role0 === 'recruiter' ? 'checked' : ''}> Company</label></fieldset>
      ${fld('email','Email',{type:'email'})}${fld('password','Password',{type:'password'})}
      <button class="btn btn-primary" type="submit">Log in</button></form>
    <p style="margin-top:1rem">New here? <a href="register.html">Create an account</a></p></div>
    <div class="card" style="margin-top:1.5rem"><h2 style="font-size:1.3rem">One-click demo logins</h2>
      <p class="mono">Run <b>npm run seed</b> in the backend folder first.</p>
      <div class="actions"><button class="btn btn-teal" data-demo="student@demo.test">Student demo</button><button class="btn btn-green" data-demo="recruiter@demo.test">Recruiter demo</button><button class="btn btn-ghost" data-demo="admin@demo.test">Admin demo</button></div></div></div>`;

  const finish = d => { startSession(d); App.toast(`Welcome, ${d.user.name}.`); setTimeout(() => goAfterLogin(d.user), 500); };
  $$('[data-demo]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    try { finish(await Api.login({ email: b.dataset.demo, password: DEMO_PASSWORD })); }
    catch (err) { b.disabled = false; App.toast(err.status === 401 ? 'Demo account not found. Run "npm run seed" in the backend folder.' : err.message, 'error'); }
  }));

  const f = $('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f);
    const email = f.email.value.trim().toLowerCase(), pw = f.password.value, role = f.role.value; let ok = true;
    if (!isEmail(email)) { setErr(f, 'email', 'Enter a valid email address.'); ok = false; }
    if (!pw) { setErr(f, 'password', 'Enter your password.'); ok = false; }
    if (!ok) return;
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try { finish(await Api.login({ email, password: pw, role })); }
    catch (err) { btn.disabled = false; showServerErrors(f, err, 'password'); }
  });
};

Pages.register = () => {
  const m = $('#main'), role0 = qs.get('role') === 'company' ? 'recruiter' : 'student';
  m.innerHTML = `<div class="auth"><div class="card"><h1 class="h1-sm">Create account</h1>
    <p class="notice">University project: do not use a password you use anywhere else. Company accounts start as "Verification pending".</p>
    <form id="f" novalidate style="margin-top:1rem">
      <fieldset class="seg" style="border:0;padding:0"><legend class="sr-only">Account type</legend>
        <label><input type="radio" name="role" value="student" ${role0 === 'student' ? 'checked' : ''}> Student</label>
        <label><input type="radio" name="role" value="recruiter" ${role0 === 'recruiter' ? 'checked' : ''}> Company</label></fieldset>
      ${fld('name','Full name')}<div id="co-wrap">${fld('company','Company name')}</div>
      ${fld('email','Email',{type:'email'})}${fld('password','Password',{type:'password',hint:'At least 8 characters'})}${fld('confirm','Confirm password',{type:'password'})}
      <button class="btn btn-primary" type="submit">Create account</button></form>
    <p style="margin-top:1rem">Already registered? <a href="login.html">Log in</a></p></div></div>`;
  const f = $('#f'), sync = () => { $('#co-wrap').hidden = f.role.value !== 'recruiter'; };
  $$('[name=role]', f).forEach(r => r.addEventListener('change', sync)); sync();
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f); let ok = true;
    const role = f.role.value, name = f.elements.name.value.trim(), email = f.email.value.trim().toLowerCase(), co = f.company.value.trim();
    const bad = (n, msg) => { setErr(f, n, msg); ok = false; };
    if (name.length < 2) bad('name', 'Please enter your full name.');
    if (role === 'recruiter' && co.length < 2) bad('company', 'Enter your company name.');
    if (!isEmail(email)) bad('email', 'Please enter a valid email address.');
    if (f.password.value.length < 8) bad('password', 'Password is too short (minimum 8 characters).');
    if (f.confirm.value !== f.password.value) bad('confirm', 'Passwords do not match.');
    if (!ok) return;
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try {
      const d = await Api.register({ role, name, email, company: co, password: f.password.value, confirm: f.confirm.value });
      startSession(d); App.toast('Account created.'); setTimeout(() => location.href = dashFor(d.user), 600);
    } catch (err) { btn.disabled = false; showServerErrors(f, err); }
  });
};
