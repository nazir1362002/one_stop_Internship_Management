const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const Company = require('../models/Company');
const { COLORS } = require('../constants');
const { HttpError, asyncHandler, str } = require('../utils');
const { validateRegister, isEmail } = require('../validators');
const { protect } = require('../middleware/auth');

const router = express.Router();
const sign = user => jwt.sign({ sub: String(user._id) }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

/* POST /api/auth/register  (FR-01, FR-03, FR-04) */
router.post('/register', asyncHandler(async (req, res) => {
  const { errors, data } = validateRegister(req.body || {});
  if (Object.keys(errors).length) throw new HttpError(400, 'Please check the highlighted fields.', errors);
  if (await User.exists({ email: data.email })) throw new HttpError(409, 'This email is already registered.', { email: 'This email is already registered.' });

  let company = null;
  if (data.role === 'recruiter') {
    const count = await Company.countDocuments();
    company = await Company.create({
      name: data.company,
      initials: data.company.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(),
      color: COLORS[count % COLORS.length],
      about: 'New company awaiting verification.',
      verified: false // "Pending verification" until an administrator approves
    });
  }
  let user;
  try {
    user = await User.create({
      name: data.name, email: data.email, role: data.role,
      passwordHash: await bcrypt.hash(data.password, 10), company: company ? company._id : undefined
    });
  } catch (e) {
    if (company) await Company.deleteOne({ _id: company._id });
    throw e;
  }
  if (company) user.company = company;
  res.status(201).json({ token: sign(user), user: user.toClient() });
}));

/* POST /api/auth/login  (FR-05 to FR-08) */
router.post('/login', asyncHandler(async (req, res) => {
  const email = str(req.body && req.body.email).toLowerCase();
  const password = req.body && typeof req.body.password === 'string' ? req.body.password : '';
  const role = str(req.body && req.body.role);
  const errors = {};
  if (!isEmail(email)) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Enter your password.';
  if (Object.keys(errors).length) throw new HttpError(400, 'Please check the highlighted fields.', errors);

  const user = await User.findOne({ email }).select('+passwordHash').populate('company');
  // Same message for "no such email" and "wrong password" so accounts cannot be guessed
  const bad = new HttpError(401, 'Incorrect email or password.', { password: 'Incorrect email or password.' });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw bad;
  if (user.suspended) throw new HttpError(403, 'This account is suspended by an administrator.', { email: 'This account is suspended by an administrator.' });
  if (role && user.role !== 'admin' && user.role !== role) {
    const m = `This email belongs to a ${user.role === 'student' ? 'student' : 'company'} account. Switch the account type above.`;
    throw new HttpError(403, m, { email: m });
  }
  res.json({ token: sign(user), user: user.toClient() });
}));

/* GET /api/auth/me */
router.get('/me', protect, (req, res) => res.json({ user: req.user.toClient() }));

module.exports = router;
