const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

// Ortam değişkenlerini yükle (önce yüklenmeli ki diğer modüller process.env'e erişebilsin)
dotenv.config();

const connectDB = require('./config/db');
const productRoutes = require('./routes/productRoutes');
const authRoutes = require('./routes/authRoutes');

// MongoDB'ye bağlan
connectDB();

const app = express();

// Middleware'ler
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Sağlık kontrolü — sunucunun çalıştığını doğrulamak için
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);

// Ana sayfa kontrolü
app.get('/', (req, res) => {
  res.json({ message: 'Ürün Sergileme API\'si çalışıyor' });
});

// 404 handler — hata mesajını daha açıklayıcı yap
app.use((req, res) => {
  console.warn(`404 - Bulunamadı: ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    message: 'Endpoint bulunamadı',
    path: req.originalUrl,
    method: req.method,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Sunucu hatası:', err);

  if (err.message && err.message.includes('Sadece')) {
    return res.status(400).json({ message: err.message });
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'Dosya boyutu 10MB\'dan küçük olmalıdır' });
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ message: 'Beklenmeyen dosya alanı. Lütfen doğru alan adını kullanın.' });
  }

  res.status(500).json({ message: 'Sunucuda bir hata oluştu' });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Sunucu ${PORT} portunda çalışıyor`);
  console.log(`Ortam: ${process.env.NODE_ENV || 'development'}`);
});
