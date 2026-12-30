const { Schema, model } = require('mongoose');

/* One conversation per application (SRS UC-14: "Messages are linked to one application") */
const conversationSchema = new Schema({
  application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
  student: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  internship: { type: Schema.Types.ObjectId, ref: 'Internship', required: true },
  lastMessage: { text: String, at: Date, from: String },
  // Unread counters for each side. "company" is shared by the company's staff.
  unread: {
    student: { type: Number, default: 0, min: 0 },
    company: { type: Number, default: 0, min: 0 }
  }
}, { timestamps: true });

module.exports = model('Conversation', conversationSchema);
