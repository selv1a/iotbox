-- ============================================================
-- pesanan_pelanggan.sql — pelanggan bisa menandai "Pesanan Diterima"
-- Jalankan sekali di Supabase > SQL Editor (setelah pembayaran_qr.sql).
-- (cancel_my_order untuk pesanan yang belum dibayar sudah dibuat di pembayaran_qr.sql)
-- ============================================================
create or replace function public.confirm_received(p_order uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.orders set status = 'completed'
   where id = p_order and user_id = auth.uid() and status = 'shipped';
  return found;
end;
$$;
grant execute on function public.confirm_received(uuid) to authenticated;
