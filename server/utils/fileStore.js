const path = require('path');
const mongoose = require('mongoose');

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

const serveUploadedFile = async (req, res) => {
  try {
    const filename = path.basename(req.params.filename || req.query.filename || '');

    if (!filename) {
      return res.status(400).json({ message: 'File name is required' });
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
