const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");
const authMiddleware = require("../middleware/authMiddleware");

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

    // Token yoxlaması
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Yetkiləndirmə token-i tələb olunur. Zəhmət olmasa əvvəlcə giriş edin.",
      });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Şifrə məcburidir. Zəhmət olmasa şifrənizi daxil edin.",
      });
    }

    const token = authHeader.split(" ")[1];

    // Token-i təsdiqlə
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({
          success: false,
          message: "Sessiya müddətiniz bitmişdir. Zəhmət olmasa yenidən giriş edin.",
        });
      }
      return res.status(401).json({
        success: false,
        message: "Yanlış token. Zəhmət olmasa yenidən giriş edin.",
      });
    }

    // MongoDB-dən admin-i tap və şifrəni təsdiqlə
    const admin = await Admin.findById(decoded.id).select("+password");

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Admin istifadəçisi tapılmadı. Zəhmət olmasa yenidən giriş edin.",
      });
    }

    const isPasswordValid = await admin.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Yanlış şifrə. Zəhmət olmasa şifrənizi yoxlayın.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Sessiya təsdiqləndi. Admin panelinə daxil ola bilərsiniz.",
    });
  } catch (error) {
    console.error("Sessiya təsdiqləmə xətası:", error);

    if (error.name === "MongooseError" || error.name === "MongoNetworkError") {
      return res.status(503).json({
        success: false,
        message:
          "Verilənlər bazasına qoşulmaq mümkün olmadı. Zəhmət olmasa daha sonra yenidən cəhd edin.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Server xətası baş verdi. Sessiya təsdiqlənə bilmədi.",
    });
  }
};

// POST /api/auth/login — Admin girişi
router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
console.log('infos:',email,password)
    // Giriş doğrulama
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message:
          "E-poçt və şifrə məcburidir. Zəhmət olmasa hər iki sahəni doldurun.",
      });
    }

    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({
        success: false,
        message: "E-poçt və şifrə mətn formatında olmalıdır.",
      });
    }

    // MongoDB-dən admin istifadəçisini e-poçt ilə tap (şifrə daxil)
    const admin = await Admin.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!admin) {
      return res.status(401).json({
        success: false,
        message:
          "Yanlış e-poçt. Zəhmət olmasa məlumatlarınızı yoxlayın.",
      });
    }

    // Şifrə yoxlaması
    const isPasswordValid = await admin.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message:
          "Yanlış şifrə. Zəhmət olmasa məlumatlarınızı yoxlayın.",
      });
    }

    // JWT token yarat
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
      message: "Giriş uğurlu. Admin panelinə yönləndirilirsiniz.",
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
    // 1. Tamamilə hardcoded (statik) məlumatlarımız
    const HARDCODED_ADMIN = {
      name: "Sərxan",
      email: "sarxanhostin@gmail.com",       // Bunu öz e-poçtunla dəyiş
      password: "SerxanProducts" // Bunu öz şifrənlə dəyiş
    };

    // 2. Verilənlər bazasında hər ehtimala qarşı bu email ilə qeyd var mı yoxla
    const existingAdmin = await Admin.findOne({ email: HARDCODED_ADMIN.email.toLowerCase() });

    if (existingAdmin) {
      // Əgər bu admin artıq varsa konsola kiçik bir məlumat yazıb funksiyadan çıxırıq
      console.log("ℹ️ [Sistem]: Sistem administratoru verilənlər bazasında artıq mövcuddur. Quraşdırmaya ehtiyac yox.");
      return;
    }

    // Alternativ olaraq: Verilənlər bazasında HİÇ admin yoxdursa yarat demək istəsən:
    // const adminCount = await Admin.countDocuments();
    // if (adminCount > 0) return;

    // 3. Əgər admin yoxdursa, hardcoded məlumatlarla yeni admini yarat
    const admin = await Admin.create({
      name: HARDCODED_ADMIN.name,
      email: HARDCODED_ADMIN.email.toLowerCase(),
      password: HARDCODED_ADMIN.password, // Mongoose modelində şifrələmə (bcrypt) varsa avtomatik işləyəcək
    });

    console.log("🚀 [UĞURLU]: İlk admin hesabı verilənlər bazasına avtomatik olaraq uğurla yazıldı!");
    console.log(`📧 Qeydiyyatdan keçmiş E-poçt: ${admin.email}`);

  } catch (error) {
    console.error("❌ [Xəta]: Avtomatik admin yaratma sırasında bir problem yaşandı:");
    if (error.code === 11000) {
      console.error("-> Bu e-poçt ünvanı verilənlər bazasında çatışmazlığa səbəb oldu.");
    } else {
      console.error(error.message);
    }
  }
};

// POST /api/auth/verify-session — Sessiya təsdiqləmə
router.post("/verify-session", asyncHandler(verifySession));

// PUT /api/auth/change-password — Admin şifrəsini dəyiş
router.put(
  "/change-password",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    // Giriş doğrulama
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message:
          "Mövcud şifrə və yeni şifrə məcburidir. Zəhmət olmasa hər iki sahəni doldurun.",
      });
    }

    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return res.status(400).json({
        success: false,
        message: "Şifrələr mətn formatında olmalıdır.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Yeni şifrə ən az 6 simvol olmalıdır.",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "Yeni şifrə mövcud şifrədən fərqli olmalıdır.",
      });
    }

    try {
      // MongoDB-dən admin-i tap (şifrə daxil)
      const admin = await Admin.findById(req.admin.id).select("+password");

      if (!admin) {
        return res.status(404).json({
          success: false,
          message: "Admin istifadəçisi tapılmadı.",
        });
      }

      // Mövcud şifrəni təsdiqlə
      const isPasswordValid = await admin.comparePassword(currentPassword);

      if (!isPasswordValid) {
        return res.status(401).json({
          success: false,
          message: "Mövcud şifrə yanlışdır. Zəhmət olmasa şifrənizi yoxlayın.",
        });
      }

      // Yeni şifrəni təyin et və yadda saxla (pre('save') hook bcrypt hash edəcək)
      admin.password = newPassword;
      await admin.save();

      res.status(200).json({
        success: true,
        message: "Şifrəniz uğurla dəyişdirildi.",
      });
    } catch (error) {
      console.error("Şifrə dəyişmə xətası:", error);

      if (error.name === "ValidationError") {
        const validationErrors = Object.values(error.errors).map(
          (err) => err.message
        );
        return res.status(400).json({
          success: false,
          message: "Şifrə məlumatları yanlışdır.",
          errors: validationErrors,
        });
      }

      if (error.name === "MongooseError" || error.name === "MongoNetworkError") {
        return res.status(503).json({
          success: false,
          message:
            "Verilənlər bazasına qoşulmaq mümkün olmadı. Zəhmət olmasa daha sonra yenidən cəhd edin.",
        });
      }

      res.status(500).json({
        success: false,
        message:
          "Şifrə dəyişdirilərkən gözlənilməz bir xəta baş verdi. Zəhmət olmasa daha sonra yenidən cəhd edin.",
      });
    }
  })
);

module.exports = router;
