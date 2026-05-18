const express = require('express');
const router = express.Router();
const {
  getProducts,
  getProductById,
  createProduct,
  deleteProduct,
  updateProduct,
} = require('../controllers/productController');
const authMiddleware = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

// İctimai routelar
router.get('/', getProducts);
router.get('/:id', getProductById);

// Admin routeları (JWT qorumalı) — çoxlu şəkil yükləmə üçün upload.array istifadə olunur
router.post('/', authMiddleware, upload.array('images', 10), createProduct);
router.put('/:id', authMiddleware, upload.array('images', 10), updateProduct);
router.delete('/:id', authMiddleware, deleteProduct);

module.exports = router;
