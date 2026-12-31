const { CATEGORIES, MODES } = require('./constants');
const { str, todayStr } = require('./utils');

const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const normalizeDateStr = v => {
  let year, month, day;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (match) [, year, month, day] = match;
  else {
    match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
    if (!match) return null;
    [, month, day, year] = match;
  }

  year = Number(year); month = Number(month); day = Number(day);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
const isDateStr = v => {
  return normalizeDateStr(v) !== null;
};
const toList = (v, sep) => {
  if (Array.isArray(v)) return v.map(x => str(x)).filter(Boolean);
  return str(v).split(sep).map(s => s.trim()).filter(Boolean);
};

/* Registration (UC-01 / UC-02) */
function validateRegister(b) {
  const errors = {};
  const role = str(b.role), name = str(b.name), email = str(b.email).toLowerCase(), company = str(b.company);
  const password = typeof b.password === 'string' ? b.password : '';
  if (!['student', 'recruiter'].includes(role)) errors.role = 'Choose Student or Company.';
  if (name.length < 2) errors.name = 'Please enter your full name.';
  if (role === 'recruiter' && company.length < 2) errors.company = 'Please enter your company name.';
  if (!isEmail(email)) errors.email = 'Please enter a valid email address.';
  if (password.length < 8) errors.password = 'Password is too short (minimum 8 characters).';
  if (typeof b.confirm === 'string' && b.confirm !== password) errors.confirm = 'Passwords do not match.';
  return { errors, data: { role, name, email, company, password } };
}

/* Internship posting (UC-10, FR-29 to FR-31). Used for create and edit. */
function validateInternship(b, { existingDeadline } = {}) {
  const errors = {};
  const d = {
    title: str(b.title), category: str(b.category), location: str(b.location), mode: str(b.mode),
    duration: str(b.duration), deadline: str(b.deadline), contact: str(b.contact),
    description: str(b.description), eligibility: str(b.eligibility),
    skills: toList(b.skills, ','), responsibilities: toList(b.responsibilities, '\n'),
    qualifications: toList(b.qualifications, '\n'), preferred: toList(b.preferred, '\n')
  };
  if (d.title.length < 4) errors.title = 'Use at least 4 characters.';
  if (d.title.length > 120) errors.title = 'Keep the title under 120 characters.';
  if (!CATEGORIES.includes(d.category)) errors.category = 'Choose a category.';
  if (!d.location) errors.location = 'This field is required.';
  if (!MODES.includes(d.mode)) errors.mode = 'Choose a work arrangement.';
  if (!d.duration) errors.duration = 'This field is required.';
  else if (!(parseInt(d.duration, 10) >= 1)) errors.duration = 'Start with a number of months, for example "3 months".';
  if (!d.contact) errors.contact = 'This field is required.';
  if (!d.description) errors.description = 'This field is required.';
  if (d.description.length > 3000) errors.description = 'Keep the description under 3000 characters.';
  if (!d.skills.length) errors.skills = 'Add at least one skill.';
  if (!d.responsibilities.length) errors.responsibilities = 'Add at least one responsibility.';
  if (!d.qualifications.length) errors.qualifications = 'Add at least one qualification.';

  // FR-30: paid or unpaid must be chosen explicitly
  const payRaw = str(String(b.paid === true ? 'Paid' : b.paid === false ? 'Unpaid' : b.paid ?? b.payType ?? ''));
  if (/^(paid|true)$/i.test(payRaw)) d.paid = true;
  else if (/^(unpaid|false)$/i.test(payRaw)) d.paid = false;
  else errors.payType = 'Please choose Paid or Unpaid.';
  const stipendRaw = b.stipend === undefined || b.stipend === null || b.stipend === '' ? 0 : Number(b.stipend);
  if (!(stipendRaw >= 0) || Number.isNaN(stipendRaw)) errors.stipend = 'Enter 0 or a positive number.';
  d.stipend = d.paid ? stipendRaw : 0;

  const openings = b.openings === undefined || b.openings === '' ? 1 : Number(b.openings);
  if (!Number.isInteger(openings) || openings < 1) errors.openings = 'At least 1 opening.';
  d.openings = openings;

  // FR-31: eligibility is optional; no CGPA shown if the company enters none
  if (b.minCgpa === undefined || b.minCgpa === null || b.minCgpa === '') d.minCgpa = null;
  else {
    const c = Number(b.minCgpa);
    if (Number.isNaN(c) || c < 0 || c > 4) errors.minCgpa = 'Enter a CGPA between 0 and 4.00.';
    else d.minCgpa = c;
  }

  if (!isDateStr(d.deadline)) errors.deadline = 'Choose a valid deadline date.';
  else if (d.deadline < todayStr() && d.deadline !== existingDeadline) errors.deadline = 'Deadline cannot be in the past.';

  return { errors, data: d };
}

/* Application form (UC-08, FR-22, FR-23) */
function validateApplication(b) {
  const errors = {};
  const d = {
    name: str(b.name), phone: str(b.phone), university: str(b.university), degree: str(b.degree),
    skills: toList(b.skills, ','), coverNote: str(b.coverNote).slice(0, 1000)
  };
  if (d.name.length < 2) errors.name = 'Enter your full name.';
  if (!/^[+()\d\s-]{7,20}$/.test(d.phone)) errors.phone = 'Enter a valid phone number.';
  if (!d.university) errors.university = 'Enter your university.';
  if (!d.degree) errors.degree = 'Enter your program of study.';
  const cg = str(String(b.cgpa ?? ''));
  const cgpa = cg === '' ? NaN : Number(cg);
  if (Number.isNaN(cgpa) || cgpa < 0 || cgpa > 4) errors.cgpa = 'Enter your CGPA on the 4.00 scale.';
  d.cgpa = cgpa;
  if (!d.skills.length) errors.skills = 'Add at least one skill.';
  return { errors, data: d };
}

module.exports = { isEmail, isDateStr, validateRegister, validateInternship, validateApplication };

/* Message text (FR-44) */
function validateMessage(b) {
  const text = b && typeof b.text === 'string' ? b.text.replace(/\r\n/g, '\n').trim() : '';
  const errors = {};
  if (!text) errors.text = 'Please write a message first.';
  else if (text.length > 1000) errors.text = 'Messages can be up to 1000 characters.';
  return { errors, data: { text } };
}
module.exports.validateMessage = validateMessage;

/* Company verification details submitted together with the documents (UC-02, UC-16) */
function validateVerificationDetails(b) {
  const errors = {};
  const d = { registrationNumber: str(b && b.registrationNumber), phone: str(b && b.phone), address: str(b && b.address), website: str(b && b.website) };
  if (d.registrationNumber.length < 3 || d.registrationNumber.length > 60) errors.registrationNumber = 'Enter your trade licence or registration number.';
  if (!/^[+()\d\s-]{7,20}$/.test(d.phone)) errors.phone = 'Enter a valid phone number.';
  if (d.address.length < 5 || d.address.length > 250) errors.address = 'Enter your office address.';
  if (d.website && !/^https?:\/\/\S+\.\S+$/.test(d.website)) errors.website = 'The website must start with http:// or https://';
  return { errors, data: d };
}

/* A reason is required when something is rejected or hidden (FR-47, FR-49) */
function validateReason(b, min = 10, max = 500) {
  const reason = str(b && b.reason);
  const errors = {};
  if (reason.length < min) errors.reason = `Please explain the reason (at least ${min} characters).`;
  else if (reason.length > max) errors.reason = `Keep the reason under ${max} characters.`;
  return { errors, data: { reason } };
}
module.exports.validateVerificationDetails = validateVerificationDetails;
module.exports.validateReason = validateReason;
