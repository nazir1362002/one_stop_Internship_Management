const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const Application = require('../models/Application');
const Internship = require('../models/Internship');
const Company = require('../models/Company');
const { STATUSES, RECRUITER_STATUSES } = require('../constants');
const { HttpError, asyncHandler, isValidId, str, escapeRegex, todayStr, nowLocalStr } = require('../utils');
const { validateApplication } = require('../validators');
const { applicationOut } = require('../serializers');
const { protect, requireRole, requireCompany, requireApprovedCompany, isApproved } = require('../middleware/auth');
const { notifyUsers, companyStaffIds, statusText } = require('../services/notify');

const router = express.Router();
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'resumes');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* Resume upload (FR-11, FR-12): PDF/DOC/DOCX only, 10 MB max, random stored name */
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: config.maxResumeBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = ['.pdf', '.doc', '.docx'].includes(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new HttpError(400, 'Resume must be a PDF, DOC or DOCX file.', { resume: 'Resume must be a PDF, DOC or DOCX file.' }), ok);
  }
});
const dropFile = f => { if (f) fs.unlink(f.path, () => {}); };

const populateFull = q => q.populate({ path: 'internship', populate: { path: 'company' } });

/* ---------------- Student side (Module 2) ---------------- */

/* POST /api/applications  (UC-08, FR-22 to FR-26)  multipart/form-data */
router.post('/', protect, requireRole('student'), upload.single('resume'), asyncHandler(async (req, res) => {
  const file = req.file;
  try {
    const body = req.body || {};
    const internshipId = str(body.internshipId);
    const internship = isValidId(internshipId) ? await Internship.findOne({ _id: internshipId, deleted: { $ne: true } }).populate('company') : null;
    if (!internship) throw new HttpError(404, 'Internship not found.');
    // FR-25: no applications after the deadline or once the company closed the posting
    if (internship.status === 'closed' || internship.deadline < todayStr()) throw new HttpError(409, 'This internship is closed for applications.');
    if (!isApproved(internship.company) || (internship.moderation && internship.moderation.hidden)) throw new HttpError(404, 'Internship not found.');

    const { errors, data } = validateApplication(body);
    const user = req.user;
    const resume = file
      ? { originalName: file.originalname, storedName: file.filename, size: file.size, mimetype: file.mimetype }
      : (user.resume && user.resume.storedName ? user.resume.toObject() : null);
    if (!resume) errors.resume = 'Please attach your resume.'; // FR-23: resume is required
    if (Object.keys(errors).length) throw new HttpError(400, 'Please check the highlighted fields.', errors);

    const applicant = { ...data, email: user.email };
    let app = await Application.findOne({ internship: internship._id, student: user._id });
    if (app && app.status !== 'withdrawn') throw new HttpError(409, 'You have already applied to this internship.'); // FR-24
    if (app) { // re-applying after a withdrawal reuses the same record (one per student per internship)
      app.status = 'applied'; app.interviewAt = null; app.applicant = applicant; app.resume = resume;
      app.history.push({ status: 'applied', at: new Date() });
    } else {
      app = new Application({
        internship: internship._id, student: user._id, company: internship.company._id,
        status: 'applied', applicant, resume, history: [{ status: 'applied', at: new Date() }]
      });
    }
    try { await app.save(); }
    catch (e) { if (e.code === 11000) throw new HttpError(409, 'You have already applied to this internship.'); throw e; }

    // Remember details/resume so the next application is pre-filled
    user.profile = { phone: data.phone, university: data.university, degree: data.degree, cgpa: data.cgpa, skills: data.skills };
    if (file) user.resume = resume;
    await user.save();

    // FR-46: tell the company's staff that a new application arrived
    await notifyUsers(await companyStaffIds(internship.company._id), {
      type: 'received', text: `New applicant: ${data.name} for ${internship.title}.`,
      link: `manage-applicants.html?internship=${internship._id}`, application: app._id
    });

    app.internship = internship;
    res.status(201).json({ application: applicationOut(app), user: user.toClient() });
  } catch (err) {
    dropFile(file); // do not keep an uploaded file when the application was rejected
    throw err;
  }
}));

/* GET /api/applications/mine  (UC-09, FR-27): the student's own applications only */
router.get('/mine', protect, requireRole('student'), asyncHandler(async (req, res) => {
  const list = await populateFull(Application.find({ student: req.user._id }).sort({ createdAt: -1 }));
  res.json({ applications: list.map(a => applicationOut(a)) });
}));

