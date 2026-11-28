# IoTBox — Marketplace Komponen IoT

Aplikasi web e-commerce multiuser (pengguna & admin) untuk jual-beli komponen IoT.
Dibangun dengan HTML + CSS + JavaScript murni (tanpa framework/build tool), supaya
mudah dijalankan langsung dari VS Code, dan Supabase sebagai backend (database +
autentikasi).

> **Versi ini** memakai tema terang minimalis, 30 produk contoh (sebagian stok habis
> untuk uji tampilan), galeri gambar di halaman detail, rekomendasi produk saat
> scroll, dan alur checkout → riwayat pesanan yang sudah diperbaiki agar benar-benar
> tersambung satu sama lain.

## Struktur folder

```
iot-store/
├── index.html              # Halaman katalog produk (beranda)
├── product.html             # Halaman detail 1 produk (galeri, tab, rekomendasi)
├── login.html                 # Form masuk
├── signup.html                 # Form daftar (role otomatis = user)
├── cart.html                    # Keranjang belanja
├── checkout.html                  # Ringkasan pesanan + simulasi pembayaran
├── orders.html                      # Riwayat pesanan (dari localStorage)
├── admin/
│   └── dashboard.html                 # Dasbor admin (CRUD produk, toko, user, pesanan)
├── css/
│   └── style.css                        # Semua styling & design system
├── js/
│   ├── supabaseClient.js                  # Konfigurasi koneksi Supabase (ISI DULU)
│   ├── common.js                            # Util bersama: toast, navbar auth, transisi halaman
│   ├── auth.js                                # Logika login & signup
│   ├── catalog.js                               # Logika render, filter katalog & kartu produk
│   ├── product.js                                 # Logika detail produk, galeri, ulasan, rekomendasi
│   ├── cart.js                                      # Logika keranjang (navigasi ke checkout.html)
│   ├── checkout.js                                    # Logika checkout & simpan riwayat pesanan
│   └── admin.js                                         # Logika dasbor admin
├── schema.sql                # Skema database siap pakai (jalankan di Supabase)
└── README.md
```

## Catatan tentang foto produk

Semua gambar produk di `schema.sql` memakai **placehold.co** — kotak polos berlabel
nama produk, bukan foto acak dari internet (sebelumnya pakai picsum.photos yang
kadang menampilkan foto pemandangan/orang, tidak relevan dengan produknya). Memakai
foto asli dari toko/vendor lain tanpa izin juga berisiko melanggar hak cipta kalau
dipajang di web jualanmu sendiri. Kalau nanti kamu sudah punya foto produk asli,
tinggal ganti **URL Gambar** (dan opsional **URL galeri**) lewat panel admin — tidak
perlu ubah kode sama sekali.

## Alur checkout (yang sudah diperbaiki)

Sebelumnya tombol checkout di `cart.html` langsung memproses pembayaran sendiri secara
terpisah, sehingga `checkout.html` tidak pernah benar-benar terpakai, dan penyimpanan
ke Supabase gagal diam-diam karena nama kolom (`total_price`) dan nilai status
(`'PAID'`) tidak cocok dengan skema (`total`, `'paid'`). Sekarang alurnya satu jalur
yang konsisten:

1. `cart.html` → tombol **"Lanjut ke Checkout"** hanya memindahkan ke `checkout.html`,
   tidak lagi memproses apa pun sendiri.
2. `checkout.html` + `checkout.js` → menampilkan ringkasan produk & rincian biaya.
   Saat **"Konfirmasi & Bayar Sekarang"** ditekan:
   - Riwayat selalu disimpan ke `localStorage` (`iot_orders`) — jalan untuk tamu
     maupun yang sudah login, jadi checkout tidak pernah macet.
   - Kalau sedang login, juga **mencoba** menyimpan ke tabel `orders` + `order_items`
     di Supabase dengan nama kolom & nilai status yang sudah disesuaikan skema. Kalau
     gagal pun, checkout tetap lanjut (error hanya dicatat di console, lihat devtools).
3. Redirect ke `orders.html`, yang membaca riwayat dari `localStorage` tadi.

**Catatan penting**: karena `orders.html` membaca dari `localStorage`, riwayat itu
khusus untuk browser/perangkat itu saja — belum sinkron lintas perangkat. Pesanan
yang berhasil disinkronkan ke Supabase (saat checkout sambil login) tetap bisa
dilihat admin di tab **Pesanan** pada dasbor admin. Untuk versi yang benar-benar
multi-perangkat, langkah lanjutannya adalah mengubah `orders.html` agar membaca
riwayat dari tabel `orders`/`order_items` di Supabase, bukan dari `localStorage`.

## Produk & kategori contoh

`schema.sql` sudah berisi 3 toko dan 30 produk di 7 kategori (Mikrokontroler, Sensor,
Aktuator & Modul, Komunikasi, Display, Catu Daya, Aksesoris). Beberapa produk sengaja
diberi `stock = 0` supaya kamu bisa lihat bagaimana tampilan "Stok Habis" bekerja,
baik di kartu katalog maupun di halaman detail (tombol beli otomatis nonaktif).

