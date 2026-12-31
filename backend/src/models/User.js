const { Schema, model } = require('mongoose');

const resumeSchema = new Schema({
  originalName: String, storedName: String, size: Number, mimetype: String
}, { _id: false });

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false }, // never returned by default (NFR-08)
  role: { type: String, enum: ['student', 'recruiter', 'admin'], required: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company' },
  suspended: { type: Boolean, default: false },
  // Last details used on an application, used to pre-fill the next one
  profile: {
    phone: String, university: String, degree: String, cgpa: Number, skills: [String]
  },
  resume: resumeSchema // one active resume at a time (SRS UC-04 business rule)
}, { timestamps: true });

userSchema.methods.toClient = function () {
  const co = this.company && this.company.name ? this.company : null;
  const p = this.profile || {};
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    companyId: this.company ? String(this.company._id || this.company) : undefined,
    company: co ? {
      id: String(co._id), name: co.name, initials: co.initials, color: co.color, about: co.about || '',
      verificationStatus: (co.verification && co.verification.status) || 'unverified',
      verified: !!(co.verification && co.verification.status === 'approved'),
      rejectionReason: (co.verification && co.verification.rejectionReason) || ''
    } : undefined,
    hasResume: !!(this.resume && this.resume.storedName),
    resumeName: this.resume && this.resume.originalName ? this.resume.originalName : '',
    profile: { phone: p.phone || '', university: p.university || '', degree: p.degree || '', cgpa: p.cgpa ?? null, skills: p.skills || [] }
  };
};

module.exports = model('User', userSchema);
