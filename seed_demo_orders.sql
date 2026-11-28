-- ============================================================
-- DATA CONTOH PESANAN (OPSIONAL, hanya untuk demo/presentasi)
-- Mengisi 80 pesanan BUATAN selama 45 hari terakhir agar grafik & insight admin ada isinya.
-- Syarat: update_admin.sql sudah dijalankan dan sudah ada minimal 1 akun terdaftar.
-- Stok tidak berubah dan riwayat status tidak dicatat untuk data contoh.
-- Sekitar 1 dari 4 pesanan berisi paket ESP32 + DHT11 (+ relay) agar "sering dibeli bersamaan" punya pola.
-- HAPUS SEMUA DATA CONTOH kapan saja:  delete from public.orders where note = 'DEMO-SEED';
-- ============================================================
do $$
declare
  users uuid[]; prods uuid[]; bundle uuid[];
  sts text[] := array['completed','completed','completed','completed','shipped','paid','pending','cancelled'];
  k int; i int; n_items int; q int;
  oid uuid; pid uuid; pr numeric; tot numeric; st text; ts timestamptz;
begin
  perform set_config('app.demo_seed', 'on', true);   -- hanya berlaku di transaksi ini
  select array_agg(id) into users from public.profiles;
  if users is null then raise exception 'Belum ada pengguna. Daftar minimal 1 akun lewat signup.html, lalu jalankan ulang.'; end if;
  select array_agg(id order by md5(id::text)) into prods from public.products;
  if prods is null then raise exception 'Belum ada produk. Jalankan schema.sql terlebih dahulu.'; end if;
  select array_agg(id) into bundle from public.products where sku in ('MCU-ESP32-01','SEN-DHT11-01','MOD-RELAY2-01');

  for k in 1..80 loop
    ts := now() - (random() * 45) * interval '1 day' - (random() * 20) * interval '1 hour';
    st := sts[1 + floor(random() * array_length(sts, 1))::int];
    insert into public.orders (user_id, total, status, created_at, note)
    values (users[1 + floor(random() * array_length(users, 1))::int], 0, st, ts, 'DEMO-SEED')
    returning id into oid;
    tot := 0;
    if bundle is not null and array_length(bundle, 1) >= 2 and random() < 0.25 then
      foreach pid in array bundle loop
        if random() < 0.9 then
          select price into pr from public.products where id = pid;
          insert into public.order_items (order_id, product_id, qty, price) values (oid, pid, 1, pr);
          tot := tot + pr;
        end if;
      end loop;
    else
      n_items := 1 + floor(random() * 3)::int;
      for i in 1..n_items loop
        pid := prods[1 + floor(power(random(), 2) * array_length(prods, 1))::int];
        q := 1 + floor(random() * 3)::int;
        select price into pr from public.products where id = pid;
        insert into public.order_items (order_id, product_id, qty, price) values (oid, pid, q, pr);
        tot := tot + pr * q;
      end loop;
    end if;
    update public.orders set total = tot + 10000 where id = oid;   -- + ongkir Rp10.000 seperti checkout.js
  end loop;
  raise notice 'Selesai: 80 pesanan contoh dibuat (note = DEMO-SEED).';
end $$;
