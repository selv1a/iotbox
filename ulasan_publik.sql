-- ============================================================
-- ulasan_publik.sql — nama penulis ulasan tampil juga untuk pengunjung yang belum login
-- Jalankan sekali di Supabase > SQL Editor.
-- ============================================================
-- Tanpa ini, tabel profiles (dilindungi RLS) tidak terbaca pengunjung sehingga nama penulis
-- jadi "Pengguna". View ini hanya membuka nama + isi ulasan, bukan data profil lainnya.
create or replace view public.reviews_public as
  select r.id, r.product_id, r.rating, r.comment, r.created_at, p.full_name
    from public.reviews r
    left join public.profiles p on p.id = r.user_id;

grant select on public.reviews_public to anon, authenticated;
