-- ============================================================
-- satu_toko.sql — ubah IoTBox menjadi toko tunggal
-- Jalankan sekali di Supabase > SQL Editor. Produk TIDAK dihapus.
-- ============================================================
do $$
declare keep_id uuid;
begin
  select id into keep_id from public.stores order by created_at asc limit 1;

  if keep_id is null then
    insert into public.stores (name, rating, description)
    values ('IoTBox Store', 5, 'Toko resmi komponen dan modul IoT.')
    returning id into keep_id;
  else
    update public.stores
       set name = 'IoTBox Store', rating = 5,
           description = 'Toko resmi komponen dan modul IoT.'
     where id = keep_id;
  end if;

  update public.products set store_id = keep_id;          -- semua produk ke IoTBox
  delete from public.stores where id <> keep_id;          -- sisakan satu toko
end $$;

-- Cek hasil: harusnya 1 toko, dan semua produk menunjuk ke toko itu
-- select count(*) from public.stores;
-- select count(*) from public.products where store_id is null;
