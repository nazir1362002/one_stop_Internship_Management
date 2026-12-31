const { Schema, model } = require('mongoose');

const companySchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  initials: { type: String, default: '?' },
  color: { type: String, default: '#2f5d3a' },
  about: { type: String, default: '', maxlength: 1000 },
  // Kept in sync with verification.status === 'approved' (older code and the public pages read this)
  verified: { type: Boolean, default: false },
  /* SRS UC-02 / UC-16: a company must be approved by an administrator before it can do anything.
     unverified = registered, documents not submitted yet | pending = submitted, waiting for the admin
     approved = may post internships, see applicants and message students | rejected = admin gave a reason, company may fix and resubmit */
  verification: {
    status: { type: String, enum: ['unverified', 'pending', 'approved', 'rejected'], default: 'unverified' },
    details: { registrationNumber: String, phone: String, address: String, website: String },
    documents: [{
      docType: String, originalName: String, storedName: String, size: Number, mimetype: String,
      uploadedAt: { type: Date, default: Date.now }
    }],
    submittedAt: Date,
    reviewedAt: Date,
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: { type: String, default: '' }
  }
}, { timestamps: true });

module.exports = model('Company', companySchema);
