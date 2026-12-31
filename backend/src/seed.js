/* Loads demo accounts and sample data:  npm run seed
   WARNING: this deletes all users, companies, internships and applications first. */
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const config = require('./config');
const User = require('./models/User');
const Company = require('./models/Company');
const Internship = require('./models/Internship');
const Application = require('./models/Application');
const Conversation = require('./models/Conversation');
const Message = require('./models/Message');
const Notification = require('./models/Notification');
const AuditLog = require('./models/AuditLog');
const { ymd } = require('./utils');

const PASSWORD = 'demo1234';
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const at = (n, hhmm) => `${day(n)}T${hhmm}`;

const T = {
  Design: { r: ['Sketch concepts and layouts', 'Prepare presentation boards', 'Collect feedback from the team'], q: ['Portfolio with 2-3 projects', 'Comfort with design tools'], p: ['Print or motion experience'] },
  Engineering: { r: ['Build and test small features', 'Fix bugs from the backlog', 'Write clear documentation'], q: ['Solid fundamentals in one language', 'Basic Git'], p: ['A personal or class project online'] },
  Marketing: { r: ['Draft posts and captions', 'Track weekly engagement', 'Help plan campaigns'], q: ['Strong writing', 'Curiosity about social platforms'], p: ['Video editing'] },
  Data: { r: ['Clean and explore datasets', 'Build simple dashboards', 'Present findings to the team'], q: ['Spreadsheet and SQL basics', 'Statistics coursework'], p: ['Python or R'] },
  Business: { r: ['Research potential partners', 'Prepare outreach emails', 'Support sales reports'], q: ['Good communication', 'Organised and reliable'], p: ['Prior club or society leadership'] },
  Writing: { r: ['Write blog posts and guides', 'Edit drafts with the team', 'Check facts and sources'], q: ['Clear, correct English', 'Writing samples'], p: ['SEO basics'] }
};

/* Writes a small valid PDF so the demo admin has real files to open */
function samplePdf(title) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 220] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  const stream = `BT /F1 20 Tf 24 130 Td (${title}) Tj 0 -30 Td /F1 11 Tf (Sample document for the demo only. Not a real licence.) Tj ET`;
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return out;
}
const writeSample = (title) => {
  fs.mkdirSync(config.verificationDir, { recursive: true });
  const stored = 'seed-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.pdf';
  fs.writeFileSync(path.join(config.verificationDir, stored), samplePdf(title));
  return { docType: title, originalName: stored.replace('seed-', ''), storedName: stored, size: fs.statSync(path.join(config.verificationDir, stored)).size, mimetype: 'application/pdf' };
};
const approved = () => ({ status: 'approved', reviewedAt: new Date(), documents: [] });

