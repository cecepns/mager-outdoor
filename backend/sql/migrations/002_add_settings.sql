-- Migration: 002_add_settings.sql
-- Deskripsi: Menambahkan tabel settings untuk pengaturan struk (header & footer) yang bisa diubah dari Admin
USE mager_outdoor;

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
