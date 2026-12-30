/* Creating notifications. A failure here must never break the action that caused it
   (for example, an application must still be saved even if its notification fails). */
const Notification = require('../models/Notification');
const User = require('../models/User');

const STATUS_LABELS = {
  applied: 'Applied', review: 'Under Review', shortlisted: 'Shortlisted',
  interview: 'Interview', selected: 'Selected', rejected: 'Rejected', withdrawn: 'Withdrawn'
};

/* Text shown to the student when the company changes a status (FR-45) */
function statusText({ title, company, status, interviewAt }) {
  if (status === 'interview') {
    const when = interviewAt ? new Date(interviewAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    return `Interview invitation: ${title} at ${company}${when ? ` on ${when}` : ''}.`;
  }
  return `Your ${title} application at ${company} is now ${STATUS_LABELS[status] || status}.`;
}

/* Ids of every staff account of a company; the company side of the platform is shared by its staff */
async function companyStaffIds(companyId) {
  const staff = await User.find({ company: companyId, role: 'recruiter', suspended: { $ne: true } }).select('_id');
  return staff.map(u => u._id);
}

/* Sends one notification to each user. With dedupe, an existing UNREAD notification of the same
   type for the same application is refreshed instead of adding another one (keeps chats tidy). */
async function notifyUsers(userIds, { type, text, link = '', application = null, dedupe = false }) {
  try {
    const ids = [...new Set((userIds || []).map(String))];
    for (const user of ids) {
      if (dedupe) {
        const updated = await Notification.findOneAndUpdate({ user, type, application, read: false }, { $set: { text, link } });
        if (updated) continue;
      }
      await Notification.create({ user, type, text: String(text).slice(0, 300), link, application });
    }
  } catch (err) {
    console.error('[notify] could not create notification:', err.message);
  }
}

module.exports = { notifyUsers, companyStaffIds, statusText, STATUS_LABELS };
