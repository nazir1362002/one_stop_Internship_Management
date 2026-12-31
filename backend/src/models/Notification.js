const { Schema, model } = require('mongoose');

/* In-system notifications (SRS FR-45, FR-46). One document per recipient. */
const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  // received = a company got a new application; status/interview = a student's application changed;
  // message = a new chat message (one unread notification per conversation, see services/notify.js)
  type: { type: String, enum: ['received', 'status', 'interview', 'message', 'verification', 'moderation'], required: true },
  text: { type: String, required: true, maxlength: 300 },
  link: { type: String, default: '' }, // relative page inside the site, written by the server only
  application: { type: Schema.Types.ObjectId, ref: 'Application', default: null },
  read: { type: Boolean, default: false }
}, { timestamps: true });

notificationSchema.index({ user: 1, read: 1, updatedAt: -1 });
// Old notifications clean themselves up after 90 days
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

module.exports = model('Notification', notificationSchema);
