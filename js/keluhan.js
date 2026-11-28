// ============================================
// KELUHAN PELANGGAN — kirim keluhan & lihat balasan admin
// Butuh tabel `complaints` (jalankan update_admin.sql).
// ============================================
(function () {
  'use strict';
  const sb = window.supabaseClient;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (m) => (typeof window.showToast === 'function' ? window.showToast(m) : window.alert(m));
  const CAT = { produk_rusak: 'Produk rusak / tidak sesuai', pengiriman: 'Pengiriman', pembayaran: 'Pembayaran', lainnya: 'Lainnya' };
  const ST = { open: 'Baru', in_progress: 'Diproses', resolved: 'Selesai' };
  const when = (d) => new Date(d).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const NEED_SQL = 'Fitur keluhan belum aktif. Minta admin menjalankan update_admin.sql di Supabase.';
  const friendly = (e) => (e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''))) ? NEED_SQL : ((e && e.message) || 'Terjadi kesalahan.');

  let uid = null;

  async function loadOrders() {
    const { data } = await sb.from('orders').select('id,total,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(50);
    $('kl-order').innerHTML = '<option value="">Tidak terkait pesanan tertentu</option>' + (data || []).map((o) =>
      '<option value="' + esc(o.id) + '">#' + esc(String(o.id).slice(0, 8).toUpperCase()) + ' · ' + esc(new Date(o.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })) + ' · ' + rp(o.total) + '</option>').join('');
    const pre = new URLSearchParams(location.search).get('order');
    if (pre) $('kl-order').value = pre;
  }

  async function loadList() {
    const box = $('kl-list');
    const { data, error } = await sb.from('complaints').select('id,category,subject,message,status,admin_reply,replied_at,created_at')
      .eq('user_id', uid).order('created_at', { ascending: false });
    if (error) { box.innerHTML = '<div class="kl-empty">' + esc(friendly(error)) + '</div>'; return; }
    box.innerHTML = !data.length ? '<div class="kl-empty">Kamu belum pernah mengirim keluhan.</div>' : data.map((c) =>
      '<article class="kl-item"><div class="kl-head"><strong>' + esc(c.subject) + '</strong><span class="kl-st kl-st-' + esc(c.status) + '">' + esc(ST[c.status] || c.status) + '</span></div>' +
      '<div class="kl-meta">' + esc(when(c.created_at)) + ' · ' + esc(CAT[c.category] || c.category) + '</div>' +
      '<div class="kl-msg">' + esc(c.message) + '</div>' +
      (c.admin_reply ? '<div class="kl-reply"><strong>Balasan admin' + (c.replied_at ? ' · ' + esc(when(c.replied_at)) : '') + '</strong>' + esc(c.admin_reply) + '</div>' : '') + '</article>').join('');
  }

  async function submit(e) {
    e.preventDefault();
    const subject = $('kl-subject').value.trim(), message = $('kl-message').value.trim();
    if (subject.length < 3) { say('Judul minimal 3 karakter.'); return; }
    if (message.length < 5) { say('Ceritakan masalahnya minimal 5 karakter.'); return; }
    const btn = $('kl-send'); btn.disabled = true;
    const { error } = await sb.from('complaints').insert({ user_id: uid, order_id: $('kl-order').value || null, category: $('kl-cat').value, subject, message });
    btn.disabled = false;
    if (error) { say(friendly(error)); return; }
    $('kl-form').reset(); $('kl-n').textContent = '0';
    say('Keluhan terkirim. Admin akan menanggapi.');
    loadList();
  }

  async function init() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { $('kl-guest').hidden = false; return; }
    uid = session.user.id; $('kl-app').hidden = false;
    $('kl-message').addEventListener('input', (e) => { $('kl-n').textContent = e.target.value.length; });
    $('kl-form').addEventListener('submit', submit);
    await Promise.all([loadOrders(), loadList()]);
  }
  window.Keluhan = { initPromise: null };
  document.addEventListener('DOMContentLoaded', () => { window.Keluhan.initPromise = init(); });
})();
