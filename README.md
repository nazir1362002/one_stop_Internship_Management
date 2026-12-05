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
| Student | student@demo.test (Maya, already has 2 applications) |
| Recruiter | recruiter@demo.test (Paperplane Studio) |
| Recruiter | priya@demo.test (Greenbyte Labs) |
| Admin | admin@demo.test |

The login page also has one-click buttons for these accounts.

## What runs on the real backend
- **Module 1: Internship Posting and Management** (recruiter): post, edit, close/reopen, delete, application counts.
- **Module 2: Student Application and Tracking**: search/filter from the database, apply with resume upload, "My Applications" with live statuses, withdraw.
- Applicant review and status updates by the company (the link between the two modules).
- Authentication with roles (register, login, JWT, role-based access).

Still simulated in the browser (not part of the two modules): messages, notifications, saved list, student profile page, admin dashboard.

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
