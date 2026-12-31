const multer = require('multer');
const config = require('../config');

const notFound = (req, res) => res.status(404).json({ message: 'Endpoint not found.' });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? `Resume is larger than ${Math.round(config.maxResumeBytes / 1048576)} MB. Please choose a smaller file.`
      : 'The resume upload failed. Please try again.';
    return res.status(400).json({ message: msg, errors: { resume: msg } });
  }
  if (err.name === 'ValidationError' && err.errors) { // Mongoose schema validation
    const errors = {};
    Object.entries(err.errors).forEach(([k, v]) => { errors[k] = v.message; });
    return res.status(400).json({ message: 'Please check the highlighted fields.', errors });
  }
  if (err.code === 11000) return res.status(409).json({ message: 'That record already exists.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON in request.' });
  if (err.status) return res.status(err.status).json({ message: err.message, errors: err.errors, code: err.code });
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server.' });
};

module.exports = { notFound, errorHandler };
