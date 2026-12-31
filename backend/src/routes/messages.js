const express = require('express');
const rateLimit = require('express-rate-limit');
const Application = require('../models/Application');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { HttpError, asyncHandler, isValidId } = require('../utils');
const { validateMessage } = require('../validators');
const Notification = require('../models/Notification');
const { notifyUsers, companyStaffIds } = require('../services/notify');
const { protect, requireRole, requireCompany, requireApprovedCompany } = require('../middleware/auth');

const router = express.Router();
const sendLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false,
  message: { message: 'You are sending messages too quickly. Please wait a moment.' } });

// Admins have no conversations; students and company staff only.
router.use(protect, requireRole('student', 'recruiter'));
router.use((req, res, next) => {
  if (req.user.role !== 'recruiter') return next();
  requireCompany(req, res, err => (err ? next(err) : requireApprovedCompany(req, res, next))); // NFR-04
});

const sideOf = u => (u.role === 'student' ? 'student' : 'company');
const roleOf = u => (u.role === 'student' ? 'student' : 'recruiter');
const mineFilter = u => (u.role === 'student' ? { student: u._id } : { company: u.company._id });

const messageOut = m => ({ id: String(m._id), from: m.senderRole, senderName: m.senderName, text: m.text, at: m.createdAt.toISOString() });

/* Loads the application and checks that the logged-in user is one of its two parties (NFR-10).
   Anyone else gets "not found", so other applications cannot even be detected. */
async function loadApplication(req) {
  const id = req.params.id;
  const app = isValidId(id)
    ? await Application.findById(id).populate('internship', 'title').populate('student', 'name').populate('company', 'name')
    : null;
  const ok = app && (req.user.role === 'student'
    ? String(app.student._id) === String(req.user._id)
    : String(app.company._id) === String(req.user.company._id));
  if (!ok) throw new HttpError(404, 'Application not found.');
  return app;
}

const metaOf = (app, user) => ({
  applicationId: String(app._id),
  status: app.status,
  internshipTitle: app.internship ? app.internship.title : 'Removed internship',
  companyName: app.company.name,
  studentName: app.student.name,
  otherName: user.role === 'student' ? app.company.name : app.student.name,
  canSend: app.status !== 'withdrawn' // a withdrawn application keeps its history but is read-only
});

/* GET /api/messages/conversations: the user's conversations, newest activity first */
router.get('/conversations', asyncHandler(async (req, res) => {
  const side = sideOf(req.user);
  const list = await Conversation.find(mineFilter(req.user)).sort({ 'lastMessage.at': -1 })
    .populate('student', 'name').populate('company', 'name').populate('internship', 'title').populate('application', 'status');
  res.json({
    conversations: list.map(c => ({
      applicationId: String(c.application._id),
      otherName: side === 'student' ? c.company.name : c.student.name,
      internshipTitle: c.internship ? c.internship.title : 'Removed internship',
      status: c.application.status,
      lastMessage: c.lastMessage && c.lastMessage.at ? { text: c.lastMessage.text, at: c.lastMessage.at.toISOString(), from: c.lastMessage.from } : null,
      unread: c.unread[side] || 0
    }))
  });
}));

/* GET /api/messages/unread-count: for the badge in the navigation bar (FR-45) */
router.get('/unread-count', asyncHandler(async (req, res) => {
  const side = sideOf(req.user);
  const r = await Conversation.aggregate([{ $match: mineFilter(req.user) }, { $group: { _id: null, n: { $sum: `$unread.${side}` } } }]);
  res.json({ count: r.length ? r[0].n : 0 });
}));

/* GET /api/messages/application/:id?after=<messageId>
   Returns the thread (or only messages newer than "after", used for polling) and marks it read for this side. */
router.get('/application/:id', asyncHandler(async (req, res) => {
  const app = await loadApplication(req);
  const meta = metaOf(app, req.user);
  // Reading the chat also clears its "new message" notification
  await Notification.updateMany({ user: req.user._id, application: app._id, type: 'message', read: false }, { $set: { read: true } });
  const conv = await Conversation.findOne({ application: app._id });
  if (!conv) return res.json({ meta, messages: [] });

  const filter = { conversation: conv._id };
  const after = typeof req.query.after === 'string' ? req.query.after : '';
  let msgs;
  if (isValidId(after)) msgs = await Message.find({ ...filter, _id: { $gt: after } }).sort({ _id: 1 }).limit(200);
  else msgs = (await Message.find(filter).sort({ _id: -1 }).limit(200)).reverse(); // latest 200
  const side = sideOf(req.user);
  if (conv.unread[side] > 0) await Conversation.updateOne({ _id: conv._id }, { $set: { [`unread.${side}`]: 0 } });
  res.json({ meta, messages: msgs.map(messageOut) });
}));

/* POST /api/messages/application/:id  { text }  (UC-14 steps 6 and 7) */
router.post('/application/:id', sendLimiter, asyncHandler(async (req, res) => {
  const app = await loadApplication(req);
  if (app.status === 'withdrawn') throw new HttpError(409, 'This application was withdrawn, so the conversation is read-only.');
  const { errors, data } = validateMessage(req.body);
  if (Object.keys(errors).length) throw new HttpError(400, errors.text, errors);

  let conv = await Conversation.findOne({ application: app._id });
  if (!conv) {
    try { conv = await Conversation.create({ application: app._id, student: app.student._id, company: app.company._id, internship: app.internship ? app.internship._id : app.internship }); }
    catch (e) { if (e.code === 11000) conv = await Conversation.findOne({ application: app._id }); else throw e; }
  }
  const msg = await Message.create({ conversation: conv._id, sender: req.user._id, senderRole: roleOf(req.user), senderName: req.user.name, text: data.text });
  const other = req.user.role === 'student' ? 'company' : 'student';
  await Conversation.updateOne({ _id: conv._id }, {
    $set: { lastMessage: { text: data.text.slice(0, 120), at: msg.createdAt, from: roleOf(req.user) } },
    $inc: { [`unread.${other}`]: 1 }
  });
  // FR-45: notify the other side (one unread notification per conversation, refreshed by newer messages)
  const title = app.internship ? app.internship.title : 'an internship';
  const link = `messages.html?app=${app._id}`;
  if (req.user.role === 'student') {
    await notifyUsers(await companyStaffIds(app.company._id), { type: 'message', text: `New message from ${req.user.name} about ${title}.`, link, application: app._id, dedupe: true });
  } else {
    await notifyUsers([app.student._id], { type: 'message', text: `New message from ${app.company.name} about ${title}.`, link, application: app._id, dedupe: true });
  }
  res.status(201).json({ message: messageOut(msg) });
}));

module.exports = router;
