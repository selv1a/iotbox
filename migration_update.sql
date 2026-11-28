-- ============================================================
-- MIGRASI — jalankan ini kalau kamu SUDAH PERNAH menjalankan
-- schema.sql versi lama di project Supabase-mu.
-- Jangan jalankan schema.sql dari awal lagi (akan error karena
-- tabel sudah ada) — cukup jalankan file ini saja di SQL Editor.
--
-- File ini AMAN dijalankan berkali-kali (idempotent): kalau
-- sebagian sudah pernah dijalankan, bagian itu otomatis dilewati.
-- ============================================================

-- 1) Tambah kolom gallery ke tabel products (kalau belum ada)
alter table public.products add column if not exists gallery jsonb;

-- 2) Perbarui foto 10 produk lama: dari picsum.photos (foto acak,
--    kadang pemandangan/orang) ke placehold.co (kotak berlabel nama
--    produk — bukan foto asli siapa pun, aman dari isu hak cipta).
update public.products set
  image_url = 'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=ESP32+DevKit+V1',
  gallery = '["https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=ESP32+DevKit+V1", "https://placehold.co/600x450/1d4ed8/ffffff?font=roboto&text=ESP32+-+Tampak+Pin"]'::jsonb
where sku = 'MCU-ESP32-01';

update public.products set
  image_url = 'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=Arduino+Uno+R3',
  gallery = '["https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=Arduino+Uno+R3", "https://placehold.co/600x450/1d4ed8/ffffff?font=roboto&text=Arduino+Uno+-+Kemasan"]'::jsonb
where sku = 'MCU-UNO-01';

update public.products set image_url = 'https://placehold.co/600x450/2563eb/ffffff?font=roboto&text=NodeMCU+ESP8266' where sku = 'MCU-ESP8266-01';
update public.products set image_url = 'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+DHT11' where sku = 'SEN-DHT11-01';
update public.products set image_url = 'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+HC-SR04' where sku = 'SEN-HCSR04-01';
update public.products set image_url = 'https://placehold.co/600x450/ca8a04/ffffff?font=roboto&text=Modul+RFID+RC522' where sku = 'MOD-RFID-01';
update public.products set image_url = 'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+MQ-135' where sku = 'SEN-MQ135-01';
update public.products set image_url = 'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+PZEM-004T' where sku = 'SEN-PZEM004T-01';
update public.products set image_url = 'https://placehold.co/600x450/ca8a04/ffffff?font=roboto&text=Modul+Relay+2+Channel' where sku = 'MOD-RELAY2-01';
update public.products set image_url = 'https://placehold.co/600x450/16a34a/ffffff?font=roboto&text=Sensor+PIR' where sku = 'SEN-PIR-01';

-- 3) Tambah toko baru (kalau belum ada)
insert into public.stores (name, rating, description)
select 'Gudang Sensor ID', 4.6, 'Fokus menjual sensor dan modul komunikasi untuk kebutuhan riset & industri.'
where not exists (select 1 from public.stores where name = 'Gudang Sensor ID');

-- 4) Tambah 21 produk baru — otomatis dilewati kalau SKU-nya
--    sudah pernah ada (jadi aman dijalankan berkali-kali).
insert into public.products (store_id, name, sku, category, price, stock, image_url, gallery, short_desc, description, specs)
select s.id, v.name, v.sku, v.category, v.price, v.stock, v.image_url, v.gallery::jsonb, v.short_desc, v.description, v.specs::jsonb
from (values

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
join public.stores s on s.name = v.store_name
where not exists (select 1 from public.products p where p.sku = v.sku);

-- Selesai. Cek hasilnya dengan:
-- select count(*) from public.products;   -- harusnya 31
-- select count(*) from public.stores;     -- harusnya 3
