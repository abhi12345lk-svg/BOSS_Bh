const path = require('path');
const multer = require('multer');
const { saveUploadedFile } = require('../utils/fileStore');

const allowedExtensions = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.doc',
  '.docx',
  '.txt',
  '.xls',
  '.xlsx',
  '.csv',
]);

const allowedMimeTypes = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/csv',
]);

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mimeOk = allowedMimeTypes.has(file.mimetype);
  const extOk = allowedExtensions.has(ext);

  if (mimeOk && extOk) {
    cb(null, true);
    return;
  }

  const error = new Error('Only PDF, image, document, and spreadsheet files are allowed');
  error.status = 400;
  cb(error);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
});

const handleUploadError = (err, req, res, next) => {
  if (!err) {
    next();
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'Each file must be 5MB or smaller' });
    }
    return res.status(400).json({ message: err.message || 'Unable to upload file' });
  }

  return res.status(err.status || 400).json({ message: err.message || 'Unable to upload file' });
};

const persistUploads = async (req, res, next) => {
  try {
    const files = req.files || (req.file ? [req.file] : []);

    for (const file of files) {
      file.filename = await saveUploadedFile(file);
    }

    next();
  } catch (error) {
    next(error);
  }
};

const uploadTaskFiles = (req, res, next) => {
  upload.array('files', 10)(req, res, (err) => {
    handleUploadError(err, req, res, (uploadError) => {
      if (uploadError) return;
      persistUploads(req, res, next);
    });
  });
};

const logoFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const imageExts = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);
  if (file.mimetype.startsWith('image/') || imageExts.has(ext)) {
    cb(null, true);
    return;
  }
  const error = new Error('Company logo must be an image file');
  error.status = 400;
  cb(error);
};

const logoUpload = multer({
  storage,
  fileFilter: logoFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

const uploadCompanyLogo = (req, res, next) => {
  logoUpload.single('companyLogo')(req, res, (err) => {
    handleUploadError(err, req, res, (uploadError) => {
      if (uploadError) return;
      persistUploads(req, res, next);
    });
  });
};

module.exports = {
  uploadTaskFiles,
  uploadCompanyLogo,
};