(async () => {
  await mongoose.connect(config.mongoUri);
  await Promise.all([User, Company, Internship, Application, Conversation, Message, Notification, AuditLog].map(m => m.deleteMany({})));

  const [c1, c2, c3, c4, c5] = await Company.create([
    { name: 'Paperplane Studio', initials: 'PS', color: '#e5412d', verified: true, verification: approved(), about: 'A fictional design studio making playful brand work for local businesses.' },
    { name: 'Greenbyte Labs', initials: 'GL', color: '#2f5d3a', verified: true, verification: approved(), about: 'A fictional climate-tech startup building energy dashboards.' },
    // Waiting for the admin: documents submitted, internships stay hidden until approval
    { name: 'Retro Rocket Media', initials: 'RR', color: '#7c3aed', verified: false, about: 'A fictional marketing collective with a love for the 90s.',
      verification: { status: 'pending', submittedAt: new Date(Date.now() - 3 * 3600e3),
        details: { registrationNumber: 'TL-2026-04417', phone: '01711223344', address: 'House 12, Road 5, Banani, Dhaka', website: 'https://retrorocket.example.com' },
        documents: [writeSample('Trade licence'), writeSample('TIN certificate')] } },
    { name: 'Lighthouse Analytics', initials: 'LA', color: '#2f7a76', verified: true, verification: approved(), about: 'A fictional data consultancy helping small firms decide with numbers.' },
    // Rejected: shows the reason and the resubmit flow
    { name: 'Blue Nile Traders', initials: 'BN', color: '#2563eb', verified: false, about: 'A fictional trading company.',
      verification: { status: 'rejected', submittedAt: new Date(Date.now() - 2 * 86400e3), reviewedAt: new Date(Date.now() - 86400e3),
        rejectionReason: 'The trade licence you uploaded has expired. Please upload a current licence and submit again.',
        details: { registrationNumber: 'TL-2019-00231', phone: '01811000111', address: 'Agrabad, Chattogram', website: '' },
        documents: [writeSample('Expired trade licence')] } }
  ]);

  const hash = await bcrypt.hash(PASSWORD, 10);
  const mk = (name, email, role, company) => ({ name, email, role, passwordHash: hash, company });
  const [maya, jordan, admin, arjun, lina, sam, priya] = await User.create([
    mk('Maya Rahman', 'student@demo.test', 'student'),
    mk('Jordan Lee', 'recruiter@demo.test', 'recruiter', c1._id),
    mk('Admin Demo', 'admin@demo.test', 'admin'),
    mk('Arjun Das', 'arjun@demo.test', 'student'),
    mk('Lina Chowdhury', 'lina@demo.test', 'student'),
    mk('Sam Karim', 'sam@demo.test', 'student'),
    mk('Priya Nair', 'priya@demo.test', 'recruiter', c2._id)
  ]);
  await User.create([
    mk('Rafiq Hasan', 'retro@demo.test', 'recruiter', c3._id),
    mk('Nila Akter', 'blue@demo.test', 'recruiter', c5._id)
  ]);

  const i = (co, title, cat, loc, mode, skills, stipend, dur, dl, openings, extra = {}) => ({
    company: co._id, title, category: cat, location: loc, mode, skills, paid: stipend > 0, stipend,
    duration: dur, durationMonths: parseInt(dur, 10), deadline: day(dl), openings,
    description: `Work with a friendly team as a ${title}. You will learn on real projects with a mentor checking in each week.`,
    responsibilities: T[cat].r, qualifications: T[cat].q, preferred: T[cat].p,
    contact: 'Send questions to the hiring team through the platform.', ...extra
  });
  const [i1, i2, i3, i4, i5, i6, i7, i8, i9] = await Internship.create([
    i(c1, 'Brand Design Intern', 'Design', 'Dhaka', 'hybrid', ['Figma', 'Illustration', 'Typography'], 15000, '3 months', 35, 2),
    i(c2, 'Frontend Developer Intern', 'Engineering', 'Remote', 'remote', ['HTML', 'CSS', 'JavaScript'], 20000, '6 months', 21, 3, { minCgpa: 3.0, eligibility: 'Engineering students; skills matter more than grades.' }),
    i(c3, 'Social Media Intern', 'Marketing', 'Chattogram', 'onsite', ['Copywriting', 'Canva'], 0, '2 months', 11, 1),
    i(c1, 'Motion Graphics Intern', 'Design', 'Remote', 'remote', ['After Effects', 'Storyboarding'], 12000, '3 months', 26, 1),
    i(c2, 'Data Analyst Intern', 'Data', 'Dhaka', 'hybrid', ['SQL', 'Excel', 'Python'], 18000, '4 months', 16, 2),
    i(c3, 'Content Writing Intern', 'Writing', 'Remote', 'remote', ['Writing', 'Research', 'SEO'], 8000, '2 months', 31, 2),
    i(c4, 'Business Development Intern', 'Business', 'Sylhet', 'onsite', ['Communication', 'Excel'], 10000, '3 months', 40, 1, { minCgpa: 3.5, eligibility: 'BBA and non-engineering students preferred.' }),
    i(c4, 'Backend Engineering Intern', 'Engineering', 'Dhaka', 'onsite', ['Node.js', 'SQL', 'Git'], 22000, '6 months', 19, 2),
    i(c1, 'UX Research Intern', 'Design', 'Dhaka', 'onsite', ['Interviews', 'Figma', 'Surveys'], 0, '3 months', 22, 1)
  ]);

  const ap = (s, p) => ({ name: s.name, email: s.email, ...p });
  const P = {
    maya: ap(maya, { phone: '01711000001', university: 'BRAC University', degree: 'BSc Computer Science', cgpa: 3.6, skills: ['HTML', 'CSS', 'JavaScript'], coverNote: 'I enjoy building small, friendly web tools.' }),
    arjun: ap(arjun, { phone: '01711000002', university: 'University of Dhaka', degree: 'BA Design', cgpa: 3.4, skills: ['Figma', 'Interviews', 'Surveys'], coverNote: '' }),
    lina: ap(lina, { phone: '01711000003', university: 'North South University', degree: 'BBA Marketing', cgpa: 3.7, skills: ['Illustration', 'Typography', 'After Effects'], coverNote: '' }),
    sam: ap(sam, { phone: '01711000004', university: 'BUET', degree: 'BSc CSE', cgpa: 3.2, skills: ['After Effects', 'Storyboarding', 'SQL', 'Python'], coverNote: '' })
  };
  const A = (internship, student, p, status, interviewAt = null) => ({
    internship: internship._id, student: student._id, company: internship.company, status, interviewAt,
    applicant: p, history: [{ status: 'applied', at: new Date() }, ...(status !== 'applied' ? [{ status, at: new Date() }] : [])]
  });
  const apps = await Application.create([
    A(i1, maya, P.maya, 'review'),
    A(i2, maya, P.maya, 'interview', at(5, '10:00')),
    A(i1, arjun, P.arjun, 'applied'),
    A(i1, lina, P.lina, 'shortlisted'),
    A(i4, sam, P.sam, 'review'),
    A(i9, arjun, P.arjun, 'interview', at(3, '14:00')),
    A(i4, lina, P.lina, 'applied'),
    A(i5, sam, P.sam, 'applied')
  ]);

  /* Two demo conversations (messages are linked to an application) */
  const ago = mins => new Date(Date.now() - mins * 60000);
  const talk = async (application, student, companyDoc, internship, recruiterUser, lines, unread) => {
    const conv = await Conversation.create({ application: application._id, student: student._id, company: companyDoc._id, internship: internship._id, unread });
    let last;
    for (const [from, text, mins] of lines) {
      const sender = from === 'student' ? student : recruiterUser;
      last = await Message.create({ conversation: conv._id, sender: sender._id, senderRole: from, senderName: sender.name, text, createdAt: ago(mins) });
    }
    await Conversation.updateOne({ _id: conv._id }, { $set: { lastMessage: { text: last.text.slice(0, 120), at: last.createdAt, from: last.senderRole } } });
  };
  await talk(apps[1], maya, c2, i2, priya, [
    ['recruiter', 'Hi Maya, thanks for applying. We would like to interview you. Does the date in your application status still suit you?', 180],
    ['student', 'Thank you! Yes, that works for me. Should I prepare anything?', 150],
    ['recruiter', 'Just bring a small project you are proud of. We will talk through it together.', 20]
  ], { student: 1, company: 0 });
  await talk(apps[5], arjun, c1, i9, jordan, [
    ['student', 'Hello! Quick question about the UX research interview format. Is it in person or online?', 45]
  ], { student: 0, company: 1 });
  void [i3, i6, i7, i8];

  /* Demo notifications (written straight to the collection so they can carry past dates) */
  const note = (user, type, text, link, application, mins, read = false) => {
    const d = ago(mins); return { user: user._id, type, text, link, application: application ? application._id : null, read, createdAt: d, updatedAt: d, __v: 0 };
  };
  await Notification.collection.insertMany([
    note(maya, 'message', 'New message from Greenbyte Labs about Frontend Developer Intern.', `messages.html?app=${apps[1]._id}`, apps[1], 20),
    note(maya, 'interview', 'Interview invitation: Frontend Developer Intern at Greenbyte Labs. Check the date on My Applications.', 'applications.html', apps[1], 180),
    note(maya, 'status', 'Your Brand Design Intern application at Paperplane Studio is now Under Review.', 'applications.html', apps[0], 1500),
    note(jordan, 'message', 'New message from Arjun Das about UX Research Intern.', `messages.html?app=${apps[5]._id}`, apps[5], 45),
    note(jordan, 'received', 'New applicant: Lina Chowdhury for Motion Graphics Intern.', `manage-applicants.html?internship=${i4._id}`, apps[6], 300),
    note(jordan, 'received', 'New applicant: Arjun Das for Brand Design Intern.', `manage-applicants.html?internship=${i1._id}`, apps[2], 1200, true),
    note(priya, 'received', 'New applicant: Sam Karim for Data Analyst Intern.', `manage-applicants.html?internship=${i5._id}`, apps[7], 600),
    note(admin, 'verification', 'Retro Rocket Media submitted its documents for verification.', 'admin-dashboard.html', null, 180)
  ]);

  console.log('Seed complete.\n');
  console.log('Demo logins (password for all: ' + PASSWORD + ')');
  console.log('  Student   student@demo.test   (Maya Rahman, has 2 applications)');
  console.log('  Recruiter recruiter@demo.test (Jordan Lee, Paperplane Studio)');
  console.log('  Recruiter priya@demo.test     (Priya Nair, Greenbyte Labs)');
  console.log('  Admin     admin@demo.test');
  console.log('  Company awaiting approval: retro@demo.test (Retro Rocket Media, documents submitted)');
  console.log('  Company rejected:          blue@demo.test  (Blue Nile Traders, can fix and resubmit)');
  console.log('\nMessages: Maya has 1 unread reply from Greenbyte; Jordan has 1 unread question from Arjun.');
  console.log('Notifications: Maya has 3 unread, Jordan has 2 unread, Priya has 1 unread.');
  await mongoose.disconnect();
})().catch(e => { console.error(e); process.exit(1); });
