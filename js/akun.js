// Halaman Akun Saya: profil, keamanan (ganti password), keluhan
(async function () {
  const sb = window.supabaseClient;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (id, text, ok) => { const el = $(id); el.textContent = text; el.className = 'ak-msg ' + (ok ? 'ok' : 'err'); };

  const { data: { session } } = await sb.auth.getSession();
  if (!session) { window.location.href = 'login.html'; return; }
  const user = session.user;
  $('ak-main').hidden = false;

  // ---------- profil ----------
  let { data: p, error } = await sb.from('profiles').select('full_name, username, phone, address, address_lat, address_lng, role, created_at').eq('id', user.id).single();
  if (error) {   // kolom baru belum ada -> akun.sql belum dijalankan
    const r = await sb.from('profiles').select('full_name, role, created_at').eq('id', user.id).single();
    p = r.data || {};
    say('msg-profile', 'Jalankan akun.sql di Supabase agar username, no. HP, dan alamat bisa disimpan.', false);
  }
  const display = p.full_name || user.email.split('@')[0];
  const fill = () => {
    $('ak-avatar').textContent = display.trim().charAt(0).toUpperCase();
    $('ak-name').textContent = display;
    $('ak-sub').textContent = (p.username ? '@' + p.username + ' · ' : '') + user.email + (p.created_at ? ' · bergabung ' + new Date(p.created_at).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : '');
    $('f-name').value = p.full_name || '';
    $('f-username').value = p.username || '';
    $('f-email').value = user.email;
    $('f-phone').value = p.phone || '';
    $('f-address').value = p.address || '';
  };
  fill();

  // ---------- lokasi pengantaran ----------
  const S = await Shipping.getSettings();
  const rp = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
  let loc = p.address_lat != null ? { lat: Number(p.address_lat), lng: Number(p.address_lng) } : null;
  let lastAuto = '';
  function shipInfo() {
    const box = $('ak-ship-info');
    if (!loc) { box.textContent = 'Tentukan titik di peta agar ongkir dan estimasi tiba bisa dihitung.'; return; }
    const q = Shipping.quote(S, loc.lat, loc.lng, 0);
    box.innerHTML = q.out
      ? '<span class="bad">Di luar jangkauan pengiriman (maks ' + S.max_km + ' km dari toko).</span>'
      : 'Jarak ke toko ±<b>' + q.km + ' km</b> · estimasi tiba <b>' + Shipping.etaText(q.etaMin, q.etaMax) + '</b><br>Ongkir ±<b>' + rp(q.fullFee) + '</b> · gratis ongkir untuk belanja ≥ ' + rp(S.free_threshold);
  }
  const picker = Shipping.mountPicker($('ak-picker'), {
    lat: loc ? loc.lat : undefined, lng: loc ? loc.lng : undefined, store: S,
    onChange: (lat, lng, name) => {
      loc = { lat, lng };
      const t = $('f-address');
      if (name && (!t.value.trim() || t.value === lastAuto)) { t.value = name.slice(0, 300); lastAuto = t.value; }
      shipInfo();
    },
  });
  shipInfo();

  $('btn-save-profile').addEventListener('click', async () => {
    const full_name = $('f-name').value.trim();
    const username = $('f-username').value.trim().toLowerCase();
    const phone = $('f-phone').value.trim();
    const address = $('f-address').value.trim();
    if (full_name.length < 2) return say('msg-profile', 'Nama lengkap minimal 2 karakter.', false);
    if (username && !/^[a-z0-9_.]{3,20}$/.test(username)) return say('msg-profile', 'Username 3–20 karakter: huruf kecil, angka, titik, garis bawah.', false);
    if (phone && !/^[0-9+\-\s]{8,20}$/.test(phone)) return say('msg-profile', 'No. HP tidak valid.', false);

    const btn = $('btn-save-profile'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    const { error: e } = await sb.from('profiles').update({ full_name, username: username || null, phone: phone || null, address: address || null, address_lat: loc ? loc.lat : null, address_lng: loc ? loc.lng : null }).eq('id', user.id);
    btn.disabled = false; btn.textContent = 'Simpan Profil';
    if (e) return say('msg-profile', e.code === '23505' ? 'Username sudah dipakai orang lain.' : 'Gagal menyimpan: ' + e.message, false);
    await sb.auth.updateUser({ data: { full_name } });
    p = { ...p, full_name, username, phone, address, address_lat: loc ? loc.lat : null, address_lng: loc ? loc.lng : null };
    fill();
    say('msg-profile', 'Profil berhasil disimpan.', true);
  });

  // ---------- keamanan ----------
  $('btn-save-pass').addEventListener('click', async () => {
    const oldP = $('p-old').value, n1 = $('p-new').value, n2 = $('p-new2').value;
    if (!oldP || !n1) return say('msg-pass', 'Isi password saat ini dan password baru.', false);
    if (n1.length < 6) return say('msg-pass', 'Password baru minimal 6 karakter.', false);
    if (n1 !== n2) return say('msg-pass', 'Konfirmasi password baru tidak sama.', false);
    if (n1 === oldP) return say('msg-pass', 'Password baru harus berbeda dari yang lama.', false);

    const btn = $('btn-save-pass'); btn.disabled = true; btn.textContent = 'Memproses…';
    const check = await sb.auth.signInWithPassword({ email: user.email, password: oldP });
    if (check.error) { btn.disabled = false; btn.textContent = 'Ganti Password'; return say('msg-pass', 'Password saat ini salah.', false); }
    const { error: e } = await sb.auth.updateUser({ password: n1 });
    btn.disabled = false; btn.textContent = 'Ganti Password';
    if (e) return say('msg-pass', 'Gagal mengganti password: ' + e.message, false);
    ['p-old', 'p-new', 'p-new2'].forEach((id) => { $(id).value = ''; });
    say('msg-pass', 'Password berhasil diganti.', true);
  });
  $('btn-logout').addEventListener('click', async () => { await sb.auth.signOut(); window.location.href = 'index.html'; });

  // ---------- keluhan + ringkasan ----------
  const CAT = { produk_rusak: 'Produk rusak', pengiriman: 'Pengiriman', pembayaran: 'Pembayaran', lainnya: 'Lainnya' };
  const ST = { open: 'Menunggu', in_progress: 'Diproses', resolved: 'Selesai' };
  async function loadComplaints() {
    const { data, error: e } = await sb.from('complaints').select('id, category, subject, message, status, admin_reply, created_at').eq('user_id', user.id).order('created_at', { ascending: false });
    const list = $('ak-complaints');
    if (e) { list.innerHTML = '<div class="ak-empty">Fitur keluhan belum aktif (jalankan update_admin.sql di Supabase).</div>'; return; }
    $('st-open').textContent = (data || []).filter((c) => c.status !== 'resolved').length;
    list.innerHTML = (data || []).length ? data.map((c) => `
      <div class="ak-item">
        <div class="ak-item-top"><div><b>${esc(c.subject)}</b><br><small>${esc(CAT[c.category] || c.category)} · ${new Date(c.created_at).toLocaleDateString('id-ID')}</small></div>
          <span class="ak-badge ${esc(c.status)}">${esc(ST[c.status] || c.status)}</span></div>
        <p style="margin:8px 0 0; font-size:0.9rem;">${esc(c.message)}</p>
        ${c.admin_reply ? `<div class="ak-reply"><b>Balasan admin:</b> ${esc(c.admin_reply)}</div>` : ''}
      </div>`).join('') : '<div class="ak-empty">Belum ada keluhan.</div>';
  }
  async function loadStats() {
    const { data } = await sb.from('orders').select('status').eq('user_id', user.id);
    $('st-orders').textContent = (data || []).length;
    $('st-pending').textContent = (data || []).filter((o) => o.status === 'pending').length;
  }
  loadComplaints(); loadStats();

  // ---------- tab ----------
  function openTab(name) {
    document.querySelectorAll('.ak-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    ['profil', 'keamanan', 'keluhan'].forEach((t) => { $('tab-' + t).hidden = t !== name; });
    if (name === 'profil') picker.refresh();
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  }
  document.querySelectorAll('.ak-tab').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
  document.querySelector('[data-goto]').addEventListener('click', (e) => { e.preventDefault(); openTab('keluhan'); });
  const h = location.hash.slice(1);
  if (['profil', 'keamanan', 'keluhan'].includes(h)) openTab(h);
})();
