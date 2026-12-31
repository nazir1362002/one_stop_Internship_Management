const express = require('express');
const Internship = require('../models/Internship');
const Company = require('../models/Company');
const Application = require('../models/Application');
const { CATEGORIES, MODES } = require('../constants');
const { HttpError, asyncHandler, isValidId, str, escapeRegex, todayStr } = require('../utils');
const { validateInternship } = require('../validators');
const { internshipOut, companyOut } = require('../serializers');
const { protect, optionalAuth, requireRole, requireCompany, requireApprovedCompany, isApproved } = require('../middleware/auth');

const router = express.Router();
const recruiterOnly = [protect, requireRole('recruiter'), requireCompany];
// Everything that changes postings needs an approved company (NFR-04)
const approvedOnly = [...recruiterOnly, requireApprovedCompany];

/* Loads an internship that belongs to the logged-in company, or fails with 404 (NFR-10) */
async function ownInternship(req) {
  const id = req.params.id;
  const doc = isValidId(id) ? await Internship.findOne({ _id: id, deleted: { $ne: true } }).populate('company') : null;
  if (!doc || String(doc.company._id) !== String(req.user.company._id)) throw new HttpError(404, 'Internship not found.');
  return doc;
}

/* GET /api/internships  (UC-06: browse, search, filter - FR-16 to FR-19)
   Query: q, cat, loc, mode, pay (Paid|Unpaid), dur, sort (Newest|Deadline|Stipend), ids (comma list) */
router.get('/', asyncHandler(async (req, res) => {
  const q = str(req.query.q), cat = str(req.query.cat), loc = str(req.query.loc), mode = str(req.query.mode);
  const pay = str(req.query.pay), dur = str(req.query.dur), sort = str(req.query.sort), idsRaw = str(req.query.ids);
  const filter = { deleted: { $ne: true } };

  if (idsRaw) { // used by the "Saved" and "Recently viewed" lists; includes closed postings
    filter._id = { $in: idsRaw.split(',').map(s => s.trim()).filter(isValidId).slice(0, 50) };
  } else { // only open internships whose deadline has not passed
    filter.status = 'open';
    filter.deadline = { $gte: todayStr() };
  }
  // Students only ever see internships of companies an administrator approved, and never hidden postings
  filter.company = { $in: await Company.find({ 'verification.status': 'approved' }).distinct('_id') };
  filter['moderation.hidden'] = { $ne: true };
  if (CATEGORIES.includes(cat)) filter.category = cat;
  if (MODES.includes(mode)) filter.mode = mode;
  if (pay === 'Paid') filter.paid = true;
  if (pay === 'Unpaid') filter.paid = false;
  if (loc) filter.location = new RegExp(escapeRegex(loc), 'i');
  if (dur === 'Up to 2 months') filter.durationMonths = { $lte: 2 };
  else if (dur === '3 months') filter.durationMonths = 3;
  else if (dur === '4 months or more') filter.durationMonths = { $gte: 4 };
  if (q) { // FR-17: position, company name or skill
    const rx = new RegExp(escapeRegex(q), 'i');
    const companyIds = await Company.find({ name: rx }).distinct('_id');
    filter.$or = [{ title: rx }, { skills: rx }, { company: { $in: companyIds } }];
  }
  const order = sort === 'Deadline' ? { deadline: 1 } : sort === 'Stipend' ? { stipend: -1, createdAt: -1 } : { createdAt: -1 };
  const list = await Internship.find(filter).sort(order).limit(200).populate('company');
  res.json({ internships: list.map(i => internshipOut(i)) });
}));

/* GET /api/internships/company/mine  (UC-11, FR-33): the company's own postings + application counts */
router.get('/company/mine', recruiterOnly, asyncHandler(async (req, res) => {
  const list = await Internship.find({ company: req.user.company._id, deleted: { $ne: true } }).sort({ createdAt: -1 }).populate('company');
  const counts = await Application.aggregate([
    { $match: { company: req.user.company._id, status: { $ne: 'withdrawn' } } },
    { $group: { _id: '$internship', n: { $sum: 1 } } }
  ]);
  const byId = Object.fromEntries(counts.map(c => [String(c._id), c.n]));
  res.json({
    company: companyOut(req.user.company),
    internships: list.map(i => internshipOut(i, { applicationCount: byId[String(i._id)] || 0 }))
  });
}));

/* GET /api/internships/:id  (UC-07: details, public) */
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const doc = isValidId(req.params.id) ? await Internship.findOne({ _id: req.params.id, deleted: { $ne: true } }).populate('company') : null;
  if (!doc) throw new HttpError(404, 'Internship not found.');
  const u = req.user;
  const privileged = u && (u.role === 'admin' || (u.role === 'recruiter' && u.company && String(u.company._id) === String(doc.company._id)));
  const publiclyVisible = isApproved(doc.company) && !(doc.moderation && doc.moderation.hidden);
  if (!publiclyVisible && !privileged) throw new HttpError(404, 'Internship not found.');
  res.json({ internship: internshipOut(doc) });
}));

/* POST /api/internships  (UC-10, FR-29 to FR-32) */
router.post('/', approvedOnly, asyncHandler(async (req, res) => {
  const { errors, data } = validateInternship(req.body || {});
  if (Object.keys(errors).length) throw new HttpError(400, 'Please check the highlighted fields.', errors);
  const doc = await Internship.create({ ...data, company: req.user.company._id });
  doc.company = req.user.company;
  res.status(201).json({ internship: internshipOut(doc) });
}));

/* PUT /api/internships/:id  (FR-34 edit) */
router.put('/:id', approvedOnly, asyncHandler(async (req, res) => {
  const doc = await ownInternship(req);
  const { errors, data } = validateInternship(req.body || {}, { existingDeadline: doc.deadline });
  if (Object.keys(errors).length) throw new HttpError(400, 'Please check the highlighted fields.', errors);
  doc.set(data);
  await doc.save();
  res.json({ internship: internshipOut(doc) });
}));

/* PATCH /api/internships/:id/close and /reopen  (FR-34 close; applications stay visible to the company) */
router.patch('/:id/close', approvedOnly, asyncHandler(async (req, res) => {
  const doc = await ownInternship(req);
  doc.status = 'closed'; await doc.save();
  res.json({ internship: internshipOut(doc) });
}));
router.patch('/:id/reopen', approvedOnly, asyncHandler(async (req, res) => {
  const doc = await ownInternship(req);
  if (doc.deadline < todayStr()) throw new HttpError(400, 'The deadline has passed. Edit the internship and choose a new deadline first.');
  doc.status = 'open'; await doc.save();
  res.json({ internship: internshipOut(doc) });
}));

/* DELETE /api/internships/:id  (FR-34 delete; soft delete so students' application history stays readable) */
router.delete('/:id', approvedOnly, asyncHandler(async (req, res) => {
  const doc = await ownInternship(req);
  doc.deleted = true; doc.status = 'closed'; await doc.save();
  res.json({ ok: true });
}));

module.exports = router;
