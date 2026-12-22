const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const mysql = require("mysql2/promise");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "mager_outdoor_secret";
const UPLOAD_DIR = path.join(__dirname, process.env.UPLOAD_DIR || "uploads-mager-outdoor");

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(",") : "*",
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", express.static(UPLOAD_DIR));

// MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "mager_outdoor",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
});

// Multer Upload Config
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".webp"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) {
      return cb(new Error("Hanya file gambar (JPG, PNG, WEBP) yang diperbolehkan"));
    }
    cb(null, true);
  },
});

// Helpers
const slugify = (text) =>
  String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const offset = (page - 1) * limit;
  const search = (query.search || "").trim();
  return { page, limit, offset, search };
};

const calcDurationDays = (startDateStr, endDateStr) => {
  const start = new Date(`${startDateStr}T00:00:00`);
  const end = new Date(`${endDateStr}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff);
};

/**
 * Dynamic pricing engine: finds the cheapest combination of configured tiers
 * (e.g. 1 day, 2 days, 3 days, 7 days / 1 week) for any rental duration.
 */
const calculateOptimalPrice = (price1Day, tiers, durationDays) => {
  const days = Math.max(1, Number(durationDays) || 1);
  const base1Day = Number(price1Day) || 0;

  const optionsMap = new Map();
  if (base1Day > 0) {
    optionsMap.set(1, { days: 1, label: "1 Hari", price: base1Day });
  }
  for (const t of tiers || []) {
    const d = Number(t.days);
    const p = Number(t.price);
    if (d >= 1 && p > 0) {
      const existing = optionsMap.get(d);
      if (!existing || p < existing.price) {
        optionsMap.set(d, {
          days: d,
          label: t.label || (d === 7 ? "Paket 1 Minggu (7 Hari)" : `Paket ${d} Hari`),
          price: p,
        });
      }
    }
  }

  const options = Array.from(optionsMap.values()).sort((a, b) => a.days - b.days);
  if (options.length === 0) {
    return { unitPrice: 0, normalPrice: 0, savings: 0, pricingNote: "Gratis" };
  }

  // Ensure 1-day fallback exists
  if (!optionsMap.has(1)) {
    const smallest = options[0];
    const unitFallback = Math.round(smallest.price / smallest.days);
    options.unshift({ days: 1, label: "1 Hari", price: unitFallback });
  }

  const dp = new Array(days + 1).fill(Infinity);
  const choice = new Array(days + 1).fill(null);
  dp[0] = 0;

  for (let d = 1; d <= days; d++) {
    for (const opt of options) {
      if (opt.days <= d && dp[d - opt.days] + opt.price < dp[d]) {
        dp[d] = dp[d - opt.days] + opt.price;
        choice[d] = opt;
      }
    }
  }

  // Reconstruct chosen packages
  const counts = new Map();
  let cur = days;
  while (cur > 0 && choice[cur]) {
    const opt = choice[cur];
    counts.set(opt.label, (counts.get(opt.label) || 0) + 1);
    cur -= opt.days;
  }

  const breakdownParts = [];
  for (const [label, count] of counts.entries()) {
    breakdownParts.push(`${count}x ${label}`);
  }

  const unitPrice = dp[days];
  const normalPrice = (optionsMap.get(1)?.price || base1Day) * days;
  const savings = Math.max(0, normalPrice - unitPrice);

  return {
    unitPrice,
    normalPrice,
    savings,
    pricingNote: breakdownParts.join(" + "),
  };
};

// Auth Middleware
const authenticate = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ success: false, message: "Akses ditolak, token tidak ditemukan" });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Token tidak valid atau kadaluarsa" });
  }
};

// Ensure default admin and schema migrations exist
const ensureDefaultAdmin = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS gear_groups (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        slug VARCHAR(120) NOT NULL UNIQUE,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const [cols] = await pool.query("SHOW COLUMNS FROM gears LIKE 'group_id'");
    if (cols.length === 0) {
      await pool.query(
        "ALTER TABLE gears ADD COLUMN group_id INT NULL AFTER category_id, ADD CONSTRAINT fk_gears_group FOREIGN KEY (group_id) REFERENCES gear_groups(id) ON DELETE SET NULL"
      );
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS settings (
        setting_key VARCHAR(80) PRIMARY KEY,
        setting_value TEXT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
      ('store_name', 'MAGER OUTDOOR'),
      ('store_tagline', 'Rental Alat Camping & Outdoor'),
      ('receipt_footer_1', 'Terima kasih telah menyewa di Mager Outdoor!'),
      ('receipt_footer_2', 'Jaga alam, bawa pulang sampahmu.')
    `);

    const [rows] = await pool.query("SELECT id FROM users LIMIT 1");
    if (rows.length === 0) {
      const hashed = await bcrypt.hash("admin123", 10);
      await pool.query(
        "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'admin')",
        ["Admin Mager", "admin@mageroutdoor.com", hashed]
      );
      console.log("Default admin created: admin@mageroutdoor.com / admin123");
    }
  } catch (err) {
    console.warn("Note: Could not run startup checks yet:", err.message);
  }
};

