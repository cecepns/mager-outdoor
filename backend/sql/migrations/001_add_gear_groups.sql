-- Migration: 001_add_gear_groups.sql
-- Deskripsi: Menambahkan tabel gear_groups dan relasi group_id pada tabel gears
USE mager_outdoor;

-- 1. Buat tabel gear_groups jika belum ada
CREATE TABLE IF NOT EXISTS gear_groups (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tambahkan kolom group_id pada tabel gears jika belum ada (kompatibel MySQL 5.7 / 8.x)
SET @col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'gears'
    AND COLUMN_NAME = 'group_id'
);

SET @sql_add_col := IF(
  @col_exists = 0,
  'ALTER TABLE gears ADD COLUMN group_id INT NULL AFTER category_id, ADD CONSTRAINT fk_gears_group FOREIGN KEY (group_id) REFERENCES gear_groups(id) ON DELETE SET NULL',
  'SELECT "Kolom group_id sudah ada pada tabel gears" AS info'
);

PREPARE stmt FROM @sql_add_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Sample data awal group produk (opsional)
INSERT INTO gear_groups (id, name, slug, description) VALUES
(1, 'Camp & Tidur', 'camp-tidur', 'Perlengkapan tenda, tidur, matras, dan penerangan camp'),
(2, 'Trekking', 'trekking', 'Perlengkapan pendakian, tas carrier, dan aksesori tracking')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);
