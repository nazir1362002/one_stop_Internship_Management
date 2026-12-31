const { Schema, model } = require('mongoose');

/* SRS NFR-14: administrator actions are recorded with the date and the administrator account */
const auditLogSchema = new Schema({
  admin: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  adminName: { type: String, required: true },
  action: { type: String, required: true }, // e.g. "Approved company"
  target: { type: String, default: '' },    // e.g. the company or user name
  details: { type: String, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

auditLogSchema.index({ createdAt: -1 });
module.exports = model('AuditLog', auditLogSchema);
