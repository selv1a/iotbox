// ============================================
// SHIPPING — jarak, ongkir (simulasi), estimasi tiba, pemilih alamat di peta (Leaflet + OpenStreetMap)
// ============================================
(function () {
  const DEFAULTS = { store_name: 'IOTBOX', address: 'Jl. Adhyaksa No. 2, Sungai Miai, Banjarmasin Utara', lat: -3.2983, lng: 114.6064, base_fee: 5000, per_km: 2000, free_threshold: 150000, max_km: 50 };
  const ROAD_FACTOR = 1.3;   // jarak jalan ≈ 1,3 × jarak garis lurus
  let cache = null;

  async function getSettings(force) {
    if (cache && !force) return cache;
    let row = null;
    try { const r = await window.supabaseClient.from('store_settings').select('*').eq('id', 1).single(); row = r.data; } catch (e) { /* pakai bawaan */ }
    cache = { ...DEFAULTS, ...(row || {}) };
    ['lat', 'lng', 'base_fee', 'per_km', 'free_threshold', 'max_km'].forEach((k) => { cache[k] = Number(cache[k]); });
    return cache;
  }

  function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371, rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  // Hitung jarak, ongkir, dan estimasi hari. subtotal dipakai untuk cek gratis ongkir.
  function quote(s, lat, lng, subtotal) {
    const km = Math.max(0.1, Math.round(haversine(s.lat, s.lng, lat, lng) * ROAD_FACTOR * 10) / 10);
    const fullFee = Math.round((s.base_fee + s.per_km * km) / 500) * 500;
    const free = Number(subtotal) >= s.free_threshold;
    const [etaMin, etaMax] = km <= 8 ? [1, 1] : km <= 20 ? [1, 2] : km <= 60 ? [2, 3] : [3, 5];
    return { km, out: km > s.max_km, free, fullFee, fee: free ? 0 : fullFee, etaMin, etaMax };
  }

  function etaText(min, max, from) {
    const d = (n) => { const x = new Date(from || Date.now()); x.setDate(x.getDate() + n); return x.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };
    return min === max ? d(min) : d(min) + ' – ' + d(max);
  }

  async function search(q) {
    const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&accept-language=id&viewbox=114.40,-3.10,114.80,-3.50&q=' + encodeURIComponent(q);
    const r = await fetch(url);
    return (await r.json()).map((x) => ({ name: x.display_name, lat: Number(x.lat), lng: Number(x.lon) }));
  }
  async function reverse(lat, lng) {
    const r = await fetch('https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&accept-language=id&lat=' + lat + '&lon=' + lng);
    const j = await r.json();
    return j.display_name || '';
  }

  // Pemilih lokasi: kolom cari + tombol "lokasi saya" + peta dengan pin yang bisa digeser.
  function mountPicker(el, opts) {
    opts = opts || {};
    el.innerHTML = `
      <div class="sp-search">
        <input type="search" class="sp-q" placeholder="Cari alamat, jalan, atau nama tempat…" aria-label="Cari alamat">
        <button type="button" class="btn btn-primary btn-sm sp-go">Cari</button>
        <button type="button" class="btn btn-outline btn-sm sp-me">📍 Lokasi saya</button>
      </div>
      <div class="sp-results" hidden></div>
      <div class="sp-map"></div>
      <div class="sp-hint">Klik peta atau geser pin untuk menentukan titik yang tepat.</div>`;
    const q = el.querySelector('.sp-q'), res = el.querySelector('.sp-results'), mapEl = el.querySelector('.sp-map');
    let map = null, marker = null, cur = null;

    if (typeof L === 'undefined') { mapEl.innerHTML = '<div class="sp-fail">Peta gagal dimuat. Periksa koneksi internet lalu muat ulang.</div>'; return { get: () => cur, set() {}, refresh() {} }; }

    const start = opts.lat != null ? [opts.lat, opts.lng] : [opts.center ? opts.center.lat : DEFAULTS.lat, opts.center ? opts.center.lng : DEFAULTS.lng];
    map = L.map(mapEl).setView(start, opts.lat != null ? 16 : 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    if (opts.store) L.circleMarker([opts.store.lat, opts.store.lng], { radius: 9, color: '#111', weight: 3, fillColor: '#c8f169', fillOpacity: 1 }).addTo(map).bindTooltip('Toko ' + (opts.store.store_name || ''));

    function place(lat, lng) {
      cur = { lat, lng };
      if (!marker) { marker = L.marker([lat, lng], { draggable: true }).addTo(map); marker.on('dragend', () => { const p = marker.getLatLng(); set(p.lat, p.lng, true); }); }
      else marker.setLatLng([lat, lng]);
    }
    async function set(lat, lng, lookup, name) {
      place(lat, lng);
      map.setView([lat, lng], Math.max(map.getZoom(), 16));
      let addr = name || '';
      if (!addr && lookup) { try { addr = await reverse(lat, lng); } catch (e) { /* abaikan */ } }
      if (opts.onChange) opts.onChange(lat, lng, addr);
    }
    if (opts.lat != null) place(opts.lat, opts.lng);
    map.on('click', (e) => set(e.latlng.lat, e.latlng.lng, true));

    async function doSearch() {
      const text = q.value.trim(); if (!text) return;
      res.hidden = false; res.innerHTML = '<div class="sp-none">Mencari…</div>';
      try {
        const list = await search(text);
        res.innerHTML = list.length ? '' : '<div class="sp-none">Tidak ditemukan. Coba kata kunci lain, atau klik langsung di peta.</div>';
        list.forEach((it) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = it.name; b.addEventListener('click', () => { res.hidden = true; set(it.lat, it.lng, false, it.name); }); res.appendChild(b); });
      } catch (e) { res.innerHTML = '<div class="sp-none">Pencarian gagal. Klik langsung di peta untuk menentukan titik.</div>'; }
    }
    el.querySelector('.sp-go').addEventListener('click', doSearch);
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });
    el.querySelector('.sp-me').addEventListener('click', () => {
      if (!navigator.geolocation) return alert('Perangkat ini tidak mendukung lokasi.');
      navigator.geolocation.getCurrentPosition((p) => set(p.coords.latitude, p.coords.longitude, true), () => alert('Izin lokasi ditolak. Cari alamat atau klik peta.'), { enableHighAccuracy: true, timeout: 10000 });
    });
    return { get: () => cur, set: (lat, lng, name) => set(lat, lng, false, name), refresh: () => setTimeout(() => map.invalidateSize(), 60) };
  }

  window.Shipping = { DEFAULTS, getSettings, haversine, quote, etaText, search, reverse, mountPicker };
})();