// ==================== AUTH ROUTES ====================
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email dan password wajib diisi" });
    }
    const [rows] = await pool.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email.trim()]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: "Email atau password salah" });
    }
    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: "Email atau password salah" });
    }
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: user.role },
      JWT_SECRET,
      { expiresIn: "7d" }
    );
    res.json({
      success: true,
      data: {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/auth/register", authenticate, async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: "Nama, email, dan password wajib diisi" });
    }
    const hashed = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
      [name.trim(), email.trim(), hashed, role === "staff" ? "staff" : "admin"]
    );
    res.status(201).json({
      success: true,
      data: { id: result.insertId, name: name.trim(), email: email.trim(), role: role || "admin" },
    });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ success: false, message: "Email sudah terdaftar" });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/auth/profile", authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, name, email, role, created_at FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "User tidak ditemukan" });
    }
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==================== DASHBOARD ====================
app.get("/api/dashboard/stats", authenticate, async (_req, res) => {
  try {
    const [[gearStats]] = await pool.query(
      "SELECT COUNT(*) AS total_gears, COALESCE(SUM(stock), 0) AS total_stock FROM gears"
    );
    const [[bookingStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_bookings,
        SUM(CASE WHEN status IN ('pending', 'confirmed', 'ongoing') THEN 1 ELSE 0 END) AS active_bookings,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_bookings,
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS total_revenue
      FROM bookings
    `);
    const [recentBookings] = await pool.query(
      "SELECT id, booking_code, customer_name, start_date, end_date, duration_days, total_amount, payment_status, status, created_at FROM bookings ORDER BY created_at DESC LIMIT 5"
    );
    res.json({
      success: true,
      data: {
        ...gearStats,
        ...bookingStats,
        recentBookings,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==================== CATEGORIES ====================
app.get("/api/categories", async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const allowedSort = ["id", "name", "created_at"];
    const sortBy = allowedSort.includes(req.query.sortBy) ? req.query.sortBy : "name";
    const sortOrder = req.query.sortOrder === "desc" ? "DESC" : "ASC";

    const where = search ? "WHERE name LIKE ? OR description LIKE ?" : "";
    const params = search ? [`%${search}%`, `%${search}%`] : [];

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM categories ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT * FROM categories ${where} ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/categories", authenticate, async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Nama kategori wajib diisi" });
    }
    const slug = `${slugify(name)}-${Date.now().toString().slice(-4)}`;
    const [result] = await pool.query(
      "INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)",
      [name.trim(), slug, description || ""]
    );
    res.status(201).json({ success: true, data: { id: result.insertId, name: name.trim(), slug, description } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put("/api/categories/:id", authenticate, async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Nama kategori wajib diisi" });
    }
    await pool.query("UPDATE categories SET name = ?, description = ? WHERE id = ?", [
      name.trim(),
      description || "",
      req.params.id,
    ]);
    res.json({ success: true, message: "Kategori berhasil diperbarui" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete("/api/categories/:id", authenticate, async (req, res) => {
  try {
    await pool.query("DELETE FROM categories WHERE id = ?", [req.params.id]);
    res.json({ success: true, message: "Kategori berhasil dihapus" });
  } catch (err) {
    if (err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(400).json({
        success: false,
        message: "Kategori masih digunakan oleh alat camping, tidak bisa dihapus",
      });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==================== GEAR GROUPS ====================
app.get("/api/gear-groups", async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const allowedSort = ["id", "name", "created_at"];
    const sortBy = allowedSort.includes(req.query.sortBy) ? req.query.sortBy : "name";
    const sortOrder = req.query.sortOrder === "desc" ? "DESC" : "ASC";

    const where = search ? "WHERE name LIKE ? OR description LIKE ?" : "";
    const params = search ? [`%${search}%`, `%${search}%`] : [];

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM gear_groups ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT * FROM gear_groups ${where} ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/gear-groups", authenticate, async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Nama group wajib diisi" });
    }
    const slug = `${slugify(name)}-${Date.now().toString().slice(-4)}`;
    const [result] = await pool.query(
      "INSERT INTO gear_groups (name, slug, description) VALUES (?, ?, ?)",
      [name.trim(), slug, description || ""]
    );
    res.status(201).json({
      success: true,
      data: { id: result.insertId, name: name.trim(), slug, description },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put("/api/gear-groups/:id", authenticate, async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Nama group wajib diisi" });
    }
    await pool.query("UPDATE gear_groups SET name = ?, description = ? WHERE id = ?", [
      name.trim(),
      description || "",
      req.params.id,
    ]);
    res.json({ success: true, message: "Group berhasil diperbarui" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete("/api/gear-groups/:id", authenticate, async (req, res) => {
  try {
    await pool.query("DELETE FROM gear_groups WHERE id = ?", [req.params.id]);
    res.json({ success: true, message: "Group berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==================== GEARS & DYNAMIC PRICING ====================
app.get("/api/gears", async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const { category_id, group_id, status, sortBy: rawSort, sortOrder: rawOrder } = req.query;

    const allowedSort = ["id", "name", "price_1_day", "stock", "created_at"];
    const sortBy = allowedSort.includes(rawSort) ? `g.${rawSort}` : "g.created_at";
    const sortOrder = rawOrder === "asc" ? "ASC" : "DESC";

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push("(g.name LIKE ? OR g.description LIKE ? OR c.name LIKE ? OR gg.name LIKE ?)");
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (category_id) {
      conditions.push("g.category_id = ?");
      params.push(Number(category_id));
    }
    if (group_id) {
      conditions.push("g.group_id = ?");
      params.push(Number(group_id));
    }
    if (status) {
      conditions.push("g.status = ?");
      params.push(status);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM gears g
       LEFT JOIN categories c ON g.category_id = c.id
       LEFT JOIN gear_groups gg ON g.group_id = gg.id
       ${where}`,
      params
    );

    const [gears] = await pool.query(
      `SELECT g.*, c.name AS category_name, gg.name AS group_name
       FROM gears g
       LEFT JOIN categories c ON g.category_id = c.id
       LEFT JOIN gear_groups gg ON g.group_id = gg.id
       ${where}
       ORDER BY ${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    if (gears.length > 0) {
      const gearIds = gears.map((g) => g.id);
      const [tiers] = await pool.query(
        `SELECT * FROM gear_pricing_tiers WHERE gear_id IN (?) ORDER BY days ASC`,
        [gearIds]
      );
      const tierMap = new Map();
      for (const t of tiers) {
        if (!tierMap.has(t.gear_id)) tierMap.set(t.gear_id, []);
        tierMap.get(t.gear_id).push(t);
      }
      for (const g of gears) {
        g.pricing_tiers = tierMap.get(g.id) || [];
      }
    }

    res.json({
      success: true,
      data: gears,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/gears/:id", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT g.*, c.name AS category_name
       FROM gears g LEFT JOIN categories c ON g.category_id = c.id
       WHERE g.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Alat tidak ditemukan" });
    }
    const [tiers] = await pool.query(
      "SELECT * FROM gear_pricing_tiers WHERE gear_id = ? ORDER BY days ASC",
      [req.params.id]
    );
    rows[0].pricing_tiers = tiers;
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/gears", authenticate, upload.single("image"), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { category_id, group_id, name, description, stock, price_1_day, status, pricing_tiers } = req.body;
    if (!name || !category_id || !price_1_day) {
      return res.status(400).json({
        success: false,
        message: "Nama alat, kategori, dan harga 1 hari wajib diisi",
      });
    }

    let parsedTiers = [];
    if (pricing_tiers) {
      parsedTiers = typeof pricing_tiers === "string" ? JSON.parse(pricing_tiers) : pricing_tiers;
    }

    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const slug = `${slugify(name)}-${Date.now().toString().slice(-5)}`;
    const parsedGroupId = group_id ? Number(group_id) : null;

    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO gears (category_id, group_id, name, slug, description, stock, image_url, price_1_day, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(category_id),
        parsedGroupId,
        name.trim(),
        slug,
        description || "",
        Math.max(0, Number(stock) || 0),
        imageUrl,
        Number(price_1_day),
        status || "available",
      ]
    );

    const gearId = result.insertId;
    // Always ensure 1-day tier exists, plus custom tiers
    const tierValues = new Map();
    tierValues.set(1, { days: 1, label: "1 Hari", price: Number(price_1_day) });
    for (const t of parsedTiers) {
      const d = Number(t.days);
      const p = Number(t.price);
      if (d >= 1 && p > 0) {
        tierValues.set(d, {
          days: d,
          label: t.label?.trim() || (d === 7 ? "Paket 1 Minggu (7 Hari)" : `Paket ${d} Hari`),
          price: p,
        });
      }
    }

    for (const t of tierValues.values()) {
      await conn.query(
        "INSERT INTO gear_pricing_tiers (gear_id, days, label, price) VALUES (?, ?, ?, ?)",
        [gearId, t.days, t.label, t.price]
      );
    }

    await conn.commit();
    res.status(201).json({ success: true, data: { id: gearId, name: name.trim(), image_url: imageUrl } });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.put("/api/gears/:id", authenticate, upload.single("image"), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const gearId = req.params.id;
    const { category_id, group_id, name, description, stock, price_1_day, status, pricing_tiers } = req.body;

    const [existing] = await conn.query("SELECT * FROM gears WHERE id = ? LIMIT 1", [gearId]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: "Alat tidak ditemukan" });
    }

    let parsedTiers = [];
    if (pricing_tiers) {
      parsedTiers = typeof pricing_tiers === "string" ? JSON.parse(pricing_tiers) : pricing_tiers;
    }

    const imageUrl = req.file ? `/uploads/${req.file.filename}` : existing[0].image_url;
    const nextGroupId =
      group_id !== undefined ? (group_id ? Number(group_id) : null) : existing[0].group_id;

    await conn.beginTransaction();
    await conn.query(
      `UPDATE gears
       SET category_id = ?, group_id = ?, name = ?, description = ?, stock = ?, image_url = ?, price_1_day = ?, status = ?
       WHERE id = ?`,
      [
        Number(category_id || existing[0].category_id),
        nextGroupId,
        (name || existing[0].name).trim(),
        description !== undefined ? description : existing[0].description,
        stock !== undefined ? Math.max(0, Number(stock)) : existing[0].stock,
        imageUrl,
        price_1_day !== undefined ? Number(price_1_day) : existing[0].price_1_day,
        status || existing[0].status,
        gearId,
      ]
    );

    if (pricing_tiers !== undefined) {
      await conn.query("DELETE FROM gear_pricing_tiers WHERE gear_id = ?", [gearId]);
      const basePrice = Number(price_1_day !== undefined ? price_1_day : existing[0].price_1_day);
      const tierValues = new Map();
      tierValues.set(1, { days: 1, label: "1 Hari", price: basePrice });
      for (const t of parsedTiers) {
        const d = Number(t.days);
        const p = Number(t.price);
        if (d >= 1 && p > 0) {
          tierValues.set(d, {
            days: d,
            label: t.label?.trim() || (d === 7 ? "Paket 1 Minggu (7 Hari)" : `Paket ${d} Hari`),
            price: p,
          });
        }
      }
      for (const t of tierValues.values()) {
        await conn.query(
          "INSERT INTO gear_pricing_tiers (gear_id, days, label, price) VALUES (?, ?, ?, ?)",
          [gearId, t.days, t.label, t.price]
        );
      }
    }

    await conn.commit();
    res.json({ success: true, message: "Alat camping berhasil diperbarui" });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.delete("/api/gears/:id", authenticate, async (req, res) => {
  try {
    await pool.query("DELETE FROM gears WHERE id = ?", [req.params.id]);
    res.json({ success: true, message: "Alat camping berhasil dihapus" });
  } catch (err) {
    if (err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(400).json({
        success: false,
        message: "Alat ini memiliki riwayat booking, ubah status menjadi inactive jika ingin menonaktifkan",
      });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==================== PRICING CALCULATOR ====================
app.post("/api/pricing/calculate", async (req, res) => {
  try {
    const { items, start_date, end_date, duration_days } = req.body;
    const days = duration_days
      ? Math.max(1, Number(duration_days))
      : calcDurationDays(start_date, end_date);

    if (!Array.isArray(items) || items.length === 0) {
      return res.json({ success: true, data: { duration_days: days, items: [], total_amount: 0 } });
    }

    const gearIds = items.map((i) => Number(i.gear_id));
    const [gears] = await pool.query("SELECT * FROM gears WHERE id IN (?)", [gearIds]);
    const [tiers] = await pool.query(
      "SELECT * FROM gear_pricing_tiers WHERE gear_id IN (?) ORDER BY days ASC",
      [gearIds]
    );

    const gearMap = new Map(gears.map((g) => [g.id, g]));
    const tierMap = new Map();
    for (const t of tiers) {
      if (!tierMap.has(t.gear_id)) tierMap.set(t.gear_id, []);
      tierMap.get(t.gear_id).push(t);
    }

    let totalAmount = 0;
    let totalSavings = 0;
    const calculatedItems = [];

    for (const item of items) {
      const gear = gearMap.get(Number(item.gear_id));
      if (!gear) continue;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const calc = calculateOptimalPrice(gear.price_1_day, tierMap.get(gear.id), days);
      const subtotal = calc.unitPrice * qty;
      totalAmount += subtotal;
      totalSavings += calc.savings * qty;
      calculatedItems.push({
        gear_id: gear.id,
        gear_name: gear.name,
        quantity: qty,
        unit_price: calc.unitPrice,
        subtotal,
        savings: calc.savings * qty,
        pricing_note: calc.pricingNote,
      });
    }

    res.json({
      success: true,
      data: {
        duration_days: days,
        items: calculatedItems,
        total_amount: totalAmount,
        total_savings: totalSavings,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==================== BOOKINGS ====================
app.get("/api/bookings", authenticate, async (req, res) => {
  try {
    const { page, limit: rawLimit, offset: rawOffset, search } = parsePagination(req.query);
    const {
      status,
      payment_status,
      start_date,
      end_date,
      overlap_start,
      overlap_end,
      sortBy: rawSort,
      sortOrder: rawOrder,
    } = req.query;

    const limit = overlap_start ? Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 500)) : rawLimit;
    const offset = overlap_start ? 0 : rawOffset;

    const allowedSort = ["id", "booking_code", "customer_name", "start_date", "total_amount", "created_at"];
    const sortBy = allowedSort.includes(rawSort) ? rawSort : "created_at";
    const sortOrder = rawOrder === "asc" ? "ASC" : "DESC";

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push("(booking_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)");
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status) {
      conditions.push("status = ?");
      params.push(status);
    }
    if (payment_status) {
      conditions.push("payment_status = ?");
      params.push(payment_status);
    }
    if (start_date) {
      conditions.push("start_date >= ?");
      params.push(start_date);
    }
    if (end_date) {
      conditions.push("end_date <= ?");
      params.push(end_date);
    }
    if (overlap_start && overlap_end) {
      conditions.push("NOT (end_date < ? OR start_date > ?)");
      params.push(overlap_start, overlap_end);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM bookings ${where}`, params);
    const [bookings] = await pool.query(
      `SELECT * FROM bookings ${where} ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    if (bookings.length > 0) {
      const bookingIds = bookings.map((b) => b.id);
      const [items] = await pool.query(
        "SELECT * FROM booking_items WHERE booking_id IN (?)",
        [bookingIds]
      );
      const itemMap = new Map();
      for (const it of items) {
        if (!itemMap.has(it.booking_id)) itemMap.set(it.booking_id, []);
        itemMap.get(it.booking_id).push(it);
      }
      for (const b of bookings) {
        b.items = itemMap.get(b.id) || [];
      }
    }

    res.json({
      success: true,
      data: bookings,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/bookings/report", authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const {
      status,
      payment_status,
      start_date,
      end_date,
      export_all,
      sortBy: rawSort,
      sortOrder: rawOrder,
    } = req.query;

    const allowedSort = ["id", "booking_code", "customer_name", "start_date", "end_date", "total_amount", "created_at"];
    const sortBy = allowedSort.includes(rawSort) ? rawSort : "start_date";
    const sortOrder = rawOrder === "asc" ? "ASC" : "DESC";

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push("(booking_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)");
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status) {
      conditions.push("status = ?");
      params.push(status);
    }
    if (payment_status) {
      conditions.push("payment_status = ?");
      params.push(payment_status);
    }
    if (start_date) {
      conditions.push("start_date >= ?");
      params.push(start_date);
    }
    if (end_date) {
      conditions.push("start_date <= ?");
      params.push(end_date);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [[summary]] = await pool.query(
      `SELECT
         COUNT(*) AS total_transactions,
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS total_revenue,
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN dp_amount ELSE 0 END), 0) AS total_dp
       FROM bookings ${where}`,
      params
    );

    const total = Number(summary.total_transactions) || 0;
    const isExportAll = export_all === "true";

    const [bookings] = await pool.query(
      isExportAll
        ? `SELECT * FROM bookings ${where} ORDER BY ${sortBy} ${sortOrder}`
        : `SELECT * FROM bookings ${where} ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`,
      isExportAll ? params : [...params, limit, offset]
    );

    if (bookings.length > 0) {
      const bookingIds = bookings.map((b) => b.id);
      const [items] = await pool.query(
        "SELECT * FROM booking_items WHERE booking_id IN (?)",
        [bookingIds]
      );
      const itemMap = new Map();
      for (const it of items) {
        if (!itemMap.has(it.booking_id)) itemMap.set(it.booking_id, []);
        itemMap.get(it.booking_id).push(it);
      }
      for (const b of bookings) {
        b.items = itemMap.get(b.id) || [];
      }
    }

    const totalRevenue = Number(summary.total_revenue) || 0;
    const totalDp = Number(summary.total_dp) || 0;

    res.json({
      success: true,
      data: bookings,
      summary: {
        total_transactions: total,
        total_revenue: totalRevenue,
        total_dp: totalDp,
        total_remaining: Math.max(0, totalRevenue - totalDp),
      },
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/bookings/track/:code", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM bookings WHERE booking_code = ? LIMIT 1", [
      req.params.code.trim(),
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Kode booking tidak ditemukan" });
    }
    const [items] = await pool.query("SELECT * FROM booking_items WHERE booking_id = ?", [rows[0].id]);
    rows[0].items = items;
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/bookings", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      customer_name,
      customer_phone,
      customer_email,
      customer_id_number,
      start_date,
      end_date,
      items,
      dp_amount,
      payment_status,
      status,
      notes,
    } = req.body;

    if (!customer_name || !customer_phone || !start_date || !end_date) {
      return res.status(400).json({
        success: false,
        message: "Nama, No HP/WA, tanggal mulai, dan tanggal kembali wajib diisi",
      });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "Pilih minimal 1 alat camping" });
    }

    const durationDays = calcDurationDays(start_date, end_date);
    if (durationDays <= 0) {
      return res.status(400).json({ success: false, message: "Tanggal sewa tidak valid" });
    }

    await conn.beginTransaction();

    const gearIds = items.map((i) => Number(i.gear_id));
    const [gears] = await conn.query("SELECT * FROM gears WHERE id IN (?)", [gearIds]);
    const [tiers] = await conn.query(
      "SELECT * FROM gear_pricing_tiers WHERE gear_id IN (?) ORDER BY days ASC",
      [gearIds]
    );

    const gearMap = new Map(gears.map((g) => [g.id, g]));
    const tierMap = new Map();
    for (const t of tiers) {
      if (!tierMap.has(t.gear_id)) tierMap.set(t.gear_id, []);
      tierMap.get(t.gear_id).push(t);
    }

    // Check overlapping booked stock
    const [bookedRows] = await conn.query(
      `SELECT bi.gear_id, COALESCE(SUM(bi.quantity), 0) AS booked_qty
       FROM booking_items bi
       JOIN bookings b ON bi.booking_id = b.id
       WHERE bi.gear_id IN (?)
         AND b.status IN ('pending', 'confirmed', 'ongoing')
         AND NOT (b.end_date < ? OR b.start_date > ?)
       GROUP BY bi.gear_id`,
      [gearIds, start_date, end_date]
    );
    const bookedMap = new Map(bookedRows.map((r) => [r.gear_id, Number(r.booked_qty)]));

    let totalAmount = 0;
    const preparedItems = [];

    for (const item of items) {
      const gear = gearMap.get(Number(item.gear_id));
      if (!gear || gear.status !== "available") {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: `Alat "${gear?.name || item.gear_id}" tidak tersedia`,
        });
      }
      const qty = Math.max(1, Number(item.quantity) || 1);
      const alreadyBooked = bookedMap.get(gear.id) || 0;
      const availableStock = Math.max(0, gear.stock - alreadyBooked);
      if (qty > availableStock) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: `Stok "${gear.name}" pada tanggal tersebut tersisa ${availableStock} unit`,
        });
      }

      const calc = calculateOptimalPrice(gear.price_1_day, tierMap.get(gear.id), durationDays);
      const subtotal = calc.unitPrice * qty;
      totalAmount += subtotal;
      preparedItems.push({
        gear_id: gear.id,
        gear_name: gear.name,
        quantity: qty,
        unit_price: calc.unitPrice,
        subtotal,
        pricing_note: calc.pricingNote,
      });
    }

    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomPart = Math.floor(100 + Math.random() * 900);
    const bookingCode = `MGR-${datePart}-${randomPart}`;

    const [bookingRes] = await conn.query(
      `INSERT INTO bookings (
        booking_code, customer_name, customer_phone, customer_email, customer_id_number,
        start_date, end_date, duration_days, total_amount, dp_amount, payment_status, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingCode,
        customer_name.trim(),
        customer_phone.trim(),
        customer_email ? customer_email.trim() : null,
        customer_id_number ? customer_id_number.trim() : null,
        start_date,
        end_date,
        durationDays,
        totalAmount,
        Number(dp_amount) || 0,
        ["unpaid", "dp", "paid"].includes(payment_status) ? payment_status : "unpaid",
        ["pending", "confirmed", "ongoing", "returned", "cancelled"].includes(status)
          ? status
          : "pending",
        notes || "",
      ]
    );

    const bookingId = bookingRes.insertId;
    for (const pi of preparedItems) {
      await conn.query(
        `INSERT INTO booking_items (booking_id, gear_id, gear_name, quantity, unit_price, subtotal, pricing_note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [bookingId, pi.gear_id, pi.gear_name, pi.quantity, pi.unit_price, pi.subtotal, pi.pricing_note]
      );
    }

    await conn.commit();

    const [[created]] = await pool.query("SELECT * FROM bookings WHERE id = ?", [bookingId]);
    created.items = preparedItems;

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.put("/api/bookings/:id", authenticate, async (req, res) => {
  try {
    const { status, payment_status, dp_amount, notes, customer_name, customer_phone } = req.body;
    const [existing] = await pool.query("SELECT * FROM bookings WHERE id = ? LIMIT 1", [
      req.params.id,
    ]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: "Booking tidak ditemukan" });
    }
    const cur = existing[0];
    await pool.query(
      `UPDATE bookings
       SET status = ?, payment_status = ?, dp_amount = ?, notes = ?, customer_name = ?, customer_phone = ?
       WHERE id = ?`,
      [
        status || cur.status,
        payment_status || cur.payment_status,
        dp_amount !== undefined ? Number(dp_amount) : cur.dp_amount,
        notes !== undefined ? notes : cur.notes,
        customer_name ? customer_name.trim() : cur.customer_name,
        customer_phone ? customer_phone.trim() : cur.customer_phone,
        req.params.id,
      ]
    );
    res.json({ success: true, message: "Booking berhasil diperbarui" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete("/api/bookings/:id", authenticate, async (req, res) => {
  try {
    await pool.query("DELETE FROM bookings WHERE id = ?", [req.params.id]);
    res.json({ success: true, message: "Booking berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==================== SETTINGS ====================
const DEFAULT_SETTINGS = {
  store_name: "MAGER OUTDOOR",
  store_tagline: "Rental Alat Camping & Outdoor",
  receipt_footer_1: "Terima kasih telah menyewa di Mager Outdoor!",
  receipt_footer_2: "Jaga alam, bawa pulang sampahmu.",
};

app.get("/api/settings", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT setting_key, setting_value FROM settings");
    const data = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      data[row.setting_key] = row.setting_value ?? "";
    }
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put("/api/settings", authenticate, async (req, res) => {
  try {
    const allowedKeys = Object.keys(DEFAULT_SETTINGS);
    for (const key of allowedKeys) {
      if (req.body[key] !== undefined) {
        await pool.query(
          "INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
          [key, String(req.body[key])]
        );
      }
    }
    const [rows] = await pool.query("SELECT setting_key, setting_value FROM settings");
    const data = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      data[row.setting_key] = row.setting_value ?? "";
    }
    res.json({ success: true, message: "Pengaturan berhasil disimpan", data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Health Check
app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "Mager Outdoor API is running" });
});

app.listen(PORT, () => {
  console.log(`Mager Outdoor backend running on http://localhost:${PORT}`);
  ensureDefaultAdmin();
});
