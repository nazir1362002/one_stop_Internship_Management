# One Stop Find Internship: Full-Stack Version

HTML + CSS + vanilla JavaScript frontend (modern teal-and-navy theme), **Node.js + Express + MongoDB** backend.

```
OneStop-Internship/
  frontend/   the existing pages (css/, js/, *.html), now calling the API
  backend/    Express REST API, Mongoose models, seed script
  README.md
```

## Run it (about 3 minutes)

1. Install **Node.js 18+** and **MongoDB Community** (or create a free MongoDB Atlas cluster).
2. Start MongoDB (a local install usually runs as a service on `mongodb://127.0.0.1:27017`).
3. In a terminal:
   ```
   cd backend
   npm install
   npm run seed      # creates demo users, companies, internships, applications
   npm start
   ```
4. Open **http://localhost:5000** (the backend also serves the frontend, so there is nothing else to start).

Using Atlas? Put your connection string in `backend/.env` as `MONGODB_URI=...`.

## Demo accounts (password for all: `demo1234`)
| Role | Email |
|---|---|
| Student | student@demo.test (Maya, 2 applications, 1 unread message, 3 alerts) |
| Recruiter | recruiter@demo.test (Paperplane Studio, has 1 unread message) |
| Recruiter | priya@demo.test (Greenbyte Labs) |
| Admin | admin@demo.test |

The login page also has one-click buttons for these accounts.

## What runs on the real backend
- **Module 1: Internship Posting and Management** (recruiter): post, edit, close/reopen, delete, application counts.
- **Module 2: Student Application and Tracking**: search/filter from the database, apply with resume upload, "My Applications" with live statuses, withdraw.
- **Module 3: In-System Messaging**: one conversation per application, unread badges, new messages appear within about 5 seconds, private to the student and the company.
- **Module 4: Notifications**: students and companies are alerted about new applications, status changes, interviews and messages (Alerts badge, toast, notifications page).
- Applicant review and status updates by the company (the link between the two modules).
- Authentication with roles (register, login, JWT, role-based access).

Still simulated in the browser (not part of these modules): saved list, student profile page, admin dashboard.

See `OneStop_Modules_Documentation.docx` for the full module description, API reference and demo script.

## Useful settings (`backend/.env`)
| Variable | Meaning |
|---|---|
| `PORT` | server port, default 5000 |
| `MONGODB_URI` | database connection string |
| `JWT_SECRET` | change this for anything beyond a demo |
| `REQUIRE_COMPANY_VERIFICATION` | `true` = students only see internships of verified companies |
| `CLIENT_ORIGIN` | only needed if the frontend is opened from another port (e.g. Live Server) |

Running the frontend from VS Code Live Server also works: it calls the API at `http://localhost:5000/api`.

validators.js//Fix date format error//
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
  const deadlineInput = str(b.deadline);
  const d = {
    title: str(b.title), category: str(b.category), location: str(b.location), mode: str(b.mode),
    duration: str(b.duration), deadline: normalizeDateStr(deadlineInput) || deadlineInput, contact: str(b.contact),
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
