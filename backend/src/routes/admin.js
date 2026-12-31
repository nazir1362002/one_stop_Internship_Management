const express = require('express');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const User = require('../models/User');
const Company = require('../models/Company');
const Internship = require('../models/Internship');
const Application = require('../models/Application');
const AuditLog = require('../models/AuditLog');
const { HttpError, asyncHandler, isValidId, str, escapeRegex, todayStr } = require('../utils');
const { validateReason } = require('../validators');
const { protect, requireRole } = require('../middleware/auth');
const { notifyUsers } = require('../services/notify');
const { sendMail } = require('../services/mailer');

const router = express.Router();
router.use(protect, requireRole('admin')); // every admin endpoint: administrators only (NFR-09)

const COMPANY_STATUSES = ['unverified', 'pending', 'approved', 'rejected'];

/* NFR-14: record who did what, and when */
const audit = (req, action, target, details = '') =>
  AuditLog.create({ admin: req.user._id, adminName: req.user.name, action, target, details })
    .catch(e => console.error('[audit] could not write:', e.message));

const staffOf = async companyId => User.find({ company: companyId, role: 'recruiter' }).select('name email suspended');

async function loadCompany(id) {
  const c = isValidId(id) ? await Company.findById(id) : null;
  if (!c) throw new HttpError(404, 'Company not found.');
  return c;
}

const companyAdminOut = (c, reps) => ({
  id: String(c._id), name: c.name, initials: c.initials, color: c.color,
  status: (c.verification && c.verification.status) || 'unverified',
  rejectionReason: (c.verification && c.verification.rejectionReason) || '',
  submittedAt: c.verification && c.verification.submittedAt ? c.verification.submittedAt.toISOString() : null,
  reviewedAt: c.verification && c.verification.reviewedAt ? c.verification.reviewedAt.toISOString() : null,
  details: {
    registrationNumber: (c.verification.details && c.verification.details.registrationNumber) || '',
    phone: (c.verification.details && c.verification.details.phone) || '',
    address: (c.verification.details && c.verification.details.address) || '',
    website: (c.verification.details && c.verification.details.website) || ''
  },
  documents: c.verification.documents.map(d => ({ id: String(d._id), docType: d.docType, name: d.originalName, size: d.size, uploadedAt: d.uploadedAt.toISOString() })),
  representatives: reps.map(r => ({ id: String(r._id), name: r.name, email: r.email })),
  createdAt: c.createdAt.toISOString()
});

/* ---------------- Overview ---------------- */

/* GET /api/admin/stats */
router.get('/stats', asyncHandler(async (req, res) => {
  const [students, byStatus, live, hidden, applications] = await Promise.all([
    User.countDocuments({ role: 'student' }),
    Company.aggregate([{ $group: { _id: '$verification.status', n: { $sum: 1 } } }]),
    Internship.countDocuments({ deleted: { $ne: true }, status: 'open', deadline: { $gte: todayStr() }, 'moderation.hidden': { $ne: true } }),
    Internship.countDocuments({ deleted: { $ne: true }, 'moderation.hidden': true }),
    Application.countDocuments({})
  ]);
  const companies = { unverified: 0, pending: 0, approved: 0, rejected: 0 };
  byStatus.forEach(r => { companies[r._id || 'unverified'] = r.n; });
  res.json({ students, companies, internshipsLive: live, internshipsHidden: hidden, applications });
}));

/* GET /api/admin/audit */
router.get('/audit', asyncHandler(async (req, res) => {
  const list = await AuditLog.find({}).sort({ createdAt: -1 }).limit(40);
  res.json({ entries: list.map(a => ({ id: String(a._id), admin: a.adminName, action: a.action, target: a.target, details: a.details, at: a.createdAt.toISOString() })) });
}));

/* ---------------- Company verification (UC-16, FR-47) ---------------- */

