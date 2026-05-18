const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: [true, 'Şəkil URL-i məcburidir'],
    },
    cloudinaryId: {
      type: String,
      required: [true, 'Cloudinary ID məcburidir'],
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Məhsul adı məcburidir'],
      trim: true,
      maxlength: [200, 'Məhsul adı 200 simvolu keçə bilməz'],
    },
    description: {
      type: String,
      required: [true, 'Məhsul açıqlaması məcburidir'],
      trim: true,
      maxlength: [5000, 'Açıqlama 5000 simvolu keçə bilməz'],
    },
    images: {
      type: [imageSchema],
      validate: {
        validator: function (v) {
          return v && v.length > 0;
        },
        message: 'Ən az bir şəkil məcburidir',
      },
    },
    phoneNumber: {
      type: String,
      trim: true,
      default: '',
    },
    // Köhnə tək şəkil sahələri — geriyə dönük uyğunluq üçün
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

// Virtual sahə: ilk şəklin URL-ni qaytarır (köhnə kodlarla uyğunluq üçün)
productSchema.virtual('primaryImage').get(function () {
  if (this.images && this.images.length > 0) {
    return this.images[0].url;
  }
  return this.imageUrl || null;
});

module.exports = mongoose.model('Product', productSchema);
