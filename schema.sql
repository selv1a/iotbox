-- ============================================================
-- IoTBox — Skema Database Supabase (PostgreSQL)
-- Jalankan file ini di: Supabase Dashboard > SQL Editor > New query
--
-- CATATAN GAMBAR PRODUK:
-- Karena kita tidak boleh memakai foto asli milik toko/vendor lain
-- tanpa izin, semua gambar di bawah memakai placehold.co — kotak
-- polos berlabel nama produk (BUKAN foto acak/pemandangan). Warna
-- kotak dikelompokkan per kategori biar katalog tetap enak dilihat.
-- Ganti image_url / gallery dengan foto asli kapan saja lewat
-- panel admin kalau sudah punya foto produk sungguhan.
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- TABEL: profiles
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- TABEL: stores
-- ------------------------------------------------------------
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rating numeric(2,1) not null default 0 check (rating >= 0 and rating <= 5),
  description text,
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- TABEL: products
-- gallery = daftar URL foto tambahan untuk galeri di halaman detail
-- ------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references public.stores(id) on delete set null,
  name text not null,
  sku text,
  category text not null,
  price numeric not null default 0,
  stock int not null default 0,
  image_url text,
  gallery jsonb,
  short_desc text,
  description text,
  specs jsonb,
  rating_avg numeric(2,1) default 0,
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- TABEL: reviews
-- ------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- TABEL: orders & order_items
-- ------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  total numeric not null default 0,
  status text not null default 'pending' check (status in ('pending','paid','shipped','completed','cancelled')),
  created_at timestamptz default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  qty int not null default 1,
  price numeric not null
);

-- ============================================================
-- FUNGSI HELPER
-- ============================================================
create or replace function public.is_admin()
returns boolean language sql security definer stable as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.update_product_rating()
returns trigger language plpgsql as $$
begin
  update public.products
  set rating_avg = (select round(avg(rating)::numeric, 1) from public.reviews where product_id = coalesce(new.product_id, old.product_id))
  where id = coalesce(new.product_id, old.product_id);
  return new;
end;
$$;

create trigger trg_update_rating
after insert or update or delete on public.reviews
for each row execute function public.update_product_rating();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.profiles enable row level security;
alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.reviews enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Lihat profil sendiri atau semua jika admin" on public.profiles for select using (auth.uid() = id or public.is_admin());
create policy "Buat profil sendiri saat signup" on public.profiles for insert with check (auth.uid() = id);
create policy "Ubah profil sendiri atau oleh admin" on public.profiles for update using (auth.uid() = id or public.is_admin());

create policy "Semua orang bisa lihat toko" on public.stores for select using (true);
create policy "Hanya admin bisa tambah toko" on public.stores for insert with check (public.is_admin());
create policy "Hanya admin bisa ubah toko" on public.stores for update using (public.is_admin());
create policy "Hanya admin bisa hapus toko" on public.stores for delete using (public.is_admin());

create policy "Semua orang bisa lihat produk" on public.products for select using (true);
create policy "Hanya admin bisa tambah produk" on public.products for insert with check (public.is_admin());
create policy "Hanya admin bisa ubah produk" on public.products for update using (public.is_admin());
create policy "Hanya admin bisa hapus produk" on public.products for delete using (public.is_admin());

create policy "Semua orang bisa lihat ulasan" on public.reviews for select using (true);
create policy "Pengguna login bisa menulis ulasan atas nama sendiri" on public.reviews for insert with check (auth.uid() = user_id);
create policy "Hapus ulasan sendiri atau oleh admin" on public.reviews for delete using (auth.uid() = user_id or public.is_admin());

create policy "Lihat pesanan sendiri atau semua jika admin" on public.orders for select using (auth.uid() = user_id or public.is_admin());
create policy "Buat pesanan atas nama sendiri" on public.orders for insert with check (auth.uid() = user_id);
create policy "Admin bisa ubah status pesanan" on public.orders for update using (public.is_admin());

create policy "Lihat item pesanan sendiri atau semua jika admin" on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
);
create policy "Tambah item pesanan pada pesanan sendiri" on public.order_items for insert with check (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
);

-- ============================================================
-- DATA CONTOH — 2 toko + 30 produk komponen IoT
-- (beberapa stok 0 / habis, dengan sengaja, untuk uji tampilan)
-- ============================================================
insert into public.stores (name, rating, description) values
  ('Maker Elektronika', 4.8, 'Spesialis komponen mikrokontroler dan sensor untuk proyek IoT & robotika.'),
  ('Komponen Nusantara', 4.5, 'Toko komponen elektronik dengan pengiriman cepat ke seluruh Indonesia.'),
  ('Gudang Sensor ID', 4.6, 'Fokus menjual sensor dan modul komunikasi untuk kebutuhan riset & industri.');

