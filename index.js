const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

// Ətraf mühit dəyişənlərini yüklə (əvvəl yüklənməlidir ki, digər modullar process.env-ə çata bilsin)
dotenv.config();

const connectDB = require('./config/db');
const productRoutes = require('./routes/productRoutes');
const authRoutes = require('./routes/authRoutes');

// MongoDB-yə qoşul
connectDB();

const app = express();

// Middleware-lər
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Sağlamlıq yoxlaması — serverin işlədiyini təsdiqləmək üçün
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);

// Ana səhifə yoxlaması
app.get('/', (req, res) => {
  res.json({ message: 'Məhsul Nümayiş API-si işləyir' });
});

// 404 handler — xəta mesajını daha izahlı et
app.use((req, res) => {
  console.warn(`404 - Tapılmadı: ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    message: 'Endpoint tapılmadı',
    path: req.originalUrl,
    method: req.method,
  });
});

// Qlobal error handler
app.use((err, req, res, next) => {
  console.error('Server xətası:', err);

  if (err.message && err.message.includes('Yalnız')) {
    return res.status(400).json({ message: err.message });
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'Fayl ölçüsü 10MB-dan kiçik olmalıdır' });
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ message: 'Gözlənilməyən fayl sahəsi. Zəhmət olmasa düzgün sahə adını istifadə edin.' });
  }

  res.status(500).json({ message: 'Serverdə bir xəta baş verdi' });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server ${PORT} portunda işləyir`);
  console.log(`Mühit: ${process.env.NODE_ENV || 'development'}`);
});
