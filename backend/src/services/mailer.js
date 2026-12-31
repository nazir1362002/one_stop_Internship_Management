/* Optional email. Nothing here may break a request: with no SMTP settings (or if the
   "nodemailer" package is missing) the message is only written to the server log. */
const config = require('../config');

let transporter = null;
function getTransport() {
  if (!config.smtp.host) return null;
  if (transporter) return transporter;
  try {
    const nodemailer = require('nodemailer'); // loaded only when email is configured
    transporter = nodemailer.createTransport({
      host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined
    });
    return transporter;
  } catch (e) {
    console.warn('[mail] SMTP is configured but the "nodemailer" package is not installed. Run npm install.');
    return null;
  }
}

async function sendMail({ to, subject, text, attachments }) {
  try {
    const t = getTransport();
    if (!t || !to) { console.log(`[mail] not sent (email is not configured): "${subject}" -> ${to || 'nobody'}`); return false; }
    await t.sendMail({ from: config.smtp.from, to, subject, text, attachments });
    return true;
  } catch (e) {
    console.error('[mail] could not send:', e.message);
    return false;
  }
}

module.exports = { sendMail };