/* GET /api/admin/companies?status=pending|approved|rejected|unverified|all&q= */
router.get('/companies', asyncHandler(async (req, res) => {
  const status = str(req.query.status), q = str(req.query.q);
  const filter = {};
  if (COMPANY_STATUSES.includes(status)) filter['verification.status'] = status;
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  const list = await Company.find(filter).sort({ 'verification.submittedAt': -1, createdAt: -1 }).limit(300);
  const reps = await User.find({ company: { $in: list.map(c => c._id) }, role: 'recruiter' }).select('name email company');
  res.json({ companies: list.map(c => companyAdminOut(c, reps.filter(r => String(r.company) === String(c._id)))) });
}));

/* GET /api/admin/companies/:id */
router.get('/companies/:id', asyncHandler(async (req, res) => {
  const c = await loadCompany(req.params.id);
  const [reps, internships] = await Promise.all([staffOf(c._id), Internship.countDocuments({ company: c._id, deleted: { $ne: true } })]);
  res.json({ company: companyAdminOut(c, reps), internshipCount: internships });
}));

/* GET /api/admin/companies/:id/documents/:docId: download a submitted document */
router.get('/companies/:id/documents/:docId', asyncHandler(async (req, res) => {
  const c = await loadCompany(req.params.id);
  const doc = isValidId(req.params.docId) ? c.verification.documents.id(req.params.docId) : null;
  const full = doc && path.join(config.verificationDir, path.basename(doc.storedName || ''));
  if (!doc || !fs.existsSync(full)) throw new HttpError(404, 'Document not found.');
  res.download(full, doc.originalName || 'document');
}));

/* POST /api/admin/companies/:id/approve */
router.post('/companies/:id/approve', asyncHandler(async (req, res) => {
  const c = await loadCompany(req.params.id);
  const st = c.verification.status;
  if (st === 'approved') throw new HttpError(409, 'This company is already approved.');
  if (st === 'unverified' || !c.verification.documents.length) throw new HttpError(400, 'This company has not submitted any documents yet.');
  c.verification.status = 'approved'; c.verified = true;
  c.verification.reviewedAt = new Date(); c.verification.reviewedBy = req.user._id; c.verification.rejectionReason = '';
  await c.save();
  const reps = await staffOf(c._id);
  await audit(req, 'Approved company', c.name);
  await notifyUsers(reps.map(r => r._id), { type: 'verification', text: `${c.name} was approved. You can now post internships and review applicants.`, link: 'recruiter-dashboard.html' });
  await sendMail({ to: reps.map(r => r.email).join(','), subject: `${c.name} is approved on One Stop Find Internship`,
    text: `Good news: your company "${c.name}" was approved by an administrator.\nYou can now post internships, review applicants and message students.` });
  res.json({ company: companyAdminOut(c, reps) });
}));

/* POST /api/admin/companies/:id/reject  { reason }  (FR-47: a rejection needs a reason) */
router.post('/companies/:id/reject', asyncHandler(async (req, res) => {
  const c = await loadCompany(req.params.id);
  const st = c.verification.status;
  if (st === 'rejected') throw new HttpError(409, 'This company is already rejected.');
  if (st === 'unverified') throw new HttpError(400, 'This company has not submitted any documents yet.');
  const { errors, data } = validateReason(req.body);
  if (Object.keys(errors).length) throw new HttpError(400, errors.reason, errors);
  const wasApproved = st === 'approved'; // rejecting an approved company withdraws its approval
  c.verification.status = 'rejected'; c.verified = false;
  c.verification.reviewedAt = new Date(); c.verification.reviewedBy = req.user._id; c.verification.rejectionReason = data.reason;
  await c.save();
  const reps = await staffOf(c._id);
  await audit(req, wasApproved ? 'Withdrew approval of company' : 'Rejected company', c.name, data.reason);
  await notifyUsers(reps.map(r => r._id), { type: 'verification', text: `${c.name} was not approved: ${data.reason}`.slice(0, 290), link: 'company-verification.html' });
  await sendMail({ to: reps.map(r => r.email).join(','), subject: `${c.name}: verification was not approved`,
    text: `Your company "${c.name}" was not approved.\n\nReason: ${data.reason}\n\nYou can correct your documents and submit them again from the Verification page.` });
  res.json({ company: companyAdminOut(c, reps) });
}));

/* ---------------- Users (UC-17, FR-48) ---------------- */

