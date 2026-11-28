// ============================================
// LANDING IOTBOX — kumpulan komponen berputar mengikuti scroll; klik membuka halaman produk dengan transisi mulus
// (header, menu, kursor, pop-up login ada di js/site.js)
// ============================================
(function () {
  'use strict';
  const sb = window.supabaseClient;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const CUTOUTS = [['esp32', 'images/landing/esp32.webp'], ['pico', 'images/landing/picow.webp'], ['hc-sr04', 'images/landing/hcsr04.webp'], ['dht11', 'images/landing/dht11.webp'], ['nodemcu', 'images/landing/nodemcu.webp']];
  const FALLBACK = [
    { name: 'ESP32 DevKit V1', img: 'images/landing/esp32.webp' }, { name: 'Raspberry Pi Pico W', img: 'images/landing/picow.webp' },
    { name: 'Sensor Ultrasonik HC-SR04', img: 'images/landing/hcsr04.webp' }, { name: 'Sensor DHT11', img: 'images/landing/dht11.webp' },
    { name: 'NodeMCU ESP8266', img: 'images/landing/nodemcu.webp' },
  ];
  const cutoutFor = (name) => { const n = String(name).toLowerCase(); const m = CUTOUTS.find((c) => n.includes(c[0])); return m ? m[1] : null; };
  // foto tanpa latar putih hasil potongan (images/products-cut/KODE.webp); foto berlatar warna dilewati
  const NOCUT = ['PWR-18650-01'];
  const cutPath = (u) => {
    if (!u || u.indexOf('/products/') < 0) return null;
    if (NOCUT.some((c) => u.indexOf(c) >= 0)) return null;
    return u.replace('/products/', '/products-cut/').replace(/\.(jpe?g|png|webp)$/i, '.webp');
  };

  // ---------- jumlah produk per kategori ----------
  (async function counts() {
    if (!sb) return;
    try {
      const { data } = await sb.from('products').select('category');
      if (!data) return;
      const tally = {}; data.forEach((r) => { tally[r.category] = (tally[r.category] || 0) + 1; });
      document.querySelectorAll('.l-cat').forEach((el) => { el.querySelector('[data-count]').textContent = (tally[el.dataset.cat] || 0) + ' PRODUK →'; });
    } catch (e) { /* biarkan */ }
  })();

  // ---------- kumpulan komponen ----------
  const wheel = $('l-wheel'), runway = $('hero'), blobText = $('l-blob-text');
  const N = 12;
  let nodes = [], angles = [], cur = 0, step = 0;

  function layout() {
    const vw = window.innerWidth;
    const R = Math.max(vw < 860 ? 380 : 0.65 * vw, 380);
    const w = clamp(vw * 0.2, vw < 860 ? 130 : 150, 300);
    document.documentElement.style.setProperty('--R', R + 'px');
    document.documentElement.style.setProperty('--w', w + 'px');
  }
  layout(); window.addEventListener('resize', layout);

  async function loadProducts() {
    let list = [];
    if (sb) {
      try {
        const { data } = await sb.from('products').select('id, name, image_url').order('created_at', { ascending: false }).limit(60);
        list = (data || []).map((p) => ({ id: p.id, name: p.name, img: cutoutFor(p.name) || cutPath(p.image_url) })).filter((p) => p.img);
      } catch (e) { /* cadangan */ }
    }
    if (!list.length) list = FALLBACK;
    list.sort((a, b) => (cutoutFor(b.name) ? 1 : 0) - (cutoutFor(a.name) ? 1 : 0));
    const out = []; for (let i = 0; i < N; i++) out.push(list[i % list.length]);
    return out;
  }

  function build(items) {
    wheel.innerHTML = '';
    nodes = items.map((p, i) => {
      const el = document.createElement('a');
      el.className = 'l-item'; el.setAttribute('role', 'listitem'); el.setAttribute('data-cursor', p.name.toUpperCase() + ' · LIHAT DETAIL');
      el.href = p.id ? 'product.html?id=' + encodeURIComponent(p.id) : 'shop.html?q=' + encodeURIComponent(p.name);
      el.style.setProperty('--a', (360 / N) * i);
      el.setAttribute('aria-label', 'Lihat detail ' + p.name);
      el.innerHTML = '<span class="l-card"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '" draggable="false"></span>';
      // tandai gambar yang diklik agar "terbang" menjadi gambar utama di halaman produk (View Transitions)
      el.addEventListener('click', () => { const im = el.querySelector('img'); if (im) im.style.viewTransitionName = 'pimg'; });
      wheel.appendChild(el);
      return el;
    });
    angles = items.map((_, i) => (360 / N) * i);
  }

  const scrollRot = () => {
    const total = Math.max(1, runway.offsetHeight - window.innerHeight);
    return clamp(-runway.getBoundingClientRect().top / total, 0, 1) * 300;
  };

  function frame() {
    cur += (scrollRot() + step - cur) * (reduceMotion ? 1 : 0.09);
    wheel.style.setProperty('--rot', cur.toFixed(2));
    if (blobText) blobText.style.transform = 'translateX(' + (-cur * 0.14).toFixed(2) + 'vw) rotate(-6deg)';
    for (let i = 0; i < nodes.length; i++) {
      const d = ((((angles[i] + cur + 180) % 360) + 360) % 360) - 180;
      nodes[i].style.setProperty('--sc', (0.86 + 0.4 * Math.max(0, 1 - Math.abs(d) / 26)).toFixed(3));
      nodes[i].style.setProperty('--tilt', (d * 0.5).toFixed(2));
    }
    const hint = $('l-hint'); if (hint) hint.style.opacity = window.scrollY > 60 ? 0 : 1;
    requestAnimationFrame(frame);
  }

  $('l-prev').addEventListener('click', () => { step -= 360 / N; });
  $('l-next').addEventListener('click', () => { step += 360 / N; });
  loadProducts().then((items) => { build(items); requestAnimationFrame(frame); });
})();