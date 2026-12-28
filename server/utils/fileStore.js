const path = require('path');
const mongoose = require('mongoose');
const Task = require('../models/Task');
const User = require('../models/User');
const { canViewTask } = require('./taskHelpers');

const BUCKET = 'uploads';

const getBucket = () => {
  if (!mongoose.connection?.db) {
    throw new Error('Database is not connected');
  }

  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET });
};

const makeFilename = (originalname) => {
  const ext = path.extname(originalname || '').toLowerCase();
  return `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
};

const saveUploadedFile = (file) =>
  new Promise((resolve, reject) => {
    const filename = makeFilename(file.originalname);
    const stream = getBucket().openUploadStream(filename, {
      contentType: file.mimetype,
      metadata: { originalName: file.originalname },
    });

    stream.on('error', reject);
    stream.on('finish', () => resolve(filename));
    stream.end(file.buffer);
  });

const assertCanAccessFile = async (req, filename) => {
  if (!req.user) {
    return { status: 401, message: 'Authentication required' };
  }

  const task = await Task.findOne({
    $or: [{ 'attachments.filename': filename }, { 'attachments.path': `/uploads/${filename}` }],
  });

  if (!task) {
    return { status: 404, message: 'File not found' };
  }

  if (!canViewTask(req.user, task)) {
    return { status: 403, message: 'You do not have permission to access this file' };
  }

  return null;
};

const isPublicCompanyLogo = async (filename) =>
  User.exists({ companyLogo: `/uploads/${filename}` });

const serveUploadedFile = async (req, res, options = {}) => {
  const publicAccess = Boolean(options.publicAccess);
  try {
    const filename = path.basename(req.params.filename || req.query.filename || '');

    if (!filename) {
      return res.status(400).json({ message: 'File name is required' });
    }

    if (!publicAccess) {
      const accessError = await assertCanAccessFile(req, filename);
      if (accessError) {
        return res.status(accessError.status).json({ message: accessError.message });
      }
    } else if (!(await isPublicCompanyLogo(filename))) {
      return res.status(404).json({ message: 'File not found' });
    }

    const fileDoc = await mongoose.connection.db.collection(`${BUCKET}.files`).findOne({ filename });

    if (!fileDoc) {
      return res.status(404).json({ message: 'File not found' });
    }

    res.setHeader('Content-Type', fileDoc.contentType || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    getBucket()
      .openDownloadStreamByName(filename)
      .on('error', () => {
        if (!res.headersSent) {
          res.status(404).json({ message: 'File not found' });
        }
      })
      .pipe(res);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load file' });
  }
};

module.exports = {
  saveUploadedFile,
  serveUploadedFile,
};
