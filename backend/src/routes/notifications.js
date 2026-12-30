const express = require('express');
const Notification = require('../models/Notification');
const { HttpError, asyncHandler, isValidId } = require('../utils');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect); // every notification belongs to exactly one user, so only that user can see or change it

const out = n => ({ id: String(n._id), type: n.type, text: n.text, link: n.link || '', read: n.read, at: n.updatedAt.toISOString() });

/* GET /api/notifications?limit=50  (newest first, includes the unread total) */
router.get('/', asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const [list, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(limit),
    Notification.countDocuments({ user: req.user._id, read: false })
  ]);
  res.json({ notifications: list.map(out), unread });
}));

/* GET /api/notifications/unread-count  (badge in the navigation bar) */
router.get('/unread-count', asyncHandler(async (req, res) => {
  res.json({ count: await Notification.countDocuments({ user: req.user._id, read: false }) });
}));

/* POST /api/notifications/read-all */
router.post('/read-all', asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
  res.json({ ok: true });
}));

/* PATCH /api/notifications/:id/read */
router.patch('/:id/read', asyncHandler(async (req, res) => {
  const r = isValidId(req.params.id) ? await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { $set: { read: true } }) : null;
  if (!r || r.matchedCount === 0) throw new HttpError(404, 'Notification not found.');
  res.json({ ok: true });
}));

/* DELETE /api/notifications  (clear all of my notifications) */
router.delete('/', asyncHandler(async (req, res) => {
  await Notification.deleteMany({ user: req.user._id });
  res.json({ ok: true });
}));

module.exports = router;
