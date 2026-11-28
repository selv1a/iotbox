-- ============================================================
-- akun.sql — profil pengguna (username, no HP, alamat) + pengaman peran
-- Jalankan sekali di Supabase > SQL Editor.
-- ============================================================

alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists phone    text;
alter table public.profiles add column if not exists address  text;

-- Username unik (tidak membedakan huruf besar/kecil), format: 3-20 huruf kecil/angka/titik/garis bawah
create unique index if not exists profiles_username_key on public.profiles (lower(username)) where username is not null;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9_.]{3,20}$');

-- PENGAMAN: policy "ubah profil sendiri" mengizinkan semua kolom, termasuk role.
-- Tanpa trigger ini, pengguna biasa bisa menjadikan dirinya admin lewat API.
create or replace function public.profiles_protect_role()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Peran akun tidak boleh diubah sendiri';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_profiles_protect_role on public.profiles;
create trigger trg_profiles_protect_role before update on public.profiles
  for each row execute function public.profiles_protect_role();
