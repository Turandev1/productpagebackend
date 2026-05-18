const mongoose = require('mongoose');
const Product = require('../models/Product');
const cloudinary = require('../utils/cloudinary');
const { uploadToCloudinary } = require('../middleware/uploadMiddleware');

// @desc    Tüm ürünleri getir (anasayfa için — pagination destekli)
// @route   GET /api/products
const getProducts = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const search = req.query.search || '';

    // Geçersiz sayfa/limit değerlerini kontrol et
    if (page < 1 || limit < 1 || limit > 100) {
      return res.status(400).json({
        success: false,
        message: 'Geçersiz sayfalama parametreleri. Sayfa en az 1, limit 1-100 arasında olmalıdır.',
      });
    }

    const skip = (page - 1) * limit;

    // Arama filtresi — ürün adında case-insensitive arama
    const filter = {};
    if (search.trim()) {
      filter.name = { $regex: search.trim(), $options: 'i' };
    }

    const products = await Product.find(filter)
      .select('name images imageUrl description phoneNumber createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Product.countDocuments(filter);

    const total = await Product.countDocuments();

    if (products.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Henüz hiçbir ürün bulunmuyor.',
        products: [],
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(total / limit) || 0,
          totalItems: total,
          itemsPerPage: limit,
        },
      });
    }

    res.status(200).json({
      success: true,
      products,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        totalItems: total,
        itemsPerPage: limit,
      },
    });
  } catch (error) {
    console.error('Ürün listeleme hatası:', error);

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Veritabanına bağlanılamadı. Ürünler listelenemiyor.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Ürünler listelenirken beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.',
    });
  }
};

// @desc    Tek ürün getir (detay sayfası için)
// @route   GET /api/products/:id
const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    // ID formatını kontrol et (Express v5 uyumlu)
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Geçersiz ürün ID formatı. Lütfen geçerli bir ürün ID\'si girin.',
      });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Ürün bulunamadı. "${id}" ID\'sine sahip bir ürün mevcut değil.`,
      });
    }

    res.status(200).json({
      success: true,
      product,
    });
  } catch (error) {
    console.error('Ürün detay hatası:', error);

    // Geçersiz ObjectId formatı
    if (error.name === 'CastError' && error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        message: 'Geçersiz ürün ID formatı. Lütfen geçerli bir 24 karakterli ID girin.',
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Veritabanına bağlanılamadı. Ürün bilgisi alınamıyor.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Ürün getirilirken beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.',
    });
  }
};

// @desc    Yeni ürün oluştur (admin) — çoklu görsel desteği
// @route   POST /api/products
const createProduct = async (req, res) => {
  try {
    const { name, description, phoneNumber } = req.body;

    // Girdi doğrulama
    const errors = [];

    if (!name || !name.trim()) {
      errors.push('Ürün adı zorunludur.');
    } else if (name.trim().length > 200) {
      errors.push('Ürün adı 200 karakteri geçemez.');
    }

    if (!description || !description.trim()) {
      errors.push('Ürün açıklaması zorunludur.');
    } else if (description.trim().length > 5000) {
      errors.push('Açıklama 5000 karakteri geçemez.');
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Ürün bilgilerinde hatalar var.',
        errors,
      });
    }

    // req.files array olarak gelir (upload.array middleware ile)
    const files = req.files;
    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'En az bir ürün görseli zorunludur. Lütfen en az bir görsel seçin.',
      });
    }

    // Tüm görselleri Cloudinary'e yükle
    const uploadResults = [];
    for (const file of files) {
      try {
        const result = await uploadToCloudinary(file.buffer);
        uploadResults.push({
          url: result.secure_url,
          cloudinaryId: result.public_id,
        });
      } catch (uploadError) {
        console.error('Cloudinary upload hatası:', uploadError);

        // Önceden yüklenenleri temizle
        for (const uploaded of uploadResults) {
          await cloudinary.uploader.destroy(uploaded.cloudinaryId).catch(() => {});
        }

        return res.status(500).json({
          success: false,
          message: 'Görsel(ler) Cloudinary\'e yüklenirken hata oluştu. Lütfen dosya boyutunu ve formatını kontrol edip tekrar deneyin.',
        });
      }
    }

    const product = await Product.create({
      name: name.trim(),
      description: description.trim(),
      phoneNumber: phoneNumber ? phoneNumber.trim() : '',
      images: uploadResults,
    });

    res.status(201).json({
      success: true,
      message: `"${product.name}" ürünü başarıyla oluşturuldu. ${uploadResults.length} görsel yüklendi.`,
      product,
    });
  } catch (error) {
    console.error('Ürün oluşturma hatası:', error);

    // Mongoose validasyon hatası
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        message: 'Ürün bilgileri geçersiz.',
        errors: validationErrors,
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Veritabanına bağlanılamadı. Ürün oluşturulamıyor.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Ürün oluşturulurken beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.',
    });
  }
};

