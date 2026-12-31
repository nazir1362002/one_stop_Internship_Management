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
   npm install       # run again after updating: a new package (nodemailer) was added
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
| Admin | admin@demo.test (the only administrator; nobody can register as admin) |
| Company waiting for approval | retro@demo.test (Retro Rocket Media, documents submitted, locked until the admin approves) |
| Company rejected | blue@demo.test (Blue Nile Traders, sees the reason and can resubmit) |

The login page also has one-click buttons for these accounts.

## What runs on the real backend
- **Module 1: Internship Posting and Management** (recruiter): post, edit, close/reopen, delete, application counts.
- **Module 2: Student Application and Tracking**: search/filter from the database, apply with resume upload, "My Applications" with live statuses, withdraw.
- **Module 3: In-System Messaging**: one conversation per application, unread badges, new messages appear within about 5 seconds, private to the student and the company.
- **Module 5: Administration and Company Verification**: a company can register but cannot post, see applicants or message students until an admin approves the documents it uploads. The admin approves or rejects (with a reason), manages users and moderates internships.
- **Module 4: Notifications**: students and companies are alerted about new applications, status changes, interviews and messages (Alerts badge, toast, notifications page).
- Applicant review and status updates by the company (the link between the two modules).
- Authentication with roles (register, login, JWT, role-based access).

Still simulated in the browser (not part of these modules): saved list and the student profile page.

See `OneStop_Modules_Documentation.docx` for the full module description, API reference and demo script.

## Useful settings (`backend/.env`)
| Variable | Meaning |
|---|---|
| `PORT` | server port, default 5000 |
| `MONGODB_URI` | database connection string |
| `JWT_SECRET` | change this for anything beyond a demo |
| `ADMIN_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | optional: email the company documents to the admin and the decision to the company. Leave `SMTP_HOST` empty to switch email off; everything still works inside the system |
| `CLIENT_ORIGIN` | only needed if the frontend is opened from another port (e.g. Live Server) |

Running the frontend from VS Code Live Server also works: it calls the API at `http://localhost:5000/api`.
