// ============================================
// SITE — header, menu, tas, login, pop-up ajakan login, kursor khusus, toast
// Dipakai landing (index.html) dan halaman produk (product.html)
// ============================================
(function () {
  'use strict';
  const sb = window.supabaseClient;
  const $ = (id) => document.getElementById(id);
  const Site = { session: null, admin: false, loaded: false };
  window.Site = Site;

  // ---------- header solid saat scroll ----------
  const top = $('l-top');
  if (top) { const f = () => top.classList.toggle('is-solid', window.scrollY > 40); window.addEventListener('scroll', f, { passive: true }); f(); }

  // ---------- menu layar penuh ----------
  const menu = $('l-menu'), menuBtn = $('l-menu-btn');
  if (menu && menuBtn) {
    const setMenu = (open) => { menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); document.body.style.overflow = open ? 'hidden' : ''; };
    menuBtn.addEventListener('click', () => setMenu(true));
    $('l-menu-close').addEventListener('click', () => setMenu(false));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  }

  // ---------- jumlah tas ----------
  Site.cartCount = () => { try { return JSON.parse(localStorage.getItem('iot_cart') || '[]').reduce((t, i) => t + (Number(i.qty) || 0), 0); } catch (e) { return 0; } };
  Site.refreshBag = () => { const n = $('l-bag-n'); if (n) n.textContent = Site.cartCount(); };
  Site.refreshBag();

  // ---------- toast ----------
  Site.toast = (msg) => {
    let t = document.querySelector('.l-toast');
    if (!t) { t = document.createElement('div'); t.className = 'l-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(Site._tt); Site._tt = setTimeout(() => t.classList.remove('on'), 2400);
  };

  // ---------- pop-up ajakan login ----------
  let gateEl = null;
  Site.gate = (text) => {
    if (!gateEl) {
      gateEl = document.createElement('div');
      gateEl.className = 'gate'; gateEl.hidden = true;
      gateEl.innerHTML = '<div class="gate-box" role="dialog" aria-modal="true" aria-labelledby="gate-title"><button class="gate-x" type="button" aria-label="Tutup">✕</button><div class="gate-badge">IOTBOX</div><h2 id="gate-title">Masuk dulu, yuk</h2><p id="gate-text"></p><a class="gate-btn" href="login.html">Masuk</a><a class="gate-btn gate-line" href="signup.html">Daftar akun baru</a></div>';
      document.body.appendChild(gateEl);
      const close = () => { gateEl.hidden = true; };
      gateEl.addEventListener('click', (e) => { if (e.target === gateEl || e.target.closest('.gate-x')) close(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    }
    gateEl.querySelector('#gate-text').textContent = text || 'Masuk atau daftar agar kamu bisa menyimpan tas belanja dan melanjutkan pemesanan.';
    gateEl.hidden = false;
    try { sessionStorage.setItem('iot_gate_seen', '1'); } catch (e) { /* abaikan */ }
  };

  // ---------- sesi + menu sesuai status login ----------
  (async function auth() {
    try {
      if (sb) {
        const { data: { session } } = await sb.auth.getSession();
        Site.session = session;
        if (session) { const { data: p } = await sb.from('profiles').select('role').eq('id', session.user.id).single(); Site.admin = !!(p && p.role === 'admin'); }
      }
    } catch (e) { console.warn(e); }
    Site.loaded = true;
    const box = $('l-menu-auth');
    if (box && Site.session) {
      box.innerHTML = (Site.admin ? '<a href="admin/dashboard.html">Dasbor Admin</a>' : '<a href="orders.html">Pesanan Saya</a><a href="akun.html">Akun</a>') + '<a href="#" class="l-solid" id="l-logout">Keluar</a>';
      $('l-logout').addEventListener('click', async (e) => { e.preventDefault(); await sb.auth.signOut(); location.reload(); });
    }
    // pengunjung yang lama di halaman dan belum login diingatkan sekali per sesi
    let seen = false; try { seen = sessionStorage.getItem('iot_gate_seen') === '1'; } catch (e) { /* abaikan */ }
    if (!Site.session && !seen && document.body.classList.contains('l-page')) setTimeout(() => { if (!Site.session && !(menu && !menu.hidden)) Site.gate('Suka dengan komponennya? Masuk atau daftar dulu agar bisa menyimpan tas belanja dan memesan.'); }, 35000);
  })();

  // klik Tas saat belum login -> pop-up
  const bag = document.querySelector('.l-bag');
  if (bag) bag.addEventListener('click', (e) => { if (Site.loaded && !Site.session) { e.preventDefault(); Site.gate('Masuk dulu untuk membuka tas belanjamu.'); } });

  // ---------- kursor khusus: elemen dengan data-cursor="LABEL" ----------
  if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const cursor = document.createElement('div');
    cursor.className = 'l-cursor'; cursor.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cursor);
    let x = -200, y = -200, cx = x, cy = y;
    window.addEventListener('mousemove', (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
    document.addEventListener('mouseover', (e) => { const t = e.target.closest && e.target.closest('[data-cursor]'); if (t) { cursor.textContent = ''; const dia = document.createElement('span'); dia.textContent = '◆'; cursor.append(dia, ' ' + t.getAttribute('data-cursor')); cursor.classList.add('on'); } });
    document.addEventListener('mouseout', (e) => { const t = e.target.closest && e.target.closest('[data-cursor]'); const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('[data-cursor]') : null; if (t && !to) cursor.classList.remove('on'); });
    (function move() { cx += (x - cx) * 0.2; cy += (y - cy) * 0.2; cursor.style.transform = 'translate3d(' + (cx + 20) + 'px,' + (cy + 14) + 'px,0)'; requestAnimationFrame(move); })();
  }
})();
