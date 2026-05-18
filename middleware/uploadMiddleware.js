const multer = require('multer');
const cloudinary = require('../utils/cloudinary');

// Yaddaş əsaslı storage (Cloudinary-ə buffer olaraq göndərmək üçün)
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Yalnız JPEG, PNG, WebP və AVIF formatları qəbul edilir'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
});

// Cloudinary-ə buffer-dan yükləmə edən köməkçi funksiya
const uploadToCloudinary = (buffer, folder = 'mehsullar') => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [
          { quality: 'auto', fetch_format: 'auto' },
        ],
      },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    uploadStream.end(buffer);
  });
};

module.exports = { upload, uploadToCloudinary };
