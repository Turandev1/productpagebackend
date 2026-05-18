const mongoose = require('mongoose');
const Product = require('../models/Product');
const cloudinary = require('../utils/cloudinary');
const { uploadToCloudinary } = require('../middleware/uploadMiddleware');

// @desc    Bütün məhsulları gətir (ana səhifə üçün — pagination dəstəkli)
// @route   GET /api/products
const getProducts = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const search = req.query.search || '';

    // Yanlış səhifə/limit dəyərlərini yoxla
    if (page < 1 || limit < 1 || limit > 100) {
      return res.status(400).json({
        success: false,
        message: 'Yanlış səhifələmə parametrləri. Səhifə ən az 1, limit 1-100 arasında olmalıdır.',
      });
    }

    const skip = (page - 1) * limit;

    // Axtarış filtri — məhsul adında case-insensitive axtarış
    const filter = {};
    if (search.trim()) {
      filter.name = { $regex: search.trim(), $options: 'i' };
    }

    // Performans üçün verilənlər bazası sorğularını paralel işlədə bilərsiniz (İstəyə bağlı optimizasiya)
    const [products, total] = await Promise.all([
      Product.find(filter)
        .select('name images imageUrl description phoneNumber createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter)
    ]);

    if (products.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Hələ heç bir məhsul mövcud deyil.',
        products: [],
        pagination: {
          currentPage: page,
          totalPages: 0,
          totalItems: 0,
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
    console.error('Məhsul siyahılama xətası:', error);

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Verilənlər bazasına qoşulmaq mümkün olmadı. Məhsullar siyahılana bilmir.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Məhsullar siyahılanarkən gözlənilməz bir xəta baş verdi. Zəhmət olmasa daha sonra yenidən cəhd edin.',
    });
  }
};

// @desc    Tək məhsul gətir (detay səhifəsi üçün)
// @route   GET /api/products/:id
const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    // ID formatını yoxla (Express v5 uyumlu)
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Yanlış məhsul ID formatı. Zəhmət olmasa düzgün bir məhsul ID-si daxil edin.',
      });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Məhsul tapılmadı. "${id}" ID-sinə sahib bir məhsul mövcud deyil.`,
      });
    }

    res.status(200).json({
      success: true,
      product,
    });
  } catch (error) {
    console.error('Məhsul detay xətası:', error);

    // Yanlış ObjectId formatı
    if (error.name === 'CastError' && error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        message: 'Yanlış məhsul ID formatı. Zəhmət olmasa düzgün bir 24 simvollu ID daxil edin.',
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Verilənlər bazasına qoşulmaq mümkün olmadı. Məhsul məlumatı alına bilmir.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Məhsul gətirilərkən gözlənilməz bir xəta baş verdi. Zəhmət olmasa daha sonra yenidən cəhd edin.',
    });
  }
};

// @desc    Yeni məhsul yarat (admin) — çoxlu şəkil dəstəyi
// @route   POST /api/products
const createProduct = async (req, res) => {
  try {
    const { name, description, phoneNumber } = req.body;

    // Giriş doğrulama
    const errors = [];

    if (!name || !name.trim()) {
      errors.push('Məhsul adı məcburidir.');
    } else if (name.trim().length > 200) {
      errors.push('Məhsul adı 200 simvolu keçə bilməz.');
    }

    if (!description || !description.trim()) {
      errors.push('Məhsul açıqlaması məcburidir.');
    } else if (description.trim().length > 5000) {
      errors.push('Açıqlama 5000 simvolu keçə bilməz.');
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Məhsul məlumatlarında xətalar var.',
        errors,
      });
    }

    // req.files array olaraq gəlir (upload.array middleware ilə)
    const files = req.files;
    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Ən az bir məhsul şəkli məcburidir. Zəhmət olmasa ən az bir şəkil seçin.',
      });
    }

    // Bütün şəkilləri Cloudinary-ə yüklə
    const uploadResults = [];
    for (const file of files) {
      try {
        const result = await uploadToCloudinary(file.buffer);
        uploadResults.push({
          url: result.secure_url,
          cloudinaryId: result.public_id,
        });
      } catch (uploadError) {
        console.error('Cloudinary yükləmə xətası:', uploadError);

        // Əvvəlcədən yüklənənləri təmizlə
        for (const uploaded of uploadResults) {
          await cloudinary.uploader.destroy(uploaded.cloudinaryId).catch(() => {});
        }

        return res.status(500).json({
          success: false,
          message: 'Şəkil(lər) Cloudinary-ə yüklənərkən xəta baş verdi. Zəhmət olmasa fayl ölçüsünü və formatını yoxlayıb yenidən cəhd edin.',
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
      message: `"${product.name}" məhsulu uğurla yaradıldı. ${uploadResults.length} şəkil yükləndi.`,
      product,
    });
  } catch (error) {
    console.error('Məhsul yaratma xətası:', error);

    // Mongoose validasiya xətası
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        message: 'Məhsul məlumatları yanlışdır.',
        errors: validationErrors,
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Verilənlər bazasına qoşulmaq mümkün olmadı. Məhsul yaradıla bilmir.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Məhsul yaradılarkən gözlənilməz bir xəta baş verdi. Zəhmət olmasa daha sonra yenidən cəhd edin.',
    });
  }
};

// @desc    Məhsul sil (admin)
// @route   DELETE /api/products/:id
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    // ID formatını yoxla (Express v5 uyumlu)
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Yanlış məhsul ID formatı. Zəhmət olmasa düzgün bir məhsul ID-si daxil edin.',
      });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Məhsul tapılmadı. "${id}" ID-sinə sahib bir məhsul mövcud deyil.`,
      });
    }

    // Cloudinary-dən bütün şəkilləri sil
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
        console.error('Cloudinary silmə xətası:', cloudinaryError);
        // Cloudinary xətası olsa belə məhsul silinməyə davam et
      }
    }

    await Product.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: `"${product.name}" məhsulu uğurla silindi. ${deletedCount}/${imagesToDelete.length} şəkil təmizləndi.`,
    });
  } catch (error) {
    console.error('Məhsul silmə xətası:', error);

    // Yanlış ObjectId formatı
    if (error.name === 'CastError' && error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        message: 'Yanlış məhsul ID formatı. Zəhmət olmasa düzgün bir 24 simvollu ID daxil edin.',
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Verilənlər bazasına qoşulmaq mümkün olmadı. Məhsul silinə bilmir.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Məhsul silinərkən gözlənilməz bir xəta baş verdi. Zəhmət olmasa daha sonra yenidən cəhd edin.',
    });
  }
};

