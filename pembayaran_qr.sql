-- ============================================================
-- pembayaran_qr.sql — pembayaran via scan QR (simulasi)
-- Jalankan sekali di Supabase > SQL Editor (setelah update_admin.sql).
-- ============================================================

-- 1) Kolom baru
alter table public.orders add column if not exists payment_method text not null default 'cod';
alter table public.orders add column if not exists pay_token text;
alter table public.orders add column if not exists paid_at timestamptz;

-- 2) Token rahasia otomatis untuk pesanan QR (ikut tertanam di QR, tidak bisa ditebak)
create or replace function public.orders_set_pay_token()
returns trigger language plpgsql as $$
begin
  if new.payment_method = 'qr' and new.pay_token is null then
    new.pay_token := replace(gen_random_uuid()::text, '-', '');
  end if;
  return new;
end;
$$;
drop trigger if exists trg_orders_pay_token on public.orders;
create trigger trg_orders_pay_token before insert on public.orders
  for each row execute function public.orders_set_pay_token();

-- 3) HP yang scan QR (tanpa login) membaca ringkasan pesanan lewat fungsi ini.
--    Pesanan yang menunggu > 30 menit otomatis dibatalkan (stok kembali lewat trigger).
create or replace function public.get_qr_order(p_order uuid, p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders
   where id = p_order and pay_token = p_token and payment_method = 'qr';
  if not found then return null; end if;

  if o.status = 'pending' and o.created_at < now() - interval '30 minutes' then
    update public.orders set status = 'cancelled' where id = o.id;
    o.status := 'cancelled';
  end if;

  return json_build_object(
    'id', o.id, 'total', o.total, 'status', o.status, 'created_at', o.created_at,
    'items', (select coalesce(json_agg(json_build_object('name', p.name, 'qty', i.qty, 'price', i.price)), '[]'::json)
                from public.order_items i left join public.products p on p.id = i.product_id
               where i.order_id = o.id));
end;
$$;

-- 4) Tombol "Bayar" di halaman hasil scan
create or replace function public.pay_qr_order(p_order uuid, p_token text)
returns text language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders
   where id = p_order and pay_token = p_token and payment_method = 'qr';
  if not found then return 'invalid'; end if;
  if o.status <> 'pending' then return o.status; end if;           -- paid / cancelled / dst
  if o.created_at < now() - interval '30 minutes' then
    update public.orders set status = 'cancelled' where id = o.id;
    return 'expired';
  end if;
  update public.orders set status = 'paid', paid_at = now() where id = o.id;
  return 'ok';
end;
$$;

-- 5) Pemilik pesanan boleh membatalkan pesanannya sendiri selama masih menunggu bayar
create or replace function public.cancel_my_order(p_order uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.orders set status = 'cancelled'
   where id = p_order and user_id = auth.uid() and status = 'pending';
  return found;
end;
$$;

grant execute on function public.get_qr_order(uuid, text)  to anon, authenticated;
grant execute on function public.pay_qr_order(uuid, text)  to anon, authenticated;
grant execute on function public.cancel_my_order(uuid)     to authenticated;
