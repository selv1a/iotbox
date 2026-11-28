-- ============================================================
-- ongkir.sql — alamat pengiriman, ongkir berdasarkan jarak, estimasi tiba
-- Jalankan sekali di Supabase > SQL Editor (setelah akun.sql).
-- ============================================================

-- 1) Pengaturan toko (satu baris): titik toko + tarif ongkir. Bisa diubah admin dari dasbor.
create table if not exists public.store_settings (
  id             int primary key default 1 check (id = 1),
  store_name     text not null default 'IOTBOX',
  address        text not null default 'Jl. Adhyaksa No. 2, Sungai Miai, Banjarmasin Utara, Kota Banjarmasin',
  lat            double precision not null default -3.2983,   -- perkiraan; geser pin di Dasbor Admin > Pengaturan
  lng            double precision not null default 114.6064,
  base_fee       integer not null default 5000   check (base_fee >= 0),
  per_km         integer not null default 2000   check (per_km >= 0),
  free_threshold integer not null default 150000 check (free_threshold >= 0),
  max_km         integer not null default 50     check (max_km > 0),
  updated_at     timestamptz not null default now()
);
insert into public.store_settings (id) values (1) on conflict (id) do nothing;

alter table public.store_settings enable row level security;
drop policy if exists "Semua orang boleh lihat pengaturan toko" on public.store_settings;
drop policy if exists "Admin boleh ubah pengaturan toko"        on public.store_settings;
drop policy if exists "Admin boleh tambah pengaturan toko"      on public.store_settings;
create policy "Semua orang boleh lihat pengaturan toko" on public.store_settings for select using (true);
create policy "Admin boleh ubah pengaturan toko"        on public.store_settings for update using (public.is_admin()) with check (public.is_admin());
create policy "Admin boleh tambah pengaturan toko"      on public.store_settings for insert with check (public.is_admin());
grant select on public.store_settings to anon, authenticated;

-- 2) Lokasi tersimpan di profil pengguna
alter table public.profiles add column if not exists address_lat double precision;
alter table public.profiles add column if not exists address_lng double precision;

-- 3) Data pengiriman pada pesanan
alter table public.orders add column if not exists shipping_address text;
alter table public.orders add column if not exists ship_lat         double precision;
alter table public.orders add column if not exists ship_lng         double precision;
alter table public.orders add column if not exists distance_km      numeric(7,1);
alter table public.orders add column if not exists shipping_fee     integer not null default 0;
alter table public.orders add column if not exists subtotal         integer;
alter table public.orders add column if not exists eta_min          integer;
alter table public.orders add column if not exists eta_max          integer;
