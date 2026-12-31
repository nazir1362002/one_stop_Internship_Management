const mongoose = require('mongoose');

class HttpError extends Error {
  constructor(status, message, errors, code) {
    super(message);
    this.status = status;
    this.code = code || undefined; // machine-readable reason, e.g. COMPANY_NOT_APPROVED
    this.errors = errors || undefined; // { fieldName: 'message' } so the UI can show it next to the field
  }
}

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const pad = n => String(n).padStart(2, '0');
const ymd = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const todayStr = () => ymd(new Date());
const nowLocalStr = () => { const d = new Date(); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const isValidId = id => typeof id === 'string' && mongoose.isValidObjectId(id) && /^[a-f\d]{24}$/i.test(id);
// Query-string values can be objects (?a[$ne]=1). Only ever accept plain strings.
const str = v => (typeof v === 'string' ? v.trim() : '');
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { HttpError, asyncHandler, ymd, todayStr, nowLocalStr, isValidId, str, escapeRegex };
