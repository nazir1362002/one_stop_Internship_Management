const { Schema, model } = require('mongoose');
const { CATEGORIES, MODES } = require('../constants');

const internshipSchema = new Schema({
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, enum: CATEGORIES, required: true },
  location: { type: String, required: true, trim: true },
  mode: { type: String, enum: MODES, required: true },
  skills: { type: [String], default: [] },
  // FR-30 / NFR-05: paid or unpaid is mandatory and stored exactly as the company entered it
  paid: { type: Boolean, required: true },
  stipend: { type: Number, default: 0, min: 0 },
  duration: { type: String, required: true },
  durationMonths: { type: Number, default: 0 }, // derived, used by the duration filter
  deadline: { type: String, required: true, index: true }, // 'YYYY-MM-DD'
  openings: { type: Number, default: 1, min: 1 },
  description: { type: String, required: true, maxlength: 3000 },
  responsibilities: { type: [String], default: [] },
  qualifications: { type: [String], default: [] },
  preferred: { type: [String], default: [] },
  contact: { type: String, required: true },
  eligibility: { type: String, default: '' },
  minCgpa: { type: Number, default: null, min: 0, max: 4 },
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
  deleted: { type: Boolean, default: false }, // soft delete keeps old applications readable
  // FR-49: an administrator can hide a posting that breaks the rules; the company sees the reason
  moderation: {
    hidden: { type: Boolean, default: false },
    reason: { type: String, default: '' },
    by: { type: Schema.Types.ObjectId, ref: 'User' },
    at: Date
  }
}, { timestamps: true });

internshipSchema.pre('save', function (next) {
  this.durationMonths = parseInt(this.duration, 10) || 0;
  next();
});

module.exports = model('Internship', internshipSchema);