// @desc    Məhsul yenilə (admin) — isteğe bağlı yeni fotoşəkillər
// @route   PUT /api/products/:id
const updateProduct = async (req, res) => {
  try {
    const { name, description, phoneNumber } = req.body;
    const { id } = req.params;

    // ID formatını yoxla (Express v5 uyumlu)
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Yanlış məhsul ID formatı. Zəhmət olmasa düzgün bir məhsul ID-si daxil edin.',
      });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Məhsul tapılmadı. "${id}" ID-sinə sahib bir məhsul mövcud deyil.`,
      });
    }

    const updates = {};

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Məhsul adı boş ola bilməz.',
        });
      }
      if (name.trim().length > 200) {
        return res.status(400).json({
          success: false,
          message: 'Məhsul adı 200 simvolu keçə bilməz.',
        });
      }
      updates.name = name.trim();
    }

    if (description !== undefined) {
      if (!description.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Məhsul açıqlaması boş ola bilməz.',
        });
      }
      if (description.trim().length > 5000) {
        return res.status(400).json({
          success: false,
          message: 'Açıqlama 5000 simvolu keçə bilməz.',
        });
      }
      updates.description = description.trim();
    }

    if (phoneNumber !== undefined) {
      updates.phoneNumber = phoneNumber.trim();
    }

    // Yeni şəkillər varsa Cloudinary-ə yüklə, köhnələrini sil
    const files = req.files;
    if (files && files.length > 0) {
      try {
        // Yeni şəkilləri yüklə
        const uploadResults = [];
        for (const file of files) {
          const result = await uploadToCloudinary(file.buffer);
          uploadResults.push({
            url: result.secure_url,
            cloudinaryId: result.public_id,
          });
        }

        // Köhnə şəkilləri Cloudinary-dən sil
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
        console.error('Cloudinary yeniləmə xətası:', uploadError);
        return res.status(500).json({
          success: false,
          message: 'Şəkil(lər) yenilənərkən xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.',
        });
      }
    }

    // Heç bir yeniləmə yoxdursa
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Yenilənəcək sahə tapılmadı. Zəhmət olmasa ən az bir sahəni dəyişdirin.',
      });
    }

    const updatedProduct = await Product.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      message: `"${updatedProduct.name}" məhsulu uğurla yeniləndi.`,
      product: updatedProduct,
    });
  } catch (error) {
    console.error('Məhsul yeniləmə xətası:', error);

    // Yanlış ObjectId formatı
    if (error.name === 'CastError' && error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        message: 'Yanlış məhsul ID formatı. Zəhmət olmasa düzgün bir 24 simvollu ID daxil edin.',
      });
    }

    // Mongoose validasiya xətası
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        message: 'Yeniləmə məlumatları yanlışdır.',
        errors: validationErrors,
      });
    }

    if (error.name === 'MongooseError' || error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        message: 'Verilənlər bazasına qoşulmaq mümkün olmadı. Məhsul yenilənə bilmir.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Məhsul yenilənərkən gözlənilməz bir xəta baş verdi. Zəhmət olmasa daha sonra yenidən cəhd edin.',
    });
  }
};

module.exports = { getProducts, getProductById, createProduct, deleteProduct, updateProduct };
