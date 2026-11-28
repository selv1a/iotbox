-- ============================================================
-- UPDATE ADMIN — jalankan SEKALI di Supabase > SQL Editor (aman diulang / idempotent)
-- Isi: kolom pesanan, riwayat status, validasi alur status, stok otomatis,
--      perlindungan harga/jumlah, tabel keluhan + RLS, index analitik.
-- ============================================================

-- 1) Kolom tambahan orders
alter table public.orders add column if not exists tracking_no text;
alter table public.orders add column if not exists note text;
alter table public.orders add column if not exists updated_at timestamptz default now();
alter table public.orders add column if not exists stock_deducted boolean not null default false;

-- 2) Riwayat status pesanan
create table if not exists public.order_status_log (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  old_status text,
  new_status text not null,
  changed_by uuid references public.profiles(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists idx_status_log_order on public.order_status_log (order_id, changed_at);
create index if not exists idx_status_log_time  on public.order_status_log (changed_at desc);
alter table public.order_status_log enable row level security;
drop policy if exists "Lihat riwayat status: admin atau pemilik pesanan" on public.order_status_log;
create policy "Lihat riwayat status: admin atau pemilik pesanan"
  on public.order_status_log for select
  using (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
-- Tidak ada policy insert/update/delete: riwayat hanya ditulis trigger (tidak bisa dipalsukan dari browser).

-- 3) Validasi alur status + updated_at (SQL Editor, auth.uid() kosong, tetap bebas)
create or replace function public.orders_before_update()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status
     and auth.uid() is not null
     and coalesce(current_setting('app.demo_seed', true), '') <> 'on' then
    if not (
         (old.status = 'pending' and new.status in ('paid', 'cancelled'))
      or (old.status = 'paid'    and new.status in ('shipped', 'cancelled'))
      or (old.status = 'shipped' and new.status in ('completed', 'cancelled'))
    ) then
      raise exception 'Transisi status tidak valid: % -> %', old.status, new.status;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists trg_orders_before_update on public.orders;
create trigger trg_orders_before_update before update on public.orders
  for each row execute function public.orders_before_update();

create or replace function public.orders_log_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare actor uuid;
begin
  if coalesce(current_setting('app.demo_seed', true), '') = 'on' then return new; end if;
  actor := case when exists (select 1 from public.profiles where id = auth.uid()) then auth.uid() end;
  if tg_op = 'INSERT' then
    insert into public.order_status_log (order_id, old_status, new_status, changed_by) values (new.id, null, new.status, actor);
  elsif new.status is distinct from old.status then
    insert into public.order_status_log (order_id, old_status, new_status, changed_by) values (new.id, old.status, new.status, actor);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_orders_log_status on public.orders;
create trigger trg_orders_log_status after insert or update on public.orders
  for each row execute function public.orders_log_status();

-- 4) Stok otomatis: berkurang saat item dibuat, kembali saat pesanan dibatalkan
create or replace function public.order_items_stock_decrement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.demo_seed', true), '') = 'on' then return new; end if;
  if new.product_id is not null then
    update public.products set stock = greatest(stock - new.qty, 0) where id = new.product_id;
    update public.orders set stock_deducted = true where id = new.order_id and not stock_deducted;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_order_items_stock on public.order_items;
create trigger trg_order_items_stock after insert on public.order_items
  for each row execute function public.order_items_stock_decrement();

create or replace function public.orders_restore_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.demo_seed', true), '') = 'on' then return new; end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' and old.stock_deducted then
    update public.products p set stock = p.stock + x.total_qty
      from (select product_id, sum(qty) as total_qty from public.order_items
             where order_id = new.id and product_id is not null group by product_id) x
     where p.id = x.product_id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_orders_restore_stock on public.orders;
create trigger trg_orders_restore_stock after update of status on public.orders
  for each row when (old.status is distinct from new.status)
  execute function public.orders_restore_stock();

-- 5) Perlindungan: harga item selalu dari tabel produk; jumlah dibatasi 1..100
create or replace function public.order_items_force_price()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.demo_seed', true), '') = 'on' then return new; end if;
  if new.product_id is not null then
    select price into new.price from public.products where id = new.product_id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_order_items_price on public.order_items;
create trigger trg_order_items_price before insert on public.order_items
  for each row execute function public.order_items_force_price();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'order_items_qty_range') then
    alter table public.order_items add constraint order_items_qty_range check (qty between 1 and 100) not valid;
  end if;
end $$;

-- 6) Keluhan pelanggan
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  category text not null default 'lainnya' check (category in ('produk_rusak', 'pengiriman', 'pembayaran', 'lainnya')),
  subject text not null check (char_length(subject) between 3 and 120),
  message text not null check (char_length(message) between 5 and 2000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  admin_reply text,
  replied_at timestamptz,
  replied_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_complaints_status on public.complaints (status, created_at desc);
create index if not exists idx_complaints_user   on public.complaints (user_id, created_at desc);
alter table public.complaints enable row level security;

drop policy if exists "Lihat keluhan: milik sendiri atau admin" on public.complaints;
create policy "Lihat keluhan: milik sendiri atau admin" on public.complaints for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "Kirim keluhan atas nama sendiri" on public.complaints;
create policy "Kirim keluhan atas nama sendiri" on public.complaints for insert
  with check (
    user_id = auth.uid() and status = 'open' and admin_reply is null
    and (order_id is null or exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()))
  );

drop policy if exists "Admin menangani keluhan" on public.complaints;
create policy "Admin menangani keluhan" on public.complaints for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin menghapus keluhan" on public.complaints;
create policy "Admin menghapus keluhan" on public.complaints for delete using (public.is_admin());

create or replace function public.complaints_before_update()
returns trigger language plpgsql as $$
begin
  if new.admin_reply is distinct from old.admin_reply and new.admin_reply is not null then
    new.replied_at := now();
    new.replied_by := case when exists (select 1 from public.profiles where id = auth.uid()) then auth.uid() end;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_complaints_before_update on public.complaints;
create trigger trg_complaints_before_update before update on public.complaints
  for each row execute function public.complaints_before_update();

-- 7) Index untuk analitik & laporan
create index if not exists idx_orders_created      on public.orders (created_at desc);
create index if not exists idx_orders_status       on public.orders (status);
create index if not exists idx_order_items_order   on public.order_items (order_id);
create index if not exists idx_order_items_product on public.order_items (product_id);
create index if not exists idx_reviews_created     on public.reviews (created_at desc);
