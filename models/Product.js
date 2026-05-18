const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: [true, 'Görsel URL zorunludur'],
    },
    cloudinaryId: {
      type: String,
      required: [true, 'Cloudinary ID zorunludur'],
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Ürün adı zorunludur'],
      trim: true,
      maxlength: [200, 'Ürün adı 200 karakteri geçemez'],
    },
    description: {
      type: String,
      required: [true, 'Ürün açıklaması zorunludur'],
      trim: true,
      maxlength: [5000, 'Açıklama 5000 karakteri geçemez'],
    },
    images: {
      type: [imageSchema],
      validate: {
        validator: function (v) {
          return v && v.length > 0;
        },
        message: 'En az bir görsel zorunludur',
      },
    },
    phoneNumber: {
      type: String,
      trim: true,
      default: '',
    },
    // Eski tek görsel alanları — geriye dönük uyumluluk için
    imageUrl: {
      type: String,
    },
    cloudinaryId: {
      type: String,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Sanal alan: ilk görselin URL'sini döndürür (eski kodlarla uyumluluk için)
productSchema.virtual('primaryImage').get(function () {
  if (this.images && this.images.length > 0) {
    return this.images[0].url;
  }
  return this.imageUrl || null;
});

module.exports = mongoose.model('Product', productSchema);
