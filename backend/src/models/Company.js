const { Schema, model } = require('mongoose');

const companySchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  initials: { type: String, default: '?' },
  color: { type: String, default: '#2f5d3a' },
  about: { type: String, default: '', maxlength: 1000 },
  // SRS UC-02: new companies start as "Pending verification"
  verified: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = model('Company', companySchema);
