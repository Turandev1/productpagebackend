const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");

// Express 5 async route handler wrapper
// Express 5 does not automatically catch rejected promises from async route handlers.
// This wrapper ensures errors are forwarded to the Express error middleware.
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const verifySession = async (req, res) => {
  try {
    const { password } = req.body;
    const authHeader = req.header("Authorization");

    // Token kontrolü
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Yetkilendirme token'ı gerekli. Lütfen önce giriş yapın.",
      });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Şifre zorunludur. Lütfen şifrenizi girin.",
      });
    }

    const token = authHeader.split(" ")[1];

    // Token'ı doğrula
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({
          success: false,
          message: "Oturum süreniz dolmuş. Lütfen tekrar giriş yapın.",
        });
      }
      return res.status(401).json({
        success: false,
        message: "Geçersiz token. Lütfen tekrar giriş yapın.",
      });
    }

    // MongoDB'den admin'i bul ve şifreyi doğrula
    const admin = await Admin.findById(decoded.id).select("+password");

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Admin kullanıcısı bulunamadı. Lütfen tekrar giriş yapın.",
      });
    }

    const isPasswordValid = await admin.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Geçersiz şifre. Lütfen şifrenizi kontrol edin.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Oturum doğrulandı. Admin paneline erişebilirsiniz.",
    });
  } catch (error) {
    console.error("Session doğrulama hatası:", error);

    if (error.name === "MongooseError" || error.name === "MongoNetworkError") {
      return res.status(503).json({
        success: false,
        message:
          "Veritabanına bağlanılamadı. Lütfen daha sonra tekrar deneyin.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Sunucu hatası oluştu. Oturum doğrulanamadı.",
    });
  }
};

// POST /api/auth/login — Admin girişi
router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
console.log('infos:',email,password)
    // Girdi doğrulama
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message:
          "E-posta ve şifre zorunludur. Lütfen her iki alanı da doldurun.",
      });
    }

    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({
        success: false,
        message: "E-posta ve şifre metin formatında olmalıdır.",
      });
    }

    // MongoDB'den admin kullanıcısını e-posta ile bul (şifre dahil)
    const admin = await Admin.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!admin) {
      return res.status(401).json({
        success: false,
        message:
          "Geçersiz e-posta. Lütfen bilgilerinizi kontrol edin.",
      });
    }

    // Şifre kontrolü
    const isPasswordValid = await admin.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message:
          "Geçersiz şifre. Lütfen bilgilerinizi kontrol edin.",
      });
    }

    // JWT token oluştur
    const token = jwt.sign(
      {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "24h" },
    );

    res.status(200).json({
      success: true,
      message: "Giriş başarılı. Admin paneline yönlendiriliyorsunuz.",
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
      expiresIn: "24h",
    });
  }),
);

const initializeAdmin = async () => {
  try {
    // 1. Tamamen hardcoded (statik) bilgilerimiz
    const HARDCODED_ADMIN = {
      name: "Sərxan",
      email: "sarxanhostin@gmail.com",       // Burayı kendi e-postanla değiştir
      password: "SerxanProducts" // Burayı kendi şifrenle değiştir
    };

    // 2. Veritabanında her ihtimale karşı bu email ile kayıt var mı kontrol et
    const existingAdmin = await Admin.findOne({ email: HARDCODED_ADMIN.email.toLowerCase() });

    if (existingAdmin) {
      // Eğer bu admin zaten varsa konsola ufak bir bilgi yazıp fonksiyondan çıkıyoruz
      console.log("ℹ️ [Sistem]: Sistem yöneticisi veritabanında zaten mevcut. Kuruluma gerek yok.");
      return;
    }

    // Alternatif olarak: Veritabanında HİÇ admin yoksa oluştur demek istersen:
    // const adminCount = await Admin.countDocuments();
    // if (adminCount > 0) return;

    // 3. Eğer admin yoksa, hardcoded bilgilerle yeni admini oluştur
    const admin = await Admin.create({
      name: HARDCODED_ADMIN.name,
      email: HARDCODED_ADMIN.email.toLowerCase(),
      password: HARDCODED_ADMIN.password, // Mongoose modelinde şifreleme (bcrypt) varsa otomatik çalışacaktır
    });

    console.log("🚀 [BAŞARILI]: İlk admin hesabı veritabanına otomatik olarak başarıyla yazıldı!");
    console.log(`📧 Kayıtlı E-posta: ${admin.email}`);

  } catch (error) {
    console.error("❌ [Hata]: Otomatik admin oluşturma sırasında bir sorun yaşandı:");
    
    if (error.code === 11000) {
      console.error("-> Bu e-posta adresi veritabanında çakışmaya neden oldu.");
    } else {
      console.error(error.message);
    }
  }
};

// POST /api/auth/verify-session — Oturum doğrulama
router.post("/verify-session", asyncHandler(verifySession));

module.exports = router;
