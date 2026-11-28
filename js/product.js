// ============================================
// HALAMAN PRODUK (scroll-telling): hero, deskripsi, spesifikasi, galeri drag, beli, produk lain, ulasan
// Butuh: supabaseClient.js, site.js
// ============================================
(function () {
  'use strict';
  const sb = window.supabaseClient;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const stars = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
  const id = new URLSearchParams(location.search).get('id');
  const root = document.documentElement;
  let P = null, qty = 1;

  // Tips umum per kategori (bersifat panduan, bukan data pabrikan)
  const TIPS = {
    'Mikrokontroler': 'Gunakan kabel USB yang mendukung data, bukan hanya pengisian daya. Jangan beri tegangan lebih dari 3,3 V pada pin GPIO kecuali datasheet menyebut toleran 5 V. Simpan di kotak antistatik.',
    'Sensor': 'Periksa tegangan kerja sebelum menyambung ke mikrokontroler. Beri jeda pembacaan agar data stabil, dan lakukan kalibrasi sederhana sebelum dipakai di proyek sungguhan.',
    'Aktuator & Modul': 'Perhatikan kebutuhan arus beban. Pisahkan catu daya motor atau relay dari catu mikrokontroler, dan hubungkan GND bersama agar sinyal kontrol terbaca benar.',
    'Komunikasi': 'Pasang antena sebelum modul dinyalakan. Cek level tegangan sinyal (3,3 V atau 5 V) dan gunakan pembagi tegangan bila perlu. Uji di tempat terbuka lebih dulu.',
    'Display': 'Cek alamat I2C dengan I2C scanner sebelum menulis kode. Atur kontras atau kecerahan secukupnya agar layar awet dan hemat daya.',
    'Catu Daya': 'Periksa polaritas sebelum menyambung dan jangan melebihi arus maksimum modul. Gunakan pengukur tegangan untuk memastikan keluaran sesuai kebutuhan.',
    'Aksesoris': 'Rapikan kabel agar tidak mudah lepas saat pengujian. Gunakan warna kabel yang konsisten (merah untuk VCC, hitam untuk GND).',
  };

  function cutPath(u) {
    if (!u || u.indexOf('/products/') < 0) return null;
    return u.replace('/products/', '/products-cut/').replace(/\.(jpe?g|png|webp)$/i, '.webp');
  }

  function notFound() { $('pd-root').innerHTML = '<div class="pd-missing">Produk tidak ditemukan.<br><a href="shop.html">Kembali ke katalog</a></div>'; }

  async function ensureSession() {
    if (window.Site && Site.loaded) return Site.session;
    const { data: { session } } = await sb.auth.getSession();
    return session;
  }

  async function load() {
    if (!id || !sb) return notFound();
    const { data, error } = await sb.from('products').select('*').eq('id', id).single();
    if (error || !data) return notFound();
    P = data;
    render();
    loadOthers();
    loadReviews();
  }

  // ---------- render ----------
  function splitTitle(name) {
    const w = String(name).toUpperCase().split(/\s+/);
    if (w.length === 1) return [w[0], ''];
    let best = 1, diff = Infinity;
    for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < diff) { diff = d; best = i; } }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  }
  function fitTitle() {
    if (!P) return;
    const [a, b] = splitTitle(P.name);
    const longest = Math.max(a.length, b.length, 4);
    const vw = window.innerWidth;
    const fs = Math.min(vw * 0.125, (vw * 0.9) / (longest * 0.66));
    root.style.setProperty('--fs', fs.toFixed(1) + 'px');
  }

  function render() {
    document.title = P.name + ' — IOTBOX';
    const [a, b] = splitTitle(P.name);
    $('pd-title').innerHTML = '<span class="pd-t1">' + esc(a) + '</span><span class="pd-t2">' + esc(b) + '</span>';
    fitTitle();
    // Foto tanpa latar putih (images/products-cut/*.webp); bila belum ada, pakai foto asli dengan blend
    const img = $('pd-img'); img.alt = P.name;
    const cut = cutPath(P.image_url);
    img.classList.remove('raw');
    img.onerror = () => { img.onerror = null; img.classList.add('raw'); img.src = P.image_url || ''; };
    img.src = cut || P.image_url || '';
    if (!cut) img.classList.add('raw');
    $('pd-left').textContent = P.category || 'Komponen IoT';
    $('pd-right').textContent = P.sku ? 'Kode ' + P.sku : 'Original';

    const short = P.short_desc && P.short_desc.trim();
    $('pd-lead').textContent = short || (P.description || '').split('. ')[0] + '.';
    $('pd-desc').textContent = P.description || 'Belum ada deskripsi untuk produk ini.';

    $('pd-tips').textContent = TIPS[P.category] || 'Baca datasheet produk sebelum merangkai, dan uji pada breadboard lebih dulu sebelum disolder permanen.';
    const specs = P.specs && typeof P.specs === 'object' ? P.specs : {};
    const keys = Object.keys(specs);
    $('pd-specs').innerHTML = keys.length ? keys.map((k) => '<li><b>' + esc(k) + '</b><span>' + esc(specs[k]) + '</span></li>').join('') : '<li><span>Spesifikasi belum tersedia.</span></li>';
    const out = P.stock <= 0, low = P.stock > 0 && P.stock <= 5;
    $('pd-chips').innerHTML = '<span>' + (out ? 'Stok habis' : low ? 'Sisa ' + P.stock : 'Stok ada') + '</span><span>Garansi 14 hari</span><span>100% original</span>';

    $('pd-price').textContent = rp(P.price);
    $('pd-stock').textContent = out ? 'Stok habis' : low ? 'Sisa ' + P.stock + ' unit' : 'Stok tersedia';
    ['pd-add', 'pd-now', 'pd-bar-add'].forEach((i) => { $(i).disabled = out; });
    const wb = $('pd-wish');
    const paintWish = () => { const on = window.Wishlist && Wishlist.has(P.id); wb.classList.toggle('on', !!on); wb.setAttribute('aria-pressed', String(!!on)); wb.textContent = on ? '♥' : '♡'; };
    wb.onclick = () => { const added = Wishlist.toggle(P.id); paintWish(); Site.toast(added ? 'Ditambahkan ke favorit ♥' : 'Dihapus dari favorit'); };
    paintWish();
    $('pd-bar-name').textContent = P.name; $('pd-bar-price').textContent = rp(P.price);
    onScroll();
  }

  // ---------- animasi scroll: produk miring -> tegak, judul bergeser, bar beli muncul ----------
  const runway = $('pd-runway'), bar = $('pd-bar'), buy = $('pd-buy');
  function onScroll() {
    const total = Math.max(1, runway.offsetHeight - window.innerHeight);
    root.style.setProperty('--p', clamp(-runway.getBoundingClientRect().top / total, 0, 1).toFixed(4));
    const past = runway.getBoundingClientRect().bottom < window.innerHeight * 0.4;
    const br = buy.getBoundingClientRect();
    const buyVisible = br.top < window.innerHeight * 0.85 && br.bottom > 0;
    const on = past && !buyVisible && !!P && P.stock > 0;
    bar.classList.toggle('on', on);
    bar.setAttribute('aria-hidden', String(!on));
    $('pd-bar-add').tabIndex = on ? 0 : -1;
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { fitTitle(); onScroll(); });

  // ---------- beli ----------
  const setQty = (n) => { qty = clamp(n, 1, Math.max(1, P ? P.stock : 1)); $('pd-qty').textContent = qty; };
  $('pd-minus').addEventListener('click', () => setQty(qty - 1));
  $('pd-plus').addEventListener('click', () => setQty(qty + 1));

  async function addToCart(goCart, amount) {
    if (!P || P.stock <= 0) return Site.toast('Maaf, stok produk ini sedang habis.');
    const session = await ensureSession();
    if (!session) return Site.gate('Masuk atau daftar dulu agar produk ini bisa masuk ke tas belanjamu.');
    const cart = JSON.parse(localStorage.getItem('iot_cart') || '[]');
    const ex = cart.find((i) => i.id === P.id);
    if (ex) ex.qty = Math.min(ex.qty + amount, P.stock);
    else cart.push({ id: P.id, name: P.name, price: P.price, image_url: P.image_url, store: 'IOTBOX', qty: amount });
    localStorage.setItem('iot_cart', JSON.stringify(cart));
    Site.refreshBag();
    if (goCart) window.location.href = 'cart.html';
    else Site.toast('Ditambahkan ke tas ✓');
  }
  $('pd-add').addEventListener('click', () => addToCart(false, qty));
  $('pd-now').addEventListener('click', () => addToCart(true, qty));
  $('pd-bar-add').addEventListener('click', () => addToCart(false, 1));

  // ---------- komponen lainnya ----------
  async function loadOthers() {
    const grid = $('pd-grid');
    try {
      const sel = 'id, name, price, image_url, category';
      let { data } = await sb.from('products').select(sel).eq('category', P.category).neq('id', P.id).limit(12);
      data = (data || []).filter((p) => p.image_url);
      if (data.length < 4) {
        const more = await sb.from('products').select(sel).neq('id', P.id).limit(24);
        const have = new Set(data.map((p) => p.id));
        data = data.concat((more.data || []).filter((p) => p.image_url && !have.has(p.id)));
      }
      data.sort(() => Math.random() - 0.5);
      grid.innerHTML = data.slice(0, 4).map((p) => '<a class="pd-card" href="product.html?id=' + encodeURIComponent(p.id) + '" data-cursor="LIHAT DETAIL KOMPONEN"><img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy"><b>' + esc(p.name) + '</b><span>' + rp(p.price) + '</span></a>').join('');
      grid.querySelectorAll('.pd-card').forEach((c) => c.addEventListener('click', () => { const im = c.querySelector('img'); if (im) im.style.viewTransitionName = 'pimg'; }));
    } catch (e) { console.warn(e); }
  }

  // ---------- ulasan ----------
  async function loadReviews() {
    try {
      // view reviews_public (ulasan_publik.sql) menampilkan nama penulis untuk semua pengunjung; cadangan: query lama
      let res = await sb.from('reviews_public').select('rating, comment, created_at, full_name').eq('product_id', id).order('created_at', { ascending: false });
      let list;
      if (!res.error) list = (res.data || []).map((r) => ({ ...r, profiles: { full_name: r.full_name } }));
      else { const old = await sb.from('reviews').select('rating, comment, created_at, profiles ( full_name )').eq('product_id', id).order('created_at', { ascending: false }); list = old.data || []; }
      const n = list.length, avg = n ? list.reduce((t, r) => t + r.rating, 0) / n : 0;
      $('pd-avg').textContent = avg.toFixed(1);
      $('pd-stars').textContent = stars(avg);
      $('pd-rcount').textContent = n ? 'Berdasarkan ' + n + ' ulasan' : 'Belum ada ulasan';
      $('pd-bars').innerHTML = [5, 4, 3, 2, 1].map((s) => { const c = list.filter((r) => r.rating === s).length; return '<div class="pd-bar-row"><span>' + s + ' ★</span><i><u style="width:' + (n ? (c / n) * 100 : 0) + '%"></u></i><span>' + c + '</span></div>'; }).join('');
      $('pd-rlist').innerHTML = n ? list.map((r) => '<div class="pd-rev"><b>' + esc((r.profiles && r.profiles.full_name) || 'Pengguna') + '</b><em>' + stars(r.rating) + '</em><p>' + esc(r.comment) + '</p></div>').join('') : '<div class="pd-empty">Jadilah yang pertama memberi ulasan untuk komponen ini.</div>';
    } catch (e) { console.warn(e); }
  }
  $('pd-rform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const session = await ensureSession();
    if (!session) return Site.gate('Masuk dulu agar kamu bisa menulis ulasan.');
    const comment = $('pd-comment').value.trim();
    if (!comment) return Site.toast('Tulis ulasanmu dulu ya.');
    const { error } = await sb.from('reviews').insert({ product_id: id, user_id: session.user.id, rating: Number($('pd-rate').value), comment });
    if (error) { console.error(error); return Site.toast('Gagal mengirim ulasan.'); }
    $('pd-comment').value = '';
    Site.toast('Ulasan terkirim. Terima kasih!');
    loadReviews();
  });

  load();
})();
