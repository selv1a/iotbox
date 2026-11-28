// Penanganan keluhan pelanggan di dasbor admin: lihat, balas, ubah status
document.addEventListener('DOMContentLoaded', () => {
  const sb = window.supabaseClient, root = document.getElementById('cp-root');
  if (!sb || !root) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CAT = { produk_rusak: 'Produk rusak', pengiriman: 'Pengiriman', pembayaran: 'Pembayaran', lainnya: 'Lainnya' };
  const ST = { open: 'Menunggu', in_progress: 'Diproses', resolved: 'Selesai' };
  const COL = { open: ['#fef3c7', '#92400e'], in_progress: ['#dbeafe', '#1e40af'], resolved: ['#dcfce7', '#166534'] };
  let all = [], filter = 'all';

  async function load() {
    root.innerHTML = '<div class="ap-loading">Memuat keluhan…</div>';
    const { data, error } = await sb.from('complaints')
      .select('id, user_id, order_id, category, subject, message, status, admin_reply, replied_at, created_at, profiles!complaints_user_id_fkey ( full_name )')
      .order('created_at', { ascending: false });
    let rows = data, err = error;
    if (err) {   // nama relasi bisa berbeda; coba tanpa penunjuk eksplisit
      const r2 = await sb.from('complaints').select('id, user_id, order_id, category, subject, message, status, admin_reply, replied_at, created_at, profiles ( full_name )').order('created_at', { ascending: false });
      rows = r2.data; err = r2.error;
    }
    if (err) { root.innerHTML = '<div class="ap-empty">Gagal memuat keluhan: ' + esc(err.message) + '<br>(Pastikan update_admin.sql sudah dijalankan di Supabase.)</div>'; return; }
    all = rows || [];
    render();
  }

  function render() {
    const count = (s) => all.filter((c) => c.status === s).length;
    const chips = [['all', 'Semua (' + all.length + ')'], ['open', 'Menunggu (' + count('open') + ')'], ['in_progress', 'Diproses (' + count('in_progress') + ')'], ['resolved', 'Selesai (' + count('resolved') + ')']]
      .map(([k, l]) => '<button type="button" class="ap-chip' + (k === filter ? ' active' : '') + '" data-f="' + k + '">' + l + '</button>').join('');
    const list = all.filter((c) => filter === 'all' || c.status === filter);
    const cards = list.length ? list.map((c) => {
      const [bg, fg] = COL[c.status] || ['#eee', '#333'];
      const who = (c.profiles && c.profiles.full_name) || 'Pengguna';
      return '<div class="ap-card" style="margin-bottom:14px;" data-id="' + esc(c.id) + '">' +
        '<div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; align-items:flex-start;">' +
          '<div><h3 style="margin:0 0 4px;">' + esc(c.subject) + '</h3>' +
          '<div class="ap-hint">' + esc(CAT[c.category] || c.category) + ' · oleh <b>' + esc(who) + '</b> · ' + esc(new Date(c.created_at).toLocaleString('id-ID')) + (c.order_id ? ' · pesanan #' + esc(String(c.order_id).slice(0, 8).toUpperCase()) : '') + '</div></div>' +
          '<span style="background:' + bg + '; color:' + fg + '; padding:4px 12px; border-radius:99px; font-weight:700; font-size:0.78rem;">' + esc(ST[c.status] || c.status) + '</span></div>' +
        '<p style="margin:12px 0; line-height:1.55;">' + esc(c.message) + '</p>' +
        '<label class="ap-lbl">Balasan untuk pelanggan<textarea class="ap-input cp-reply" rows="3" maxlength="1000" placeholder="Tulis tanggapan untuk pelanggan…" style="width:100%; font:inherit;">' + esc(c.admin_reply || '') + '</textarea></label>' +
        '<div class="ap-actions" style="margin-top:10px; align-items:center;">' +
          '<select class="ap-input cp-status"><option value="open"' + (c.status === 'open' ? ' selected' : '') + '>Menunggu</option><option value="in_progress"' + (c.status === 'in_progress' ? ' selected' : '') + '>Diproses</option><option value="resolved"' + (c.status === 'resolved' ? ' selected' : '') + '>Selesai</option></select>' +
          '<button type="button" class="btn btn-primary btn-sm cp-save">Simpan balasan &amp; status</button>' +
          '<span class="cp-msg ap-hint" style="font-weight:600;"></span></div></div>';
    }).join('') : '<div class="ap-empty">Tidak ada keluhan pada filter ini.</div>';
    root.innerHTML = '<div class="ap-toolbar"><div class="ap-chips">' + chips + '</div></div>' + cards;
  }

  root.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-f]');
    if (chip) { filter = chip.dataset.f; return render(); }
    const btn = e.target.closest('.cp-save'); if (!btn) return;
    const card = btn.closest('[data-id]'), id = card.dataset.id, msg = card.querySelector('.cp-msg');
    const reply = card.querySelector('.cp-reply').value.trim(), status = card.querySelector('.cp-status').value;
    const cur = all.find((c) => c.id === id) || {};
    if (!reply && status !== 'open' && !cur.admin_reply) { msg.style.color = '#dc2626'; msg.textContent = 'Tulis balasan dulu sebelum mengubah status.'; return; }
    btn.disabled = true; btn.textContent = 'Menyimpan…';
    const { data: { session } } = await sb.auth.getSession();
    const payload = { status, admin_reply: reply || null };
    if (reply && reply !== (cur.admin_reply || '')) { payload.replied_at = new Date().toISOString(); payload.replied_by = session ? session.user.id : null; }
    const { error } = await sb.from('complaints').update(payload).eq('id', id);
    btn.disabled = false; btn.innerHTML = 'Simpan balasan &amp; status';
    if (error) { msg.style.color = '#dc2626'; msg.textContent = 'Gagal: ' + error.message; return; }
    Object.assign(cur, payload);
    msg.style.color = '#0f766e'; msg.textContent = 'Tersimpan ✓';
    setTimeout(render, 900);
    if (window.AdminPro && window.AdminPro.refresh) window.AdminPro.refresh();   // perbarui "Perlu Perhatian"
  });

  document.querySelector('.admin-nav button[data-panel="reviews"]')?.addEventListener('click', load);
  load();
});