---

## 1. Setup Supabase (database & autentikasi)

### Langkah 1 — Buat project
1. Buka **https://supabase.com** → **Start your project** → login/daftar.
2. Klik **New Project**, isi nama, password database (simpan baik-baik), pilih region
   terdekat, lalu **Create new project**. Tunggu 1-2 menit.

### Langkah 2 — Jalankan skema database
1. Di sidebar, klik **SQL Editor** → **New query**.
2. Copy seluruh isi `schema.sql`, paste, klik **Run**.
3. Kalau sukses, otomatis terbuat semua tabel + 3 toko + 30 produk contoh.

### Langkah 3 — Ambil URL & API Key
1. **Project Settings** → **API**.
2. Salin **Project URL** dan **anon public** key.
3. Buka `js/supabaseClient.js`, ganti `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dengan
   nilai itu.

### Langkah 4 — Email Auth
1. **Authentication** → **Providers** → pastikan **Email** aktif.
2. (Opsional, biar cepat testing) **Authentication** → **Settings** → matikan
   **Confirm email**.

### Langkah 5 — Buat admin pertama
1. Daftar dulu lewat `signup.html` memakai email yang ingin dijadikan admin.
2. Di **SQL Editor**, jalankan (ganti email-nya):
   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'admin@contoh.com');
   ```
3. Logout, login lagi — menu "Dasbor Admin" akan muncul di navbar.

Setelah itu, naik/turunkan role user lain langsung dari tab **Pengguna** di dasbor
admin.

---

## 2. Menjalankan di VS Code

1. Install extension **Live Server** (by Ritwick Dey).
2. Buka folder `iot-store/` di VS Code.
3. Klik kanan `index.html` → **Open with Live Server**.

---

## 3. Fitur yang sudah ada

- **Katalog produk**: pencarian, filter kategori, sorting harga/rating, badge
  "Stok Habis", animasi reveal saat scroll.
- **Detail produk**: galeri gambar dengan thumbnail, deskripsi, tabel spesifikasi,
  rating & nama toko, kotak kepercayaan (trust box), ulasan pengguna, kontrol
  kuantitas, dan **rekomendasi produk lain** di bagian bawah halaman.
- **Keranjang → Checkout → Riwayat pesanan**: alur 3 halaman yang saling
  tersambung (lihat penjelasan di atas).
- **Autentikasi**: signup/login via Supabase Auth, redirect sesuai role.
- **Multiuser**:
  - **User**: belanja, memberi ulasan, checkout, lihat riwayat pesanan sendiri.
  - **Admin**: dasbor terpisah untuk CRUD produk & toko (termasuk galeri gambar),
    ubah role pengguna, melihat pesanan yang tersinkron — dilindungi RLS di level
    database, bukan cuma disembunyikan di tampilan.
- **Desain**: tema terang minimalis, aksen oranye, transisi halaman halus, toast
  notifikasi, skeleton loading, responsif ke mobile.

### Ide pengembangan lanjutan
- Upload gambar produk asli lewat **Supabase Storage** (sekarang masih URL manual).
- `orders.html` membaca dari Supabase, bukan `localStorage`, supaya lintas perangkat.
- Wishlist produk per user.
- Notifikasi realtime ke admin saat ada pesanan baru (Supabase Realtime).

---

## 4. Troubleshooting umum

| Masalah | Kemungkinan penyebab |
|---|---|
| Produk tidak muncul sama sekali | `SUPABASE_URL`/`SUPABASE_ANON_KEY` belum diganti di `js/supabaseClient.js` |
| Error "row level security" | Lupa menjalankan `schema.sql`, jalankan ulang |
| Setelah signup tidak bisa login | "Confirm email" masih aktif — cek inbox atau matikan di Auth Settings |
| Login berhasil tapi tidak bisa akses dasbor admin | Role masih `'user'` — jalankan query update role di Langkah 5 |
| Checkout berhasil tapi dasbor admin tidak menampilkan pesanan itu | Kamu checkout sambil belum login — riwayat hanya tersimpan lokal, tidak tersinkron ke Supabase |

## Kupon / kode promo

Jalankan `kupon.sql` sekali di Supabase (setelah `ongkir.sql` dan `pembayaran_qr.sql`).
Pelanggan memasukkan kode di checkout (kolom *Kode Promo*); admin mengelola kode di
Dasbor Admin > **Kupon**. Jenis: diskon persen, potongan rupiah, gratis ongkir. Ada minimal
belanja, batas potongan, kuota, tanggal kedaluwarsa, dan opsi sekali per akun. Potongan
dihitung ulang oleh trigger database saat pesanan dibuat (angka dari browser tidak dipercaya),
dan kuota dikembalikan kalau pesanan dibatalkan. Kode contoh: `HEMAT10`, `POTONG20K`, `GRATISONGKIR`.
