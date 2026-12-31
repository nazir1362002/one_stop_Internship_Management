require('dotenv').config();

const path = require('path');

const config = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/one_stop_internship',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || '*',
  maxResumeBytes: 10 * 1024 * 1024, // SRS FR-12: 10 MB
  maxVerificationDocBytes: 5 * 1024 * 1024,
  verificationDir: path.join(__dirname, '..', 'uploads', 'verification'),
  // Optional email (company documents to the admin, decisions to the company). Leave SMTP_HOST empty to disable.
  adminEmail: process.env.ADMIN_EMAIL || '',
  smtp: {
    host: process.env.SMTP_HOST || '', port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'One Stop Find Internship <no-reply@onestop.local>'
  }
};

if (!process.env.JWT_SECRET) {
  console.warn('[warn] JWT_SECRET is not set. Using an insecure development secret.');
}
module.exports = config;
