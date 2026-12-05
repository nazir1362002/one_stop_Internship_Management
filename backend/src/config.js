require('dotenv').config();

const config = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/one_stop_internship',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  requireVerification: process.env.REQUIRE_COMPANY_VERIFICATION === 'true',
  clientOrigin: process.env.CLIENT_ORIGIN || '*',
  maxResumeBytes: 10 * 1024 * 1024 // SRS FR-12: 10 MB
};

if (!process.env.JWT_SECRET) {
  console.warn('[warn] JWT_SECRET is not set. Using an insecure development secret.');
}
module.exports = config;