/* GET /api/admin/users?role=&status=active|suspended&q= */
router.get('/users', asyncHandler(async (req, res) => {
  const role = str(req.query.role), status = str(req.query.status), q = str(req.query.q);
  const filter = {};
  if (['student', 'recruiter', 'admin'].includes(role)) filter.role = role;
  if (status === 'suspended') filter.suspended = true;
  if (status === 'active') filter.suspended = { $ne: true };
  if (q) { const rx = new RegExp(escapeRegex(q), 'i'); filter.$or = [{ name: rx }, { email: rx }]; }
  const list = await User.find(filter).populate('company', 'name').sort({ createdAt: -1 }).limit(300);
  res.json({ users: list.map(u => ({ id: String(u._id), name: u.name, email: u.email, role: u.role, companyName: u.company ? u.company.name : '', suspended: !!u.suspended, createdAt: u.createdAt.toISOString() })) }); // never includes passwords
}));

async function setSuspended(req, res, suspended) {
  const u = isValidId(req.params.id) ? await User.findById(req.params.id) : null;
  if (!u) throw new HttpError(404, 'User not found.');
  if (u.role === 'admin') throw new HttpError(400, 'Administrator accounts cannot be suspended.');
  u.suspended = suspended; await u.save();
  await audit(req, suspended ? 'Suspended user' : 'Reactivated user', `${u.name} (${u.email})`);
  res.json({ ok: true, suspended });
}
router.patch('/users/:id/suspend', asyncHandler((req, res) => setSuspended(req, res, true)));
router.patch('/users/:id/reactivate', asyncHandler((req, res) => setSuspended(req, res, false)));

/* ---------------- Internship moderation (UC-18, FR-49) ---------------- */

/* GET /api/admin/internships?state=all|hidden&q= */
router.get('/internships', asyncHandler(async (req, res) => {
  const state = str(req.query.state), q = str(req.query.q);
  const filter = { deleted: { $ne: true } };
  if (state === 'hidden') filter['moderation.hidden'] = true;
  if (q) filter.title = new RegExp(escapeRegex(q), 'i');
  const list = await Internship.find(filter).populate('company', 'name').sort({ createdAt: -1 }).limit(300);
  res.json({ internships: list.map(i => ({
    id: String(i._id), title: i.title, companyName: i.company ? i.company.name : '', deadline: i.deadline, status: i.status,
    closed: i.status === 'closed' || i.deadline < todayStr(), hidden: !!(i.moderation && i.moderation.hidden), reason: (i.moderation && i.moderation.reason) || ''
  })) });
}));

async function loadInternship(id) {
  const i = isValidId(id) ? await Internship.findOne({ _id: id, deleted: { $ne: true } }).populate('company', 'name') : null;
  if (!i) throw new HttpError(404, 'Internship not found.');
  return i;
}
router.patch('/internships/:id/hide', asyncHandler(async (req, res) => {
  const i = await loadInternship(req.params.id);
  const { errors, data } = validateReason(req.body, 5, 300);
  if (Object.keys(errors).length) throw new HttpError(400, errors.reason, errors);
  i.moderation = { hidden: true, reason: data.reason, by: req.user._id, at: new Date() };
  await i.save();
  await audit(req, 'Hid internship', `${i.title} (${i.company.name})`, data.reason);
  await notifyUsers((await staffOf(i.company._id)).map(r => r._id), { type: 'moderation', text: `Your internship "${i.title}" was hidden by an administrator: ${data.reason}`.slice(0, 290), link: 'recruiter-dashboard.html' });
  res.json({ ok: true });
}));
router.patch('/internships/:id/restore', asyncHandler(async (req, res) => {
  const i = await loadInternship(req.params.id);
  i.moderation = { hidden: false, reason: '', by: req.user._id, at: new Date() };
  await i.save();
  await audit(req, 'Restored internship', `${i.title} (${i.company.name})`);
  await notifyUsers((await staffOf(i.company._id)).map(r => r._id), { type: 'moderation', text: `Your internship "${i.title}" is visible again.`, link: 'recruiter-dashboard.html' });
  res.json({ ok: true });
}));

module.exports = router;
