-- Mager Outdoor Camping Rental Database Schema
CREATE DATABASE IF NOT EXISTS mager_outdoor CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mager_outdoor;

-- Users (Admin / Staff)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin', 'staff') NOT NULL DEFAULT 'admin',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Categories
CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Gear Groups (Pengelompokan produk di admin, misal Camp & Tidur, Trekking)
CREATE TABLE IF NOT EXISTS gear_groups (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Camping Gear
CREATE TABLE IF NOT EXISTS gears (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  group_id INT NULL,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(170) NOT NULL UNIQUE,
  description TEXT,
  stock INT NOT NULL DEFAULT 1,
  image_url VARCHAR(255) NULL,
  price_1_day DECIMAL(12, 2) NOT NULL DEFAULT 0,
  status ENUM('available', 'maintenance', 'inactive') NOT NULL DEFAULT 'available',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_gears_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  CONSTRAINT fk_gears_group FOREIGN KEY (group_id) REFERENCES gear_groups(id) ON DELETE SET NULL
);

-- Dynamic Pricing Tiers (1 hari, 2 hari, 3 hari, 7 hari / 1 minggu, dst)
CREATE TABLE IF NOT EXISTS gear_pricing_tiers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gear_id INT NOT NULL,
  days INT NOT NULL,
  label VARCHAR(80) NOT NULL,
  price DECIMAL(12, 2) NOT NULL,
  UNIQUE KEY uq_gear_days (gear_id, days),
  CONSTRAINT fk_tiers_gear FOREIGN KEY (gear_id) REFERENCES gears(id) ON DELETE CASCADE
);

-- Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_code VARCHAR(30) NOT NULL UNIQUE,
  customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  customer_email VARCHAR(120) NULL,
  customer_id_number VARCHAR(50) NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  duration_days INT NOT NULL,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  dp_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  payment_status ENUM('unpaid', 'dp', 'paid') NOT NULL DEFAULT 'unpaid',
  status ENUM('pending', 'confirmed', 'ongoing', 'returned', 'cancelled') NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Booking Items
CREATE TABLE IF NOT EXISTS booking_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  gear_id INT NOT NULL,
  gear_name VARCHAR(150) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(12, 2) NOT NULL,
  subtotal DECIMAL(12, 2) NOT NULL,
  pricing_note VARCHAR(160) NULL,
  CONSTRAINT fk_items_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_gear FOREIGN KEY (gear_id) REFERENCES gears(id) ON DELETE RESTRICT
);

-- Store & Receipt Settings
CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value TEXT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
('store_name', 'MAGER OUTDOOR'),
('store_tagline', 'Rental Alat Camping & Outdoor'),
('receipt_footer_1', 'Terima kasih telah menyewa di Mager Outdoor!'),
('receipt_footer_2', 'Jaga alam, bawa pulang sampahmu.');

-- Sample Categories
INSERT INTO categories (id, name, slug, description) VALUES
(1, 'Tenda & Shelter', 'tenda-shelter', 'Tenda dome, tenda ultralight, flysheet, dan matras camping'),
(2, 'Carrier & Tas', 'carrier-tas', 'Tas gunung carrier 45L - 70L dan daypack outdoor'),
(3, 'Tidur & Hangat', 'tidur-hangat', 'Sleeping bag, matras angin, bantal tiup, dan jaket gunung'),
(4, 'Alat Masak & Api', 'alat-masak-api', 'Kompor portable, nesting, gas kaleng, dan peralatan kopi outdoor'),
(5, 'Penerangan & Aksesori', 'penerangan-aksesori', 'Headlamp, lampu tenda, trekking pole, dan kursi lipat')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- Sample Gear Groups
INSERT INTO gear_groups (id, name, slug, description) VALUES
(1, 'Camp & Tidur', 'camp-tidur', 'Perlengkapan tenda, tidur, matras, dan penerangan camp'),
(2, 'Trekking', 'trekking', 'Perlengkapan pendakian, tas carrier, dan aksesori tracking')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- Sample Gears
INSERT INTO gears (id, category_id, group_id, name, slug, description, stock, price_1_day, status) VALUES
(1, 1, 1, 'Tenda Dome Kapasitas 4 Orang Double Layer', 'tenda-dome-4p-double-layer', 'Tenda waterproof PU 3000mm, frame fiberglass/alloy kokoh, cocok untuk keluarga atau rombongan.', 8, 55000, 'available'),
(2, 1, 1, 'Tenda Ultralight 2 Orang Alloy Frame', 'tenda-ultralight-2p', 'Tenda ringan 1.8 kg dengan frame aluminium alloy, tahan angin gunung.', 10, 45000, 'available'),
(3, 2, 2, 'Carrier 60L + Raincover', 'carrier-60l-raincover', 'Tas gunung ergonomis dengan backsystem nyaman dan raincover bawaan.', 12, 35000, 'available'),
(4, 3, 1, 'Sleeping Bag Polar Bulu Angsa Sintetis', 'sleeping-bag-polar', 'Nyaman hingga suhu 5 derajat Celcius, compact dan ringan.', 20, 20000, 'available'),
(5, 4, 1, 'Paket Kompor Windproof + Nesting 4 Orang', 'paket-kompor-nesting', 'Kompor bunga anti angin lengkap dengan nesting panci, wajan, dan teko.', 15, 25000, 'available'),
(6, 5, 1, 'Kursi Lipat Camping + Meja Portable', 'kursi-meja-portable', 'Set santai camping estetik, kuat menahan beban hingga 120 kg.', 10, 30000, 'available'),
(7, 5, 2, 'Headlamp LED Rechargeable 500 Lumens', 'headlamp-led-500lm', 'Lampu kepala tahan air IPX4 dengan baterai tahan hingga 12 jam.', 18, 15000, 'available'),
(8, 1, 1, 'Flysheet 3x4m + 2 Tiang Besi', 'flysheet-3x4-tiang', 'Pelindung hujan dan terik matahari untuk area santai camp.', 9, 25000, 'available')
ON DUPLICATE KEY UPDATE name = VALUES(name), group_id = VALUES(group_id);

