/* Converts Mongo documents into the exact shapes the existing frontend already uses. */
const { ymd, todayStr } = require('./utils');

const idOf = v => (v && v._id ? String(v._id) : v ? String(v) : '');

const statusOfCompany = c => (c.verification && c.verification.status) || (c.verified ? 'approved' : 'unverified');
const companyOut = c => (c && c.name)
  ? { id: String(c._id), name: c.name, initials: c.initials, color: c.color, about: c.about || '',
      verificationStatus: statusOfCompany(c), verified: statusOfCompany(c) === 'approved',
      rejectionReason: (c.verification && c.verification.rejectionReason) || '' }
  : { id: '', name: 'Unknown company', initials: '?', color: '#777777', verified: false, verificationStatus: 'unverified', about: '', rejectionReason: '' };

const internshipOut = (i, extra = {}) => ({
  id: String(i._id),
  companyId: idOf(i.company),
  title: i.title, category: i.category, location: i.location, mode: i.mode,
  skills: i.skills, paid: i.paid, stipend: i.stipend, duration: i.duration,
  deadline: i.deadline, posted: ymd(i.createdAt), openings: i.openings,
  description: i.description, responsibilities: i.responsibilities,
  qualifications: i.qualifications, preferred: i.preferred, contact: i.contact,
  eligibility: i.eligibility || '', minCgpa: i.minCgpa ?? null,
  status: i.status,
  closed: i.status === 'closed' || i.deadline < todayStr(), // FR-25
  deleted: !!i.deleted,
  hidden: !!(i.moderation && i.moderation.hidden),
  moderationReason: (i.moderation && i.moderation.reason) || '',
  company: companyOut(i.company),
  ...extra
});

const applicationOut = (a, { withApplicant = false } = {}) => {
  const out = {
    id: String(a._id),
    internshipId: idOf(a.internship),
    studentId: idOf(a.student),
    companyId: idOf(a.company),
    status: a.status,
    appliedAt: ymd(a.createdAt),
    updatedAt: ymd(a.updatedAt),
    interviewAt: a.interviewAt || null,
    hasResume: !!(a.resume && a.resume.storedName),
    resumeName: a.resume && a.resume.originalName ? a.resume.originalName : '',
    internship: a.internship && a.internship.title ? internshipOut(a.internship) : null
  };
  if (withApplicant) {
    const p = a.applicant || {};
    out.applicant = {
      name: p.name, email: p.email, phone: p.phone, university: p.university, degree: p.degree,
      cgpa: p.cgpa, skills: p.skills || [], coverNote: p.coverNote || ''
    };
  }
  return out;
};

module.exports = { companyOut, internshipOut, applicationOut };
