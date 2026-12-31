const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');

mongoose.connect(config.mongoUri)
  .then(async () => {
    console.log(`MongoDB connected: ${mongoose.connection.name}`);
    // Companies approved before the verification workflow existed stay approved
    await require('./models/Company').updateMany({ verified: true, 'verification.status': { $in: [null, 'unverified'] } }, { $set: { 'verification.status': 'approved' } });
    app.listen(config.port, () => console.log(`Server running at http://localhost:${config.port}`));
  })
  .catch(err => {
    console.error('Could not connect to MongoDB:', err.message);
    console.error('Start MongoDB (or set MONGODB_URI in backend/.env to a MongoDB Atlas link) and try again.');
    process.exit(1);
  });