-- Sample Dynamic Pricing Tiers (1 Hari, 2 Hari, 3 Hari, 7 Hari / 1 Minggu)
INSERT INTO gear_pricing_tiers (gear_id, days, label, price) VALUES
(1, 1, '1 Hari', 55000),
(1, 2, 'Paket 2 Hari', 95000),
(1, 3, 'Paket 3 Hari', 135000),
(1, 7, 'Paket 1 Minggu (7 Hari)', 275000),

(2, 1, '1 Hari', 45000),
(2, 2, 'Paket 2 Hari', 80000),
(2, 3, 'Paket 3 Hari', 110000),
(2, 7, 'Paket 1 Minggu (7 Hari)', 225000),

(3, 1, '1 Hari', 35000),
(3, 2, 'Paket 2 Hari', 60000),
(3, 3, 'Paket 3 Hari', 85000),
(3, 7, 'Paket 1 Minggu (7 Hari)', 170000),

(4, 1, '1 Hari', 20000),
(4, 2, 'Paket 2 Hari', 35000),
(4, 7, 'Paket 1 Minggu (7 Hari)', 95000),

(5, 1, '1 Hari', 25000),
(5, 2, 'Paket 2 Hari', 45000),
(5, 7, 'Paket 1 Minggu (7 Hari)', 120000),

(6, 1, '1 Hari', 30000),
(6, 2, 'Paket 2 Hari', 50000),
(6, 7, 'Paket 1 Minggu (7 Hari)', 140000),

(7, 1, '1 Hari', 15000),
(7, 2, 'Paket 2 Hari', 25000),
(7, 7, 'Paket 1 Minggu (7 Hari)', 70000),

(8, 1, '1 Hari', 25000),
(8, 2, 'Paket 2 Hari', 45000),
(8, 7, 'Paket 1 Minggu (7 Hari)', 120000)
ON DUPLICATE KEY UPDATE price = VALUES(price), label = VALUES(label);

-- Sample Bookings
INSERT INTO bookings (id, booking_code, customer_name, customer_phone, customer_email, customer_id_number, start_date, end_date, duration_days, total_amount, dp_amount, payment_status, status, notes) VALUES
(1, 'MGR-20261220-001', 'Budi Santoso', '081234567890', 'budi@example.com', '3273011234560001', '2026-12-21', '2026-12-23', 2, 175000, 100000, 'dp', 'confirmed', 'Ambil jam 09.00 pagi'),
(2, 'MGR-20261220-002', 'Siti Rahmawati', '085678901234', 'siti@example.com', '3273026543210002', '2026-12-22', '2026-12-29', 7, 395000, 395000, 'paid', 'ongoing', 'Sewa 1 minggu ke Ranu Kumbolo')
ON DUPLICATE KEY UPDATE customer_name = VALUES(customer_name);

INSERT INTO booking_items (booking_id, gear_id, gear_name, quantity, unit_price, subtotal, pricing_note) VALUES
(1, 1, 'Tenda Dome Kapasitas 4 Orang Double Layer', 1, 95000, 95000, '1x Paket 2 Hari'),
(1, 2, 'Tenda Ultralight 2 Orang Alloy Frame', 1, 80000, 80000, '1x Paket 2 Hari'),
(2, 2, 'Tenda Ultralight 2 Orang Alloy Frame', 1, 225000, 225000, '1x Paket 1 Minggu (7 Hari)'),
(2, 3, 'Carrier 60L + Raincover', 1, 170000, 170000, '1x Paket 1 Minggu (7 Hari)');
