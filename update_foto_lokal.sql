-- ============================================================
-- Arahkan foto semua produk ke folder lokal:  images/products/<SKU>.jpg
-- Jalankan sekali di Supabase > SQL Editor.
--
-- Contoh: produk ber-SKU MCU-ESP32-01  ->  images/products/MCU-ESP32-01.jpg
-- Produk yang filenya belum kamu taruh di folder TETAP aman: otomatis
-- tampil placeholder berlabel nama produk (tidak ada gambar rusak).
-- Jadi kamu bisa menambah foto bertahap tanpa mengubah kode apa pun.
-- ============================================================

update public.products
set image_url = 'images/products/' || sku || '.jpg',
    gallery   = '[]'::jsonb
where sku is not null;

-- Opsional: kalau satu produk mau pakai URL (bukan file lokal), contoh:
-- update public.products set image_url = 'https://contoh.com/foto.jpg' where sku = 'MCU-ESP32-01';

-- Opsional: foto tambahan untuk galeri (tampil sebagai thumbnail di halaman detail):
-- update public.products
--   set gallery = '["images/products/MCU-ESP32-01.jpg","images/products/MCU-ESP32-01-2.jpg"]'::jsonb
--   where sku = 'MCU-ESP32-01';
