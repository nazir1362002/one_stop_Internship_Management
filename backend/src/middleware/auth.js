const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { HttpError, asyncHandler } = require('../utils');

/* Verifies the JWT and loads the user. The role always comes from the database, never from the token. */
const protect = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) throw new HttpError(401, 'Please log in first.');
  let payload;
  try { payload = jwt.verify(token, config.jwtSecret); }
  catch { throw new HttpError(401, 'Your session has expired. Please log in again.'); }
  const user = await User.findById(payload.sub).populate('company');
  if (!user) throw new HttpError(401, 'Account not found. Please log in again.');
  if (user.suspended) throw new HttpError(403, 'This account is suspended.');
  req.user = user;
  next();
});

/* NFR-09: users can only use the endpoints that belong to their role */
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : next(new HttpError(403, 'You do not have permission to do this.'));

const requireCompany = (req, res, next) =>
  req.user.company && req.user.company._id ? next() : next(new HttpError(403, 'Your account has no company.'));

/* Like protect, but anonymous visitors are allowed. Used by pages that are public but show more to the owner or an admin. */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(h.slice(7), config.jwtSecret);
      const user = await User.findById(payload.sub).populate('company');
      if (user && !user.suspended) req.user = user;
    } catch { /* an invalid token simply means "not logged in" */ }
  }
  next();
});

/* SRS NFR-04: a company can only post internships, see applicants and message students after an administrator approved it */
const isApproved = company => !!(company && company.verification && company.verification.status === 'approved');
const requireApprovedCompany = (req, res, next) => isApproved(req.user.company)
  ? next()
  : next(new HttpError(403, 'Your company is not approved yet. An administrator must approve your documents before you can do this.', undefined, 'COMPANY_NOT_APPROVED'));

module.exports = { protect, optionalAuth, requireRole, requireCompany, requireApprovedCompany, isApproved };
