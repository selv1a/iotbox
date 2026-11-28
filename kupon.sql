-- ============================================================
-- kupon.sql — kode promo / voucher (diskon persen, potongan rupiah, gratis ongkir)
-- Jalankan sekali di Supabase > SQL Editor (setelah ongkir.sql dan pembayaran_qr.sql). Aman diulang.
-- ============================================================

-- 1) Tabel kupon (hanya admin yang boleh membaca/mengubah; pelanggan memakai fungsi check_coupon)
create table if not exists public.coupons (
  code          text primary key check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,24}$'),
  description   text not null default '',
  kind          text not null check (kind in ('percent', 'fixed', 'freeship')),
  value         integer not null default 0 check (value >= 0),     -- persen (1-100) atau rupiah; diabaikan untuk freeship
  min_subtotal  integer not null default 0 check (min_subtotal >= 0),
  max_discount  integer check (max_discount is null or max_discount > 0),  -- batas potongan (persen / freeship)
  quota         integer check (quota is null or quota >= 0),       -- null = tanpa batas
  used_count    integer not null default 0,
  one_per_user  boolean not null default true,
  starts_at     timestamptz,
  expires_at    timestamptz,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  constraint coupons_percent_range check (kind <> 'percent' or value between 1 and 100)
);
alter table public.coupons enable row level security;
drop policy if exists "Admin kelola kupon" on public.coupons;
create policy "Admin kelola kupon" on public.coupons for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.coupons to authenticated;

-- 2) Kolom pada pesanan
alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists discount integer not null default 0;

-- 3) Hitung potongan (satu rumus dipakai oleh pengecekan dan oleh pesanan sungguhan)
create or replace function public.coupon_discount(c public.coupons, p_subtotal integer, p_shipping integer)
returns integer language sql immutable as $$
  select greatest(0, case c.kind
    when 'percent'  then least(floor(p_subtotal * c.value / 100.0)::int, coalesce(c.max_discount, 2147483647), p_subtotal)
    when 'fixed'    then least(c.value, p_subtotal)
    when 'freeship' then least(p_shipping, coalesce(c.max_discount, 2147483647))
  end);
$$;

-- 4) Validasi: mengembalikan {ok, message, discount, kind, description}
create or replace function public.coupon_validate(p_code text, p_subtotal integer, p_shipping integer, p_user uuid)
returns json language plpgsql security definer set search_path = public as $$
declare c public.coupons; d integer;
begin
  select * into c from public.coupons where code = upper(trim(p_code));
  if not found or not c.active then return json_build_object('ok', false, 'message', 'Kode promo tidak ditemukan atau sudah tidak aktif.'); end if;
  if c.starts_at is not null and c.starts_at > now() then return json_build_object('ok', false, 'message', 'Kode promo ini belum bisa dipakai.'); end if;
  if c.expires_at is not null and c.expires_at < now() then return json_build_object('ok', false, 'message', 'Kode promo ini sudah kedaluwarsa.'); end if;
  if c.quota is not null and c.used_count >= c.quota then return json_build_object('ok', false, 'message', 'Kuota kode promo ini sudah habis.'); end if;
  if p_subtotal < c.min_subtotal then return json_build_object('ok', false, 'message', 'Minimal belanja Rp' || to_char(c.min_subtotal, 'FM999G999G999') || ' untuk kode ini.'); end if;
  if c.one_per_user and p_user is not null and exists (
       select 1 from public.orders o where o.user_id = p_user and o.coupon_code = c.code and o.status <> 'cancelled') then
    return json_build_object('ok', false, 'message', 'Kode promo ini hanya bisa dipakai sekali per akun.');
  end if;
  d := public.coupon_discount(c, p_subtotal, p_shipping);
  if d <= 0 then return json_build_object('ok', false, 'message', case when c.kind = 'freeship' then 'Ongkirmu sudah gratis, kode ini tidak diperlukan.' else 'Kode promo tidak memberi potongan untuk pesanan ini.' end); end if;
  return json_build_object('ok', true, 'message', 'Kode promo terpasang.', 'discount', d, 'kind', c.kind, 'code', c.code, 'description', c.description);
end;
$$;

-- 5) Dipanggil dari halaman checkout
create or replace function public.check_coupon(p_code text, p_subtotal integer, p_shipping integer)
returns json language sql security definer set search_path = public as $$
  select public.coupon_validate(p_code, p_subtotal, p_shipping, auth.uid());
$$;
grant execute on function public.check_coupon(text, integer, integer) to authenticated;

-- 6) Saat pesanan dibuat: potongan DIHITUNG ULANG di server (angka dari browser tidak dipercaya)
create or replace function public.orders_apply_coupon()
returns trigger language plpgsql security definer set search_path = public as $$
declare r json;
begin
  if new.coupon_code is null or coalesce(current_setting('app.demo_seed', true), '') = 'on' then
    new.discount := 0; return new;
  end if;
  r := public.coupon_validate(new.coupon_code, round(coalesce(new.subtotal, new.total))::int, round(coalesce(new.shipping_fee, 0))::int, new.user_id);
  if not (r->>'ok')::boolean then raise exception 'Kupon ditolak: %', r->>'message'; end if;
  new.coupon_code := upper(trim(new.coupon_code));
  new.discount    := (r->>'discount')::int;
  new.total       := round(coalesce(new.subtotal, new.total)) - new.discount + round(coalesce(new.shipping_fee, 0));
  update public.coupons set used_count = used_count + 1 where code = new.coupon_code;
  return new;
end;
$$;
drop trigger if exists trg_orders_apply_coupon on public.orders;
create trigger trg_orders_apply_coupon before insert on public.orders
  for each row execute function public.orders_apply_coupon();

-- 7) Pesanan dibatalkan -> kuota kupon dikembalikan
create or replace function public.orders_release_coupon()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and new.coupon_code is not null then
    update public.coupons set used_count = greatest(used_count - 1, 0) where code = new.coupon_code;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_orders_release_coupon on public.orders;
create trigger trg_orders_release_coupon after update of status on public.orders
  for each row when (old.status is distinct from new.status)
  execute function public.orders_release_coupon();

-- 8) Contoh kupon
insert into public.coupons (code, description, kind, value, min_subtotal, max_discount, quota) values
  ('HEMAT10',      'Diskon 10% (maks Rp25.000)',            'percent',  10,  50000, 25000, null),
  ('POTONG20K',    'Potongan Rp20.000 untuk belanja 100rb+', 'fixed',    20000, 100000, null,  100),
  ('GRATISONGKIR', 'Gratis ongkir (maks Rp20.000)',          'freeship', 0,   30000, 20000, null)
on conflict (code) do nothing;
