-- ============================================================
-- kupon_fix.sql — perbaikan error: function public.coupon_validate(text, numeric, integer, uuid) does not exist
-- Jalankan sekali di Supabase > SQL Editor (kalau kupon.sql sudah pernah dijalankan). Aman diulang.
-- ============================================================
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