/* PATCH /api/applications/:id/withdraw */
router.patch('/:id/withdraw', protect, requireRole('student'), asyncHandler(async (req, res) => {
  const app = isValidId(req.params.id) ? await populateFull(Application.findOne({ _id: req.params.id, student: req.user._id })) : null;
  if (!app) throw new HttpError(404, 'Application not found.');
  if (['selected', 'rejected', 'withdrawn'].includes(app.status)) throw new HttpError(400, 'This application can no longer be withdrawn.');
  app.status = 'withdrawn'; app.interviewAt = null; app.history.push({ status: 'withdrawn', at: new Date() });
  await app.save();
  await notifyUsers(await companyStaffIds(app.company), {
    type: 'status', text: `${req.user.name} withdrew the application for ${app.internship.title}.`,
    link: `manage-applicants.html?internship=${app.internship._id}`, application: app._id
  });
  res.json({ application: applicationOut(app) });
}));

/* ---------------- Company side (links Module 1 to Module 2) ---------------- */
const recruiterOnly = [protect, requireRole('recruiter'), requireCompany, requireApprovedCompany]; // NFR-04

/* GET /api/applications/company  (UC-12, FR-36 to FR-39) */
router.get('/company', recruiterOnly, asyncHandler(async (req, res) => {
  const filter = { company: req.user.company._id };
  const status = str(req.query.status), internshipId = str(req.query.internshipId), q = str(req.query.q);
  if (STATUSES.includes(status)) filter.status = status;
  if (isValidId(internshipId)) filter.internship = internshipId;
  if (q) { const rx = new RegExp(escapeRegex(q), 'i'); filter.$or = [{ 'applicant.name': rx }, { 'applicant.skills': rx }]; }
  const list = await populateFull(Application.find(filter).sort({ createdAt: -1 }));
  res.json({ applications: list.map(a => applicationOut(a, { withApplicant: true })) });
}));

/* PATCH /api/applications/:id/status  (UC-13, FR-40, FR-41) */
router.patch('/:id/status', recruiterOnly, asyncHandler(async (req, res) => {
  const app = isValidId(req.params.id) ? await populateFull(Application.findOne({ _id: req.params.id, company: req.user.company._id })) : null;
  if (!app) throw new HttpError(404, 'Application not found.'); // other companies' applications are invisible (NFR-10)
  const status = str(req.body && req.body.status);
  if (!RECRUITER_STATUSES.includes(status)) throw new HttpError(400, 'Choose a valid status.');
  if (app.status === 'withdrawn') throw new HttpError(400, 'The student withdrew this application.');
  if (app.status === 'selected') throw new HttpError(400, 'This candidate is already selected.');
  if (app.status === 'rejected' && status !== 'review') throw new HttpError(400, 'Reopen a rejected application by moving it to Under Review first.');

  let interviewAt = null;
  if (status === 'interview') {
    interviewAt = str(req.body.interviewAt);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(interviewAt) || interviewAt.slice(0, 16) < nowLocalStr()) {
      throw new HttpError(400, 'Pick a date and time in the future.', { interviewAt: 'Pick a date and time in the future.' });
    }
    interviewAt = interviewAt.slice(0, 16);
  }
  const changed = app.status !== status || status === 'interview'; // an interview can be rescheduled
  app.status = status; app.interviewAt = interviewAt; app.history.push({ status, at: new Date() });
  await app.save();
  // FR-45: tell the student about the new status or the interview details
  if (changed) {
    await notifyUsers([app.student], {
      type: status === 'interview' ? 'interview' : 'status',
      text: statusText({ title: app.internship.title, company: app.internship.company.name, status, interviewAt }),
      link: 'applications.html', application: app._id
    });
  }
  res.json({ application: applicationOut(app, { withApplicant: true }) });
}));

/* GET /api/applications/:id/resume  (NFR-10: only the student and the company applied to) */
router.get('/:id/resume', protect, asyncHandler(async (req, res) => {
  const app = isValidId(req.params.id) ? await Application.findById(req.params.id) : null;
  const u = req.user;
  const allowed = app && ((u.role === 'student' && String(app.student) === String(u._id)) ||
    (u.role === 'recruiter' && isApproved(u.company) && String(app.company) === String(u.company._id)));
  if (!allowed || !app.resume || !app.resume.storedName) throw new HttpError(404, 'Resume not found.');
  const full = path.join(UPLOAD_DIR, path.basename(app.resume.storedName)); // basename blocks path tricks
  if (!fs.existsSync(full)) throw new HttpError(404, 'Resume file is missing on the server.');
  res.download(full, app.resume.originalName || 'resume');
}));

module.exports = router;