insert into public.products (store_id, name, sku, category, price, stock, image_url, gallery, short_desc, description, specs)
select s.id, v.name, v.sku, v.category, v.price, v.stock, v.image_url, v.gallery::jsonb, v.short_desc, v.description, v.specs::jsonb
from (values

  -- ===== MIKROKONTROLER =====
  ('Maker Elektronika', 'ESP32 DevKit V1', 'MCU-ESP32-01', 'Mikrokontroler', 65000, 42,
   'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=ESP32+DevKit+V1',
   '["https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=ESP32+DevKit+V1", "https://placehold.co/600x450/1d4ed8/ffffff?font=roboto&text=ESP32+-+Tampak+Pin"]',
   'Mikrokontroler Wi-Fi + Bluetooth untuk proyek IoT',
   'ESP32 DevKit V1 adalah board mikrokontroler dengan konektivitas Wi-Fi dan Bluetooth bawaan, cocok untuk proyek smart home, monitoring sensor jarak jauh, dan komunikasi machine-to-machine. Mendukung pemrograman via Arduino IDE.',
   '{"Tegangan Operasi": "3.3V - 5V (via USB)", "Konektivitas": "Wi-Fi 802.11 b/g/n, Bluetooth 4.2", "GPIO": "30 pin", "Clock Speed": "240 MHz (dual-core)"}'),

  ('Maker Elektronika', 'Arduino Uno R3', 'MCU-UNO-01', 'Mikrokontroler', 95000, 30,
   'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=Arduino+Uno+R3',
   '["https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=Arduino+Uno+R3", "https://placehold.co/600x450/1d4ed8/ffffff?font=roboto&text=Arduino+Uno+-+Kemasan"]',
   'Board mikrokontroler ATmega328 paling populer untuk pemula',
   'Arduino Uno R3 berbasis mikrokontroler ATmega328 dengan 14 pin digital I/O (6 di antaranya bisa PWM) dan 6 pin analog. Ideal untuk belajar dasar elektronika dan mengendalikan sensor/aktuator seperti kipas, relay, dan LCD.',
   '{"Mikrokontroler": "ATmega328P", "Pin Digital I/O": "14 (6 PWM)", "Pin Analog": "6", "Clock Speed": "16 MHz", "Catu Daya": "USB / Adaptor 7-12V"}'),

  ('Maker Elektronika', 'NodeMCU ESP8266 V3', 'MCU-ESP8266-01', 'Mikrokontroler', 42000, 55,
   'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=NodeMCU+ESP8266', '[]',
   'Board Wi-Fi murah untuk proyek IoT skala kecil',
   'NodeMCU berbasis ESP8266 menyediakan konektivitas Wi-Fi dengan harga terjangkau, cocok untuk proyek IoT skala kecil seperti smart plug, sensor jarak jauh, atau notifikasi berbasis cloud.',
   '{"Konektivitas": "Wi-Fi 802.11 b/g/n", "GPIO": "11 pin digital", "Catu Daya": "5V via micro-USB"}'),

  ('Komponen Nusantara', 'Raspberry Pi Pico W', 'MCU-PICOW-01', 'Mikrokontroler', 78000, 40,
   'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=Raspberry+Pi+Pico+W', '[]',
   'Mikrokontroler RP2040 dengan Wi-Fi bawaan',
   'Raspberry Pi Pico W memakai chip RP2040 dual-core dengan tambahan modul Wi-Fi, cocok untuk proyek IoT ringan yang butuh daya rendah dan pemrograman MicroPython/C++.',
   '{"Chip": "RP2040 dual-core ARM Cortex-M0+", "Konektivitas": "Wi-Fi 802.11n", "GPIO": "26 pin", "Clock Speed": "133 MHz"}'),

  ('Komponen Nusantara', 'Arduino Nano', 'MCU-NANO-01', 'Mikrokontroler', 58000, 0,
   'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=Arduino+Nano', '[]',
   'Versi mini Arduino Uno, cocok untuk proyek ringkas',
   'Arduino Nano memiliki fungsi setara Arduino Uno dalam ukuran jauh lebih kecil, pas untuk proyek wearable atau ruang terbatas di breadboard.',
   '{"Mikrokontroler": "ATmega328P", "Ukuran": "18 x 45 mm", "Pin Digital I/O": "14 (6 PWM)"}'),

  ('Komponen Nusantara', 'Arduino Mega 2560', 'MCU-MEGA-01', 'Mikrokontroler', 185000, 15,
   'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=Arduino+Mega+2560', '[]',
   'Board dengan pin I/O terbanyak untuk proyek kompleks',
   'Arduino Mega 2560 menyediakan 54 pin digital I/O dan 16 pin analog, cocok untuk proyek yang membutuhkan banyak sensor dan aktuator sekaligus, seperti printer 3D atau sistem kendali multi-sensor.',
   '{"Mikrokontroler": "ATmega2560", "Pin Digital I/O": "54 (15 PWM)", "Pin Analog": "16", "Flash Memory": "256 KB"}'),

  ('Gudang Sensor ID', 'STM32 Blue Pill (STM32F103C8T6)', 'MCU-STM32-01', 'Mikrokontroler', 48000, 0,
   'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=STM32+Blue+Pill', '[]',
   'Board ARM Cortex-M3 performa tinggi harga terjangkau',
   'STM32 Blue Pill memakai chip ARM Cortex-M3 dengan clock lebih tinggi dari Arduino Uno, cocok untuk proyek yang butuh pemrosesan cepat seperti pengolahan sinyal sensor real-time.',
   '{"Chip": "STM32F103C8T6 ARM Cortex-M3", "Clock Speed": "72 MHz", "Flash Memory": "64 KB"}'),

  -- ===== SENSOR =====
  ('Komponen Nusantara', 'Sensor Suhu & Kelembapan DHT11', 'SEN-DHT11-01', 'Sensor', 18000, 120,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+DHT11', '[]',
   'Sensor digital suhu dan kelembapan udara',
   'DHT11 mengukur suhu dan kelembapan udara sekitar dengan stabilitas tinggi dan kalibrasi akurat tersimpan di OTP memory. Cocok untuk sistem kendali otomatis seperti kipas angin pintar atau monitoring ruangan.',
   '{"Rentang Suhu": "0-50°C (±2°C)", "Rentang Kelembapan": "20-90% RH (±5%)", "Interface": "Single-wire digital", "Jarak Transmisi": "hingga 20 meter"}'),

  ('Komponen Nusantara', 'Sensor Ultrasonik HC-SR04', 'SEN-HCSR04-01', 'Sensor', 15000, 95,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+HC-SR04', '[]',
   'Sensor jarak berbasis gelombang ultrasonik',
   'HC-SR04 mengukur jarak objek dengan memancarkan pulsa ultrasonik 40kHz dan menghitung waktu pantulnya. Cocok untuk deteksi objek, parkir otomatis, atau kendali kipas berbasis keberadaan orang.',
   '{"Jangkauan": "2 - 450 cm", "Sudut Deteksi": "±15°", "Tegangan": "5V DC", "Trigger Pulse": "40 KHz"}'),

  ('Komponen Nusantara', 'Sensor Gas MQ-135', 'SEN-MQ135-01', 'Sensor', 25000, 70,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+MQ-135', '[]',
   'Sensor kualitas udara untuk deteksi CO2 & gas berbahaya',
   'MQ-135 sensitif terhadap amonia, sulfida, benzena, asap, dan CO2 — cocok dipakai pada sistem pemantauan kualitas udara ruangan maupun luar ruangan berbasis IoT.',
   '{"Gas Terdeteksi": "NH3, NOx, CO2, benzena, asap", "Tegangan Kerja": "5V", "Waktu Pemanasan": "20 detik - 24 jam untuk akurasi optimal"}'),

  ('Komponen Nusantara', 'Sensor PZEM-004T', 'SEN-PZEM004T-01', 'Sensor', 85000, 25,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+PZEM-004T', '[]',
   'Modul pengukur tegangan, arus, daya, dan frekuensi AC',
   'PZEM-004T mengukur parameter listrik AC secara real-time (tegangan, arus, daya, frekuensi, energi) dan cocok untuk sistem proteksi serta monitoring beban listrik rumah tangga berbasis IoT.',
   '{"Tegangan Terukur": "80-260V AC", "Arus Terukur": "0-100A", "Akurasi": "0.5%", "Interface": "TTL/UART"}'),

  ('Komponen Nusantara', 'Sensor Gerak PIR HC-SR501', 'SEN-PIR-01', 'Sensor', 12000, 110,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+PIR', '[]',
   'Sensor pendeteksi gerakan berbasis infrared pasif',
   'Sensor PIR mendeteksi perubahan radiasi inframerah dari tubuh manusia, umum dipakai untuk lampu otomatis, sistem keamanan smart home, dan penghitung orang/barang.',
   '{"Jarak Deteksi": "hingga 7 meter", "Sudut Deteksi": "120°", "Delay Output": "dapat diatur"}'),

  ('Gudang Sensor ID', 'Sensor Gas MQ-2 (Asap & LPG)', 'SEN-MQ2-01', 'Sensor', 17000, 60,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+MQ-2', '[]',
   'Sensor pendeteksi asap, LPG, dan gas mudah terbakar',
   'MQ-2 cocok untuk sistem peringatan dini kebocoran gas rumah tangga atau deteksi kebakaran berbasis asap pada sistem keamanan IoT.',
   '{"Gas Terdeteksi": "LPG, butana, propana, metana, asap", "Tegangan Kerja": "5V", "Jangkauan Deteksi": "300-10.000 ppm"}'),

  ('Gudang Sensor ID', 'Sensor Hujan FC-37', 'SEN-RAIN-01', 'Sensor', 13000, 25,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+Hujan+FC-37', '[]',
   'Modul deteksi air hujan untuk sistem otomatisasi outdoor',
   'Sensor hujan FC-37 mendeteksi tetesan air di papan sensornya, cocok untuk menutup jemuran otomatis atau mematikan sistem irigasi saat hujan turun.',
   '{"Tegangan": "5V", "Output": "Digital & Analog", "Material": "Papan nikel tahan korosi"}'),

  ('Gudang Sensor ID', 'Sensor Kelembapan Tanah', 'SEN-SOIL-01', 'Sensor', 11000, 0,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+Kelembapan+Tanah', '[]',
   'Sensor untuk sistem irigasi tanaman otomatis',
   'Sensor ini mengukur tingkat kelembapan tanah dan sering dipakai pada proyek smart farming untuk mengatur penyiraman otomatis berbasis IoT.',
   '{"Tegangan": "3.3V - 5V", "Output": "Digital & Analog", "Aplikasi": "Smart farming, irigasi otomatis"}'),

  ('Gudang Sensor ID', 'Load Cell 5kg + Modul HX711', 'SEN-LOADCELL-01', 'Sensor', 32000, 18,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Load+Cell+%2B+HX711', '[]',
   'Sensor berat untuk timbangan digital berbasis mikrokontroler',
   'Load cell dipasangkan dengan modul penguat HX711 untuk membaca perubahan berat secara presisi, cocok untuk proyek timbangan pintar atau pemantauan stok berbasis berat.',
   '{"Kapasitas": "5 kg", "Modul Penguat": "HX711 24-bit ADC", "Interface": "Digital (2 pin)"}'),

  ('Gudang Sensor ID', 'Sensor Infrared Obstacle', 'SEN-IR-01', 'Sensor', 9000, 70,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+IR+Obstacle', '[]',
   'Sensor pendeteksi halangan jarak dekat berbasis infrared',
   'Sensor ini memancarkan sinar infrared dan mendeteksi pantulannya untuk mengenali objek di depannya — umum dipakai pada robot penghindar halangan.',
   '{"Jarak Deteksi": "2-30 cm (dapat disetel)", "Tegangan": "3.3V - 5V", "Output": "Digital"}'),

  ('Gudang Sensor ID', 'Sensor Api (Flame Sensor)', 'SEN-FLAME-01', 'Sensor', 10000, 0,
   'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+Api', '[]',
   'Sensor pendeteksi nyala api untuk sistem keamanan kebakaran',
   'Flame sensor mendeteksi radiasi inframerah dari api pada rentang panjang gelombang tertentu, cocok untuk sistem peringatan dini kebakaran berbasis IoT.',
   '{"Jarak Deteksi": "hingga 100 cm", "Sudut Deteksi": "60°", "Tegangan": "3.3V - 5V"}'),

  -- ===== AKTUATOR & MODUL =====
  ('Maker Elektronika', 'Modul RFID RC522', 'MOD-RFID-01', 'Aktuator & Modul', 22000, 60,
   'https://placehold.co/600x450/ca8a04/ffffff?font=roboto&text=Modul+RFID+RC522', '[]',
   'Modul pembaca kartu RFID 13.56MHz',
   'RFID-RC522 digunakan untuk membaca kartu/tag identifikasi pasif, cocok untuk sistem akses pintu otomatis, presensi, atau pelacakan inventaris berbasis machine-to-machine.',
   '{"Frekuensi": "13.56 MHz", "Interface": "SPI", "Jarak Baca": "hingga 5 cm", "Tegangan": "3.3V"}'),

  ('Maker Elektronika', 'Modul Relay 2 Channel 5V', 'MOD-RELAY2-01', 'Aktuator & Modul', 17000, 80,
   'https://placehold.co/600x450/ca8a04/ffffff?font=roboto&text=Modul+Relay+2+Channel', '[]',
   'Modul saklar elektromagnetik 2 channel',
   'Modul relay 2 channel memungkinkan mikrokontroler mengendalikan perangkat bertegangan tinggi (seperti lampu atau kipas AC) dengan sinyal logika rendah dari Arduino/ESP32.',
   '{"Channel": "2", "Tegangan Kontrol": "5V", "Kapasitas Switching": "250V AC / 10A"}'),

  -- ===== KOMUNIKASI =====
  ('Gudang Sensor ID', 'Modul GPS NEO-6M', 'COM-GPS-01', 'Komunikasi', 65000, 20,
   'https://placehold.co/600x450/7c3aed/ffffff?font=roboto&text=Modul+GPS+NEO-6M', '[]',
   'Modul penerima sinyal GPS untuk pelacakan lokasi',
   'NEO-6M menerima sinyal satelit GPS dan mengirim data koordinat lewat UART, cocok untuk proyek pelacak kendaraan atau logger lokasi berbasis IoT.',
   '{"Interface": "UART (TX/RX)", "Akurasi Posisi": "~2.5 meter", "Tegangan": "3.3V - 5V"}'),

  ('Gudang Sensor ID', 'Modul Bluetooth HC-05', 'COM-BT-01', 'Komunikasi', 35000, 0,
   'https://placehold.co/600x450/7c3aed/ffffff?font=roboto&text=Modul+Bluetooth+HC-05', '[]',
   'Modul komunikasi nirkabel Bluetooth serial',
   'HC-05 memungkinkan mikrokontroler berkomunikasi dengan smartphone atau komputer lewat Bluetooth, cocok untuk kendali jarak dekat seperti robot atau smart switch.',
   '{"Protokol": "Bluetooth 2.0 Serial Port Profile", "Jangkauan": "hingga 10 meter", "Tegangan": "3.3V - 5V"}'),

  ('Gudang Sensor ID', 'Modul GSM/GPRS SIM800L', 'COM-GSM-01', 'Komunikasi', 55000, 12,
   'https://placehold.co/600x450/7c3aed/ffffff?font=roboto&text=Modul+SIM800L', '[]',
   'Modul komunikasi seluler untuk kirim SMS/data dari jarak jauh',
   'SIM800L memungkinkan perangkat IoT mengirim notifikasi SMS atau data lewat jaringan GSM/GPRS tanpa bergantung pada Wi-Fi — cocok untuk monitoring di area tanpa internet.',
   '{"Jaringan": "Quad-band GSM/GPRS", "Tegangan": "3.4V - 4.4V (butuh regulator)", "Interface": "UART"}'),

  ('Gudang Sensor ID', 'Modul LoRa SX1278 433MHz', 'COM-LORA-01', 'Komunikasi', 72000, 10,
   'https://placehold.co/600x450/7c3aed/ffffff?font=roboto&text=Modul+LoRa+SX1278', '[]',
   'Modul komunikasi nirkabel jarak jauh hemat daya',
   'LoRa SX1278 memungkinkan transmisi data hingga beberapa kilometer dengan konsumsi daya rendah, ideal untuk jaringan sensor IoT skala luas seperti pertanian atau pemantauan lingkungan.',
   '{"Frekuensi": "433 MHz", "Jangkauan": "hingga 3 km (line of sight)", "Interface": "SPI"}'),

  -- ===== DISPLAY =====
  ('Komponen Nusantara', 'LCD 16x2 dengan Modul I2C', 'DIS-LCD16-01', 'Display', 28000, 50,
   'https://placehold.co/600x450/0891b2/ffffff?font=roboto&text=LCD+16x2+I2C', '[]',
   'Layar karakter untuk menampilkan data sensor',
   'LCD 16x2 dengan modul I2C memudahkan pengkabelan (cuma 4 pin) untuk menampilkan status sensor, suhu, atau pesan sistem langsung dari mikrokontroler.',
   '{"Ukuran": "16 karakter x 2 baris", "Interface": "I2C (4 pin)", "Tegangan": "5V"}'),

  ('Komponen Nusantara', 'OLED Display 0.96" SSD1306', 'DIS-OLED-01', 'Display', 32000, 0,
   'https://placehold.co/600x450/0891b2/ffffff?font=roboto&text=OLED+0.96+SSD1306', '[]',
   'Layar OLED mini beresolusi tinggi hemat daya',
   'OLED SSD1306 menampilkan teks maupun grafik sederhana dengan konsumsi daya rendah, cocok untuk dashboard mini proyek IoT portable.',
   '{"Ukuran": "0.96 inch, 128x64 px", "Interface": "I2C", "Tegangan": "3.3V - 5V"}'),

  -- ===== CATU DAYA =====
  ('Maker Elektronika', 'Modul Step Down LM2596', 'PWR-LM2596-01', 'Catu Daya', 14000, 45,
   'https://placehold.co/600x450/dc2626/ffffff?font=roboto&text=Modul+Step+Down+LM2596', '[]',
   'Modul penurun tegangan DC-DC yang bisa disetel',
   'LM2596 menurunkan tegangan input DC ke level yang dibutuhkan rangkaian (mis. dari 12V ke 5V), penting untuk mencatu sensor atau modul yang sensitif terhadap tegangan berlebih.',
   '{"Tegangan Input": "3-40V DC", "Tegangan Output": "1.25-37V DC (adjustable)", "Arus Maksimal": "3A"}'),

  ('Maker Elektronika', 'Modul Charger Baterai TP4056', 'PWR-TP4056-01', 'Catu Daya', 8000, 55,
   'https://placehold.co/600x450/dc2626/ffffff?font=roboto&text=Modul+TP4056', '[]',
   'Modul pengisi daya baterai lithium via USB',
   'TP4056 memudahkan pengisian ulang baterai lithium 3.7V lewat USB dengan proteksi arus berlebih, cocok untuk proyek IoT portable bertenaga baterai.',
   '{"Tipe Baterai": "Li-ion/LiPo 3.7V", "Input": "Micro-USB 5V", "Arus Charge": "hingga 1A"}'),

  ('Komponen Nusantara', 'Baterai 18650 3.7V 2600mAh', 'PWR-18650-01', 'Catu Daya', 25000, 0,
   'https://placehold.co/600x450/dc2626/ffffff?font=roboto&text=Baterai+18650', '[]',
   'Baterai lithium isi ulang untuk proyek portable',
   'Baterai 18650 umum dipakai sebagai sumber daya portable untuk proyek IoT yang butuh mobilitas, seperti tracker GPS atau sensor luar ruangan.',
   '{"Tegangan Nominal": "3.7V", "Kapasitas": "2600 mAh", "Tipe": "Li-ion isi ulang"}'),

  -- ===== AKSESORIS =====
  ('Maker Elektronika', 'Breadboard 830 Titik', 'ACC-BREAD-01', 'Aksesoris', 20000, 100,
   'https://placehold.co/600x450/475569/ffffff?font=roboto&text=Breadboard+830', '[]',
   'Papan prototyping tanpa solder untuk eksperimen rangkaian',
   'Breadboard 830 titik memungkinkan merangkai komponen elektronik tanpa solder, ideal untuk tahap prototyping sebelum rangkaian dipindah ke PCB permanen.',
   '{"Jumlah Titik": "830", "Ukuran": "165 x 55 mm"}'),

  ('Maker Elektronika', 'Kabel Jumper 120pcs (3 Jenis)', 'ACC-JUMPER-01', 'Aksesoris', 15000, 0,
   'https://placehold.co/600x450/475569/ffffff?font=roboto&text=Kabel+Jumper+120pcs', '[]',
   'Set kabel jumper male-male, male-female, female-female',
   'Paket kabel jumper lengkap untuk menghubungkan sensor, modul, dan mikrokontroler di breadboard tanpa perlu solder.',
   '{"Isi": "40 male-male, 40 male-female, 40 female-female", "Panjang": "20 cm"}')

) as v(store_name, name, sku, category, price, stock, image_url, gallery, short_desc, description, specs)
join public.stores s on s.name = v.store_name;

-- ============================================================
-- CARA MENJADIKAN SEORANG USER SEBAGAI ADMIN
-- Daftar dulu lewat halaman signup.html, lalu jalankan (ganti email-nya):
--
-- update public.profiles set role = 'admin'
-- where id = (select id from auth.users where email = 'admin@contoh.com');
-- ============================================================
