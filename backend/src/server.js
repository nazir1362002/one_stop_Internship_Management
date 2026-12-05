// const mongoose = require('mongoose');
// const config = require('./config');
// const app = require('./app');

// mongoose.connect(config.mongoUri)
//   .then(() => {
//     console.log(`MongoDB connected: ${mongoose.connection.name}`);
//     app.listen(config.port, () => console.log(`Server running at http://localhost:${config.port}`));
//   })
//   .catch(err => {
//     console.error('Could not connect to MongoDB:', err.message);
//     console.error('Start MongoDB (or set MONGODB_URI in backend/.env to a MongoDB Atlas link) and try again.');
//     process.exit(1);
//   });

const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');

const HOST = '0.0.0.0';

mongoose.connect(config.mongoUri)
  .then(() => {
    console.log(`MongoDB connected: ${mongoose.connection.name}`);

    app.listen(config.port, HOST, () => {
      console.log(`Server running on ${HOST}:${config.port}`);
    });
  })
  .catch(err => {
    console.error('Could not connect to MongoDB:', err.message);
    console.error('Check your MONGODB_URI and MongoDB Atlas network access settings.');
    process.exit(1);
  });