// @desc    Ürün sil (admin)
// @route   DELETE /api/products/:id
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    // ID formatını kontrol et (Express v5 uyumlu)
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Geçersiz ürün ID formatı. Lütfen geçerli bir ürün ID\'si girin.',
      });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Ürün bulunamadı. "${id}" ID\'sine sahip bir ürün mevcut değil.`,
      });
    }

    // Cloudinary'den tüm görselleri sil
    const imagesToDelete =
      product.images && product.images.length > 0
        ? product.images
        : product.cloudinaryId
          ? [{ cloudinaryId: product.cloudinaryId }]
          : [];

    let deletedCount = 0;
    for (const image of imagesToDelete) {
      try {
        await cloudinary.uploader.destroy(image.cloudinaryId);
        deletedCount++;
      } catch (cloudinaryError) {
        console.error('Cloudinary silme hatası:', cloudinaryError);
        // Cloudinary hatası olsa bile ürün silinmeye devam et
      }
    }

    await Product.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: `"${product.name}" ürünü başarıyla silindi. ${deletedCount}/${imagesToDelete.length} görsel temizlendi.`,
    });
  } catch (error) {
    console.error('Ürün silme hatası:', error);

    // Geçersiz ObjectId formatı
    if (error.name === 'CastError' && error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        message: 'Geçersiz ürün ID formatı. Lütfen geçerli bir 24 karakterli ID girin.',
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Veritabanına bağlanılamadı. Ürün silinemiyor.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Ürün silinirken beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.',
    });
  }
};

// @desc    Ürün güncelle (admin) — opsiyonel yeni fotoğraflar
// @route   PUT /api/products/:id
const updateProduct = async (req, res) => {
  try {
    const { name, description, phoneNumber } = req.body;
    const { id } = req.params;

    // ID formatını kontrol et (Express v5 uyumlu)
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Geçersiz ürün ID formatı. Lütfen geçerli bir ürün ID\'si girin.',
      });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Ürün bulunamadı. "${id}" ID\'sine sahip bir ürün mevcut değil.`,
      });
    }

    const updates = {};

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Ürün adı boş olamaz.',
        });
      }
      if (name.trim().length > 200) {
        return res.status(400).json({
          success: false,
          message: 'Ürün adı 200 karakteri geçemez.',
        });
      }
      updates.name = name.trim();
    }

    if (description !== undefined) {
      if (!description.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Ürün açıklaması boş olamaz.',
        });
      }
      if (description.trim().length > 5000) {
        return res.status(400).json({
          success: false,
          message: 'Açıklama 5000 karakteri geçemez.',
        });
      }
      updates.description = description.trim();
    }

    if (phoneNumber !== undefined) {
      updates.phoneNumber = phoneNumber.trim();
    }

    // Yeni görseller varsa Cloudinary'e yükle, eskilerini sil
    const files = req.files;
    if (files && files.length > 0) {
      try {
        // Yeni görselleri yükle
        const uploadResults = [];
        for (const file of files) {
          const result = await uploadToCloudinary(file.buffer);
          uploadResults.push({
            url: result.secure_url,
            cloudinaryId: result.public_id,
          });
        }

        // Eski görselleri Cloudinary'den sil
        const oldImages =
          product.images && product.images.length > 0
            ? product.images
            : product.cloudinaryId
              ? [{ cloudinaryId: product.cloudinaryId }]
              : [];

        for (const oldImage of oldImages) {
          await cloudinary.uploader.destroy(oldImage.cloudinaryId).catch(() => {});
        }

        updates.images = uploadResults;
      } catch (uploadError) {
        console.error('Cloudinary güncelleme hatası:', uploadError);
        return res.status(500).json({
          success: false,
          message: 'Görsel(ler) güncellenirken hata oluştu. Lütfen tekrar deneyin.',
        });
      }
    }

    // Hiçbir güncelleme yoksa
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Güncellenecek alan bulunamadı. Lütfen en az bir alanı değiştirin.',
      });
    }

    const updatedProduct = await Product.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      message: `"${updatedProduct.name}" ürünü başarıyla güncellendi.`,
      product: updatedProduct,
    });
  } catch (error) {
    console.error('Ürün güncelleme hatası:', error);

    // Geçersiz ObjectId formatı
    if (error.name === 'CastError' && error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        message: 'Geçersiz ürün ID formatı. Lütfen geçerli bir 24 karakterli ID girin.',
      });
    }

    // Mongoose validasyon hatası
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        message: 'Güncelleme bilgileri geçersiz.',
        errors: validationErrors,
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Veritabanına bağlanılamadı. Ürün güncellenemiyor.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Ürün güncellenirken beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.',
    });
  }
};

module.exports = { getProducts, getProductById, createProduct, deleteProduct, updateProduct };
