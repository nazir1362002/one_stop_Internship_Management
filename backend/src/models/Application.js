const { Schema, model } = require('mongoose');
const { STATUSES } = require('../constants');

const applicationSchema = new Schema({
  internship: { type: Schema.Types.ObjectId, ref: 'Internship', required: true },
  student: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  status: { type: String, enum: STATUSES, default: 'applied' },
  interviewAt: { type: String, default: null }, // 'YYYY-MM-DDTHH:mm' (local time, as entered)
  // Snapshot of what the student entered, so the company sees it exactly as submitted (FR-38)
  applicant: {
    name: String, email: String, phone: String, university: String, degree: String,
    cgpa: Number, skills: [String], coverNote: String
  },
  resume: { originalName: String, storedName: String, size: Number, mimetype: String },
  history: [{ status: String, at: Date, _id: false }]
}, { timestamps: true });

// FR-24: one application per student per internship, enforced by the database itself
applicationSchema.index({ internship: 1, student: 1 }, { unique: true });

module.exports = model('Application', applicationSchema);
