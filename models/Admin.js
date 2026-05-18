const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Admin adı məcburidir'],
      trim: true,
      maxlength: [100, 'Admin adı 100 simvolu keçə bilməz'],
    },
    email: {
      type: String,
      required: [true, 'E-poçt ünvanı məcburidir'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Düzgün bir e-poçt ünvanı daxil edin'],
    },
    username: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      minlength: [3, 'İstifadəçi adı ən az 3 simvol olmalıdır'],
      maxlength: [50, 'İstifadəçi adı 50 simvolu keçə bilməz'],
    },
    password: {
      type: String,
      required: [true, 'Şifrə məcburidir'],
      minlength: [6, 'Şifrə ən az 6 simvol olmalıdır'],
      select: false, // Susmaya görə sorğularda şifrə gəlmir
    },
    role: {
      type: String,
      enum: ['admin'],
      default: 'admin',
    },
  },
  {
    timestamps: true,
  }
);

// Şifrəni yadda saxlamadan əvvəl hash'le
adminSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Şifrə müqayisə metodu
adminSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('Admin', adminSchema);
