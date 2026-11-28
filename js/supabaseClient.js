// ============================================
// KONFIGURASI SUPABASE
// Ganti dua nilai di bawah dengan milikmu sendiri
// (Project Settings > API di dashboard Supabase).
// ============================================

const SUPABASE_URL = 'https://arrwwismazcibqosklnb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Siio410qiNQzyC1gnyuODw_L6wxtxmP';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// `const` di level atas tidak otomatis menjadi properti window; admin.js membutuhkannya.
window.supabaseClient = supabaseClient;
