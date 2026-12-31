const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const Company = require('../models/Company');
const User = require('../models/User');
const { HttpError, asyncHandler, isValidId, str } = require('../utils');
const { validateVerificationDetails } = require('../validators');
const { protect, requireRole, requireCompany } = require('../middleware/auth');
const { notifyUsers } = require('../services/notify');
const { sendMail } = require('../services/mailer');

const router = express.Router();
fs.mkdirSync(config.verificationDir, { recursive: true });
router.use(protect, requireRole('recruiter'), requireCompany);

const DOC_TYPES = ['Trade licence', 'Company registration certificate', 'TIN certificate', 'Authorization letter', 'Other'];
const MAX_DOCS = 5;

/* Verification documents: PDF, JPG or PNG, 5 MB each, stored under a random name */
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, config.verificationDir),
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: config.maxVerificationDocBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = ['.pdf', '.jpg', '.jpeg', '.png'].includes(path.extname(file.originalname).toLowerCase());
    const msg = 'Documents must be PDF, JPG or PNG files.';
    cb(ok ? null : new HttpError(400, msg, { document: msg }), ok);
  }
});
const dropFile = f => { if (f) fs.unlink(f.path, () => {}); };

const myCompany = async req => {
  const c = await Company.findById(req.user.company._id);
  if (!c) throw new HttpError(404, 'Company not found.');
  return c;
};
const editable = c => ['unverified', 'rejected'].includes(c.verification.status);
const lockedMessage = 'Documents can only be changed before you submit them, or after a rejection.';

const verificationOut = c => ({
  status: c.verification.status,
  rejectionReason: c.verification.rejectionReason || '',
  submittedAt: c.verification.submittedAt ? c.verification.submittedAt.toISOString() : null,
  reviewedAt: c.verification.reviewedAt ? c.verification.reviewedAt.toISOString() : null,
  details: {
    registrationNumber: (c.verification.details && c.verification.details.registrationNumber) || '',
    phone: (c.verification.details && c.verification.details.phone) || '',
    address: (c.verification.details && c.verification.details.address) || '',
    website: (c.verification.details && c.verification.details.website) || ''
  },
  documents: c.verification.documents.map(d => ({ id: String(d._id), docType: d.docType, name: d.originalName, size: d.size, uploadedAt: d.uploadedAt.toISOString() })),
  canEdit: editable(c), maxDocuments: MAX_DOCS, docTypes: DOC_TYPES
});

/* GET /api/company/verification */
router.get('/verification', asyncHandler(async (req, res) => {
  res.json({ company: { id: String(req.user.company._id), name: req.user.company.name }, verification: verificationOut(await myCompany(req)) });
}));

/* POST /api/company/verification/documents  (multipart: document + docType) */
router.post('/verification/documents', upload.single('document'), asyncHandler(async (req, res) => {
  const file = req.file;
  try {
    const c = await myCompany(req);
    if (!editable(c)) throw new HttpError(409, lockedMessage);
    const docType = str(req.body && req.body.docType);
    const errors = {};
    if (!DOC_TYPES.includes(docType)) errors.docType = 'Choose the type of document.';
    if (!file) errors.document = 'Please choose a file.';
    if (Object.keys(errors).length) throw new HttpError(400, 'Please check the highlighted fields.', errors);
    if (c.verification.documents.length >= MAX_DOCS) throw new HttpError(400, `You can upload up to ${MAX_DOCS} documents.`, { document: `You can upload up to ${MAX_DOCS} documents.` });
    c.verification.documents.push({ docType, originalName: file.originalname, storedName: file.filename, size: file.size, mimetype: file.mimetype });
    await c.save();
    res.status(201).json({ verification: verificationOut(c) });
  } catch (e) { dropFile(file); throw e; }
}));

/* DELETE /api/company/verification/documents/:docId */
router.delete('/verification/documents/:docId', asyncHandler(async (req, res) => {
  const c = await myCompany(req);
  if (!editable(c)) throw new HttpError(409, lockedMessage);
  const doc = isValidId(req.params.docId) ? c.verification.documents.id(req.params.docId) : null;
  if (!doc) throw new HttpError(404, 'Document not found.');
  const stored = doc.storedName;
  c.verification.documents.pull({ _id: doc._id });
  await c.save();
  if (stored) fs.unlink(path.join(config.verificationDir, path.basename(stored)), () => {});
  res.json({ verification: verificationOut(c) });
}));

/* GET /api/company/verification/documents/:docId/download: the company's own documents only */
router.get('/verification/documents/:docId/download', asyncHandler(async (req, res) => {
  const c = await myCompany(req);
  const doc = isValidId(req.params.docId) ? c.verification.documents.id(req.params.docId) : null;
  const full = doc && path.join(config.verificationDir, path.basename(doc.storedName || ''));
  if (!doc || !fs.existsSync(full)) throw new HttpError(404, 'Document not found.');
  res.download(full, doc.originalName || 'document');
}));

/* POST /api/company/verification/submit  (UC-02, UC-16): sends the documents to the administrators */
router.post('/verification/submit', asyncHandler(async (req, res) => {
  const c = await myCompany(req);
  if (!editable(c)) throw new HttpError(409, c.verification.status === 'pending' ? 'Your documents are already waiting for review.' : 'Your company is already approved.');
  if (!c.verification.documents.length) throw new HttpError(400, 'Upload at least one document first.', { document: 'Upload at least one document first.' });
  const { errors, data } = validateVerificationDetails(req.body);
  if (Object.keys(errors).length) throw new HttpError(400, 'Please check the highlighted fields.', errors);

  c.verification.details = data;
  c.verification.status = 'pending';
  c.verification.submittedAt = new Date();
  c.verification.rejectionReason = '';
  c.verified = false;
  await c.save();

  const admins = await User.find({ role: 'admin', suspended: { $ne: true } }).select('_id email');
  await notifyUsers(admins.map(a => a._id), { type: 'verification', text: `${c.name} submitted its documents for verification.`, link: 'admin-dashboard.html' });
  const rep = await User.findById(req.user._id).select('name email');
  await sendMail({
    to: config.adminEmail || admins.map(a => a.email).join(','),
    subject: `Company verification request: ${c.name}`,
    text: `${c.name} asks for approval.\n\nRepresentative: ${rep.name} (${rep.email})\nRegistration number: ${data.registrationNumber}\nPhone: ${data.phone}\nAddress: ${data.address}\nWebsite: ${data.website || '-'}\n\nThe documents are attached. Review and decide in the Admin dashboard.`,
    attachments: c.verification.documents.map(d => ({ filename: d.originalName, path: path.join(config.verificationDir, path.basename(d.storedName)) }))
  });
  res.json({ verification: verificationOut(c) });
}));

module.exports = router;
module.exports.verificationOut = verificationOut;
