/* ============================================
   admin-lib.js — logika MURNI untuk fitur admin
   (tanpa DOM & tanpa Supabase, jadi mudah diuji)
   Dipakai oleh admin-pro.js
   ============================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AdminLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- konstanta ----------
  const REVENUE_STATUSES = ['paid', 'shipped', 'completed'];     // status yang dihitung sebagai pendapatan
  const STATUS_LABEL = { pending: 'Menunggu Pembayaran', paid: 'Dibayar', shipped: 'Dikirim', completed: 'Selesai', cancelled: 'Dibatalkan' };
  const NEXT_STATUS = { pending: ['paid', 'cancelled'], paid: ['shipped', 'cancelled'], shipped: ['completed', 'cancelled'], completed: [], cancelled: [] };
  const COMPLAINT_LABEL = { open: 'Baru', in_progress: 'Diproses', resolved: 'Selesai' };
  const COMPLAINT_CATEGORY = { produk_rusak: 'Produk rusak / tidak sesuai', pengiriman: 'Pengiriman', pembayaran: 'Pembayaran', lainnya: 'Lainnya' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const PALETTE = ['#e8501c', '#06b6d4', '#f59e0b', '#ec4899', '#10b981', '#6366f1', '#f97316', '#64748b'];
  const STOCK_LABEL = { out: 'Habis', low: 'Menipis', ok: 'Aman' };

  // ---------- util umum ----------
  const pad2 = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rupiah = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const shortId = (id) => String(id || '').slice(0, 8).toUpperCase();

  function fmtShort(n) {                                   // 1250000 -> "1,3 jt", 45000 -> "45 rb"
    const v = Number(n) || 0, a = Math.abs(v);
    const f = (x, u) => (Math.round(x * 10) / 10).toString().replace('.', ',') + ' ' + u;
    if (a >= 1e9) return f(v / 1e9, 'M');
    if (a >= 1e6) return f(v / 1e6, 'jt');
    if (a >= 1e3) return f(v / 1e3, 'rb');
    return String(Math.round(v));
  }
  function dayKey(d) { d = new Date(d); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dateTime(d) { d = new Date(d); return dayKey(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function dateTimeId(d) { d = new Date(d); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function dateIndo(d) { d = new Date(d); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  const startOfDay = (d) => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };
  const endOfDay = (d) => { d = new Date(d); d.setHours(23, 59, 59, 999); return d; };
  const addDays = (d, n) => { d = new Date(d); d.setDate(d.getDate() + n); return d; };

  // ---------- helper pesanan ----------
  const isRevenue = (o) => REVENUE_STATUSES.indexOf(o.status) !== -1;
  const items = (o) => (Array.isArray(o.order_items) ? o.order_items : []);
  const orderSubtotal = (o) => items(o).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  const orderDiscount = (o) => Math.max(0, Number(o.discount) || 0);
  // ongkir: pakai kolom shipping_fee bila ada; pesanan lama (tanpa kolom itu) dihitung dari selisih total
  const orderShipping = (o) => (o.shipping_fee != null ? Math.max(0, Number(o.shipping_fee) || 0)
    : Math.max(0, (Number(o.total) || 0) - orderSubtotal(o) + orderDiscount(o)));
  const PAY_LABEL = { qr: 'Scan QR (QRIS)', cod: 'Bayar di tempat (COD)' };
  const orderItemCount = (o) => items(o).reduce((s, it) => s + (Number(it.qty) || 0), 0);
  const customerName = (o) => (o.profiles && o.profiles.full_name) || 'Pelanggan';
  const productName = (it) => (it.products && it.products.name) || 'Produk dihapus';

  // ---------- CSV ----------
  // Sel teks berawalan = + - @ diberi tanda ' agar tidak dieksekusi sebagai rumus oleh Excel
  // (nama/pesan pelanggan adalah teks bebas dari luar). Angka asli tidak diubah.
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCSV(rows, columns) {
    const head = columns.map((c) => csvCell(c.label)).join(',');
    const body = rows.map((r) => columns.map((c) => csvCell(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','));
    return [head].concat(body).join('\r\n');
  }

  // ---------- statistik ----------
  function periodWindow(days, now) {
    now = now ? new Date(now) : new Date();
    const end = endOfDay(now), start = startOfDay(addDays(now, -(days - 1)));
    const prevEnd = new Date(start.getTime() - 1), prevStart = startOfDay(addDays(start, -days));
    return { start, end, prevStart, prevEnd };
  }
  const inRange = (o, a, b) => { const t = new Date(o.created_at).getTime(); return t >= a.getTime() && t <= b.getTime(); };
  const pctDelta = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

  function summarize(orders, opts) {
    opts = opts || {};
    const days = opts.days || 30;
    const w = periodWindow(days, opts.now);
    const cur = orders.filter((o) => inRange(o, w.start, w.end));
    const prev = orders.filter((o) => inRange(o, w.prevStart, w.prevEnd));
    const curRev = cur.filter(isRevenue), prevRev = prev.filter(isRevenue);
    const sum = (arr) => arr.reduce((s, o) => s + (Number(o.total) || 0), 0);

    const revenue = sum(curRev), prevRevenue = sum(prevRev);
    const count = curRev.length, prevCount = prevRev.length;
    const aov = count ? revenue / count : 0, prevAov = prevCount ? prevRevenue / prevCount : 0;

    const map = {};                                         // seri harian (semua hari terisi, walau 0)
    for (let i = 0; i < days; i++) { const k = dayKey(addDays(w.start, i)); map[k] = { date: k, revenue: 0, orders: 0 }; }
    curRev.forEach((o) => { const k = dayKey(o.created_at); if (map[k]) { map[k].revenue += Number(o.total) || 0; map[k].orders += 1; } });
    const daily = Object.keys(map).sort().map((k) => map[k]);

    const byStatus = { pending: 0, paid: 0, shipped: 0, completed: 0, cancelled: 0 };
    cur.forEach((o) => { if (byStatus[o.status] !== undefined) byStatus[o.status] += 1; });

    const cat = {}, prod = {};
    curRev.forEach((o) => items(o).forEach((it) => {
      const amount = (Number(it.qty) || 0) * (Number(it.price) || 0);
      const c = (it.products && it.products.category) || 'Lainnya';
      cat[c] = (cat[c] || 0) + amount;
      const key = it.product_id || productName(it);
      if (!prod[key]) prod[key] = { id: it.product_id, name: productName(it), sku: it.products && it.products.sku, qty: 0, revenue: 0 };
      prod[key].qty += Number(it.qty) || 0; prod[key].revenue += amount;
    }));
    const byCategory = Object.keys(cat).map((k) => ({ name: k, revenue: cat[k] })).sort((a, b) => b.revenue - a.revenue);
    const topProducts = Object.keys(prod).map((k) => prod[k]).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);

    return {
      days, window: w,
      kpi: {
        revenue, orders: count, aov, allOrders: cur.length,
        revenueDelta: pctDelta(revenue, prevRevenue), ordersDelta: pctDelta(count, prevCount), aovDelta: pctDelta(aov, prevAov),
      },
      daily, byStatus, byCategory, topProducts,
    };
  }

  // ---------- pola pembelian bersamaan (market-basket sederhana) ----------
  // support = porsi pesanan yang memuat pasangan; confidence = peluang B dibeli jika A dibeli;
  // lift > 1 = pasangan lebih sering muncul bersama dibanding kebetulan.
  // Ini KORELASI dari data pesanan, bukan sebab-akibat, dan baru berarti bila datanya cukup.
  function coPurchase(orders, opts) {
    opts = opts || {};
    const minCount = opts.minCount || 3, minOrders = opts.minOrders || 10, top = opts.top || 5;
    const baskets = [];
    orders.filter(isRevenue).forEach((o) => {
      const m = {};
      items(o).forEach((it) => { if (it.product_id) m[it.product_id] = productName(it); });
      if (Object.keys(m).length) baskets.push(m);
    });
    const total = baskets.length;
    if (total < minOrders) return { enough: false, total, minOrders, pairs: [] };

    const single = {}, pair = {}, names = {};
    baskets.forEach((m) => {
      const ids = Object.keys(m).sort();
      ids.forEach((id) => { single[id] = (single[id] || 0) + 1; names[id] = m[id]; });
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const k = ids[i] + '|' + ids[j]; pair[k] = (pair[k] || 0) + 1;
      }
    });
    const pairs = Object.keys(pair).filter((k) => pair[k] >= minCount).map((k) => {
      const [a, b] = k.split('|'), c = pair[k];
      return {
        a: { id: a, name: names[a] }, b: { id: b, name: names[b] }, count: c,
        support: c / total, confAB: c / single[a], confBA: c / single[b],
        lift: (c / total) / ((single[a] / total) * (single[b] / total)),
      };
    }).sort((x, y) => y.count - x.count || y.lift - x.lift).slice(0, top);
    return { enough: true, total, minOrders, pairs };
  }

  // ---------- prakiraan stok ----------
  const stockStatus = (stock) => (stock <= 0 ? 'out' : stock <= 5 ? 'low' : 'ok');

  function stockForecast(products, orders, opts) {
    opts = opts || {};
    const days = opts.days || 30;
    const w = periodWindow(days, opts.now);
    const sold = {};
    orders.filter((o) => isRevenue(o) && inRange(o, w.start, w.end)).forEach((o) =>
      items(o).forEach((it) => { if (it.product_id) sold[it.product_id] = (sold[it.product_id] || 0) + (Number(it.qty) || 0); }));
    return products.map((p) => {
      const qty = sold[p.id] || 0, perDay = qty / days, stock = Number(p.stock) || 0;
      return {
        id: p.id, name: p.name, sku: p.sku, category: p.category, price: p.price, stock,
        status: stockStatus(stock), soldQty: qty, perDay,
        daysLeft: stock > 0 && perDay > 0 ? stock / perDay : null,
      };
    });
  }

  // ---------- grafik (warna cadangan langsung di SVG; kelas CSS di admin-pro.css bisa menimpanya) ----------
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  }

  function barChartSVG(daily, o) {
    o = o || {};
    const W = o.width || 640, H = o.height || 230, L = 46, R = 8, T = 12, B = 28;
    const pw = W - L - R, ph = H - T - B, n = daily.length || 1;
    const max = niceMax(Math.max.apply(null, daily.map((d) => d.revenue).concat([0])));
    const gap = n > 45 ? 1 : 2;
    const bw = Math.max(1.5, (pw - gap * (n - 1)) / n);
    const y = (v) => T + ph - (v / max) * ph;

    let g = '';
    [0, 0.5, 1].forEach((f) => {
      const v = max * f, yy = y(v);
      g += '<line class="ap-grid" stroke="#d9d4f2" stroke-width="1" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/>' +
           '<text class="ap-axis" fill="#6b3a42" font-size="10" font-family="sans-serif" x="' + (L - 6) + '" y="' + (yy + 3.5) + '" text-anchor="end">' + fmtShort(v) + '</text>';
    });
    const step = Math.max(1, Math.ceil(n / 8));
    let bars = '', labels = '';
    daily.forEach((d, i) => {
      const x = L + i * (bw + gap), h = Math.max(d.revenue > 0 ? 1.5 : 0, (d.revenue / max) * ph);
      bars += '<rect class="ap-bar" fill="#e8501c" x="' + x.toFixed(2) + '" y="' + (T + ph - h).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + h.toFixed(2) + '" rx="2">' +
              '<title>' + esc(dateIndo(d.date) + ': ' + rupiah(d.revenue) + ' (' + d.orders + ' pesanan)') + '</title></rect>';
      if (i % step === 0) {
        const dt = new Date(d.date + 'T00:00:00');
        labels += '<text class="ap-axis" fill="#6b3a42" font-size="10" font-family="sans-serif" x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + dt.getDate() + ' ' + MONTHS[dt.getMonth()] + '</text>';
      }
    });
    const label = o.label || 'Grafik pendapatan harian';
    return '<svg class="ap-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '" preserveAspectRatio="xMidYMid meet">' + g + bars + labels + '</svg>';
  }

  function donutSVG(parts, o) {
    o = o || {};
    const S = o.size || 170, th = o.thickness || 26, r = (S - th) / 2, cx = S / 2;
    const total = parts.reduce((s, p) => s + p.value, 0);
    let ring = '<circle class="ap-donut-track" stroke="#e9e4fb" cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke-width="' + th + '"/>';
    if (total > 0) {
      // Busur lingkaran (path + A), bukan stroke-dasharray, supaya tampil sama di semua penampil.
      const pt = (ang) => (cx + r * Math.sin(ang)).toFixed(2) + ' ' + (cx - r * Math.cos(ang)).toFixed(2);
      let acc = 0;
      parts.forEach((p) => {
        if (p.value <= 0) return;
        const frac = p.value / total, a0 = acc * 2 * Math.PI, a1 = (acc + frac) * 2 * Math.PI;
        acc += frac;
        const tip = '<title>' + esc(p.label + ': ' + (o.fmt ? o.fmt(p.value) : p.value)) + '</title>';
        if (frac >= 0.9999) {
          ring += '<circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke="' + p.color + '" stroke-width="' + th + '">' + tip + '</circle>';
        } else {
          ring += '<path d="M' + pt(a0) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + pt(a1) + '" fill="none" stroke="' + p.color + '" stroke-width="' + th + '">' + tip + '</path>';
        }
      });
    }
    const center = '<text class="ap-donut-num" fill="#4a1620" font-size="22" font-weight="700" font-family="sans-serif" x="' + cx + '" y="' + (cx + 2) + '" text-anchor="middle">' + esc(o.centerValue != null ? o.centerValue : total) + '</text>' +
                   '<text class="ap-donut-cap" fill="#6b3a42" font-size="11" font-family="sans-serif" x="' + cx + '" y="' + (cx + 18) + '" text-anchor="middle">' + esc(o.centerLabel || '') + '</text>';
    return '<svg class="ap-donut" viewBox="0 0 ' + S + ' ' + S + '" role="img" aria-label="' + esc(o.label || 'Diagram lingkaran') + '">' + ring + center + '</svg>';
  }

  function donutHTML(parts, o) {
    o = o || {};
    const total = parts.reduce((s, p) => s + p.value, 0);
    const legend = parts.map((p) =>
      '<li><span class="ap-dot" style="background:' + p.color + '"></span><span class="ap-leg-name">' + esc(p.label) + '</span>' +
      '<span class="ap-leg-val">' + esc(o.fmt ? o.fmt(p.value) : p.value) + (total > 0 ? ' <small>' + Math.round((p.value / total) * 100) + '%</small>' : '') + '</span></li>').join('');
    return '<div class="ap-donut-wrap">' + donutSVG(parts, o) + '<ul class="ap-legend">' + legend + '</ul></div>';
  }

  function hbarHTML(rows, o) {
    o = o || {};
    const max = Math.max.apply(null, rows.map((r) => r.value).concat([0])) || 1;
    return '<ul class="ap-hbar">' + rows.map((r) =>
      '<li><div class="ap-hbar-top"><span class="ap-hbar-label">' + esc(r.label) + '</span><span class="ap-hbar-val">' + esc(o.fmt ? o.fmt(r.value) : r.value) + '</span></div>' +
      '<div class="ap-hbar-track"><div class="ap-hbar-fill" style="width:' + Math.max(2, (r.value / max) * 100).toFixed(1) + '%"></div></div>' +
      (r.sub ? '<div class="ap-hbar-sub">' + esc(r.sub) + '</div>' : '') + '</li>').join('') + '</ul>';
  }

  // ---------- struk PDF (80 mm, ala struk kasir) ----------
  // Font bawaan PDF hanya mengenal Latin-1: emoji dibuang, tanda baca khas diganti padanannya, huruf beraksen
  // diubah ke huruf dasar; huruf non-Latin (mis. kanji/Arab) yang tak bisa dicetak menjadi "?".
  const PDF_MAP = { '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2026': '...', '\u2022': '*', '\u00D7': 'x', '\u2192': '->', '\u20AC': 'EUR', '\u00A0': ' ', '\u200B': '' };
  function pdfSafe(s) {
    return String(s == null ? '' : s)
      .replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D\u20E3]/gu, '')
      .replace(/[\u2018\u2019\u201C\u201D\u2013\u2014\u2212\u2026\u2022\u00D7\u2192\u20AC\u00A0\u200B]/g, (c) => PDF_MAP[c])
      .replace(/[^\x20-\x7E\u00A1-\u00FF]/gu, (c) => {
        const b = c.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
        return /^[\x20-\x7E]+$/.test(b) ? b : (/[\s\p{C}]/u.test(c) ? ' ' : '?');
      })
      .replace(/ {2,}/g, ' ').trim();
  }

  function buildReceipt(jsPDF, order, shop) {
    shop = Object.assign({ name: 'IoTBox', tagline: 'Toko Komponen IoT' }, shop || {});
    const W = 80, M = 5, IW = W - 2 * M, RIGHT = W - M;

    function draw(doc) {
      let y = 9;
      const put = (t, x, yy, opt) => doc.text(pdfSafe(t), x, yy, opt);
      const dash = () => { doc.setLineDashPattern([0.8, 0.8], 0); doc.setLineWidth(0.2); doc.line(M, y, RIGHT, y); doc.setLineDashPattern([], 0); y += 4; };
      const row = (label, value, bold) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        const vl = doc.splitTextToSize(pdfSafe(value), IW - 24);
        put(label, M, y);
        vl.forEach((ln, i) => { put(ln, RIGHT, y, { align: 'right' }); if (i < vl.length - 1) y += 3.6; });
        y += 4.2;
      };

      doc.setFont('helvetica', 'bold'); doc.setFontSize(14); put(shop.name, W / 2, y, { align: 'center' }); y += 5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); put(shop.tagline, W / 2, y, { align: 'center' }); y += 4;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); put('STRUK PEMBELIAN', W / 2, y, { align: 'center' }); y += 5;
      dash();

      doc.setFontSize(8);
      row('No. Pesanan', '#' + shortId(order.id));
      row('Tanggal', dateTimeId(order.created_at));
      row('Pelanggan', customerName(order));
      row('Status', STATUS_LABEL[order.status] || order.status);
      if (order.payment_method) row('Pembayaran', PAY_LABEL[order.payment_method] || order.payment_method);
      if (order.tracking_no) row('No. Resi', order.tracking_no);
      if (order.shipping_address) {
        doc.setFont('helvetica', 'bold'); put('Dikirim ke', M, y); y += 3.8;
        doc.setFont('helvetica', 'normal');
        doc.splitTextToSize(pdfSafe(order.shipping_address), IW).forEach((ln) => { put(ln, M, y); y += 3.6; });
        y += 1;
      }
      dash();

      doc.setFontSize(8.5);
      items(order).forEach((it) => {
        doc.setFont('helvetica', 'bold');
        doc.splitTextToSize(pdfSafe(productName(it)), IW).forEach((ln) => { put(ln, M, y); y += 3.8; });
        doc.setFont('helvetica', 'normal');
        put(it.qty + ' x ' + rupiah(it.price), M + 2, y);
        put(rupiah((Number(it.qty) || 0) * (Number(it.price) || 0)), RIGHT, y, { align: 'right' });
        y += 5;
      });
      dash();

      doc.setFontSize(8.5);
      row('Subtotal', rupiah(orderSubtotal(order)));
      row('Ongkos kirim', orderShipping(order) ? rupiah(orderShipping(order)) : 'GRATIS');
      if (orderDiscount(order) > 0) row('Diskon' + (order.coupon_code ? ' (' + order.coupon_code + ')' : ''), '-' + rupiah(orderDiscount(order)));
      y += 1.5;
      doc.setFontSize(10.5);
      row('TOTAL', rupiah(order.total), true);
      dash();

      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
      put('Terima kasih telah berbelanja!', W / 2, y, { align: 'center' }); y += 3.6;
      put('Simpan struk ini sebagai bukti pembelian.', W / 2, y, { align: 'center' }); y += 3.6;
      put('Dicetak: ' + dateTimeId(new Date()), W / 2, y, { align: 'center' }); y += 6;
      return y;
    }

    const probe = new jsPDF({ unit: 'mm', format: [W, 600] });     // lembar ukur: hitung tinggi isi dulu
    const height = Math.max(90, Math.ceil(draw(probe)));
    const doc = new jsPDF({ unit: 'mm', format: [W, height] });
    draw(doc);
    return doc;
  }

  // ---------- surat jalan / label pengiriman (A6, siap tempel di paket) ----------
  function buildShippingLabel(jsPDF, order, shop) {
    shop = Object.assign({ name: 'IoTBox', address: 'Jl. Adhyaksa No. 2, Sungai Miai, Banjarmasin Utara, Kota Banjarmasin' }, shop || {});
    const W = 105, H = 148, M = 6, IW = W - 2 * M;
    const doc = new jsPDF({ unit: 'mm', format: [W, H] });
    const put = (t, x, yy, o) => doc.text(pdfSafe(t), x, yy, o);
    const lines = (t, w) => doc.splitTextToSize(pdfSafe(t), w);
    let y = M + 3;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); put('SURAT JALAN / LABEL PENGIRIMAN', M, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); put(shop.name, W - M, y, { align: 'right' });
    y += 2.5; doc.setLineWidth(0.5); doc.line(M, y, W - M, y); y += 6;

    // resi
    doc.setLineWidth(0.4); doc.rect(M, y, IW, 17);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); put('NOMOR RESI', M + 2.5, y + 4.5);
    doc.setFont('courier', 'bold'); doc.setFontSize(order.tracking_no ? 17 : 11);
    put(order.tracking_no || '(resi belum diisi)', M + 2.5, y + 12.5);
    y += 17 + 4;

    // COD: kurir wajib menagih
    if (order.payment_method === 'cod') {
      doc.setFillColor(0, 0, 0); doc.rect(M, y, IW, 10, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
      put('COD - TAGIH ' + rupiah(order.total), W / 2, y + 6.8, { align: 'center' });
      doc.setTextColor(0, 0, 0); y += 10 + 4;
    }

    // penerima
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); put('KEPADA', M, y); y += 4.5;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); lines(customerName(order), IW).slice(0, 2).forEach((ln) => { put(ln, M, y); y += 5.4; });
    const phone = order.profiles && order.profiles.phone;
    if (phone) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10); put('Telp: ' + phone, M, y); y += 5; }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    lines(order.shipping_address || '(alamat tidak tersimpan)', IW).slice(0, 6).forEach((ln) => { put(ln, M, y); y += 4.6; });
    y += 2;

    // pengirim
    doc.setLineDashPattern([0.8, 0.8], 0); doc.setLineWidth(0.2); doc.line(M, y, W - M, y); doc.setLineDashPattern([], 0); y += 4.5;
    doc.setFontSize(7); put('DARI', M, y); y += 4;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); put(shop.name, M, y); y += 4;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    lines(shop.address, IW).slice(0, 3).forEach((ln) => { put(ln, M, y); y += 3.6; });
    y += 2;
    doc.setLineDashPattern([0.8, 0.8], 0); doc.line(M, y, W - M, y); doc.setLineDashPattern([], 0); y += 4.5;

    // isi paket
    const its = items(order), total = orderItemCount(order), footerY = H - M - 9;
    doc.setFontSize(7); put('ISI PAKET (' + total + ' pcs)', M, y); y += 4;
    doc.setFontSize(8.5);
    const room = Math.max(1, Math.floor((footerY - y) / 4));
    its.slice(0, room < its.length ? room - 1 : room).forEach((it) => {
      put(it.qty + ' x ' + productName(it), M, y, { maxWidth: IW }); y += 4;
    });
    if (room < its.length) { put('+ ' + (its.length - room + 1) + ' jenis barang lain (lihat struk)', M, y); y += 4; }

    // kaki
    y = footerY + 3;
    doc.setLineWidth(0.3); doc.line(M, footerY, W - M, footerY);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
    put('Pesanan #' + shortId(order.id) + '  |  ' + dateTimeId(order.created_at) + (order.distance_km ? '  |  ' + order.distance_km + ' km' : ''), M, y);
    put('Mudah pecah / elektronik - mohon ditangani hati-hati.', M, y + 3.8);
    return doc;
  }

  // ---------- pembuat CSV laporan ----------
  // Angka ditulis polos (tanpa pemisah ribuan) supaya langsung bisa dijumlah di Excel / Google Sheets.
  function filterByRange(orders, from, to) {                // from/to = 'YYYY-MM-DD' (boleh kosong)
    return orders.filter((o) => { const k = dayKey(o.created_at); return (!from || k >= from) && (!to || k <= to); });
  }

  function csvOrders(orders) {
    return toCSV(orders, [
      { label: 'Kode Pesanan', get: (o) => shortId(o.id) },
      { label: 'Tanggal', get: (o) => dateTime(o.created_at) },
      { label: 'Pelanggan', get: customerName },
      { label: 'Status', get: (o) => STATUS_LABEL[o.status] || o.status },
      { label: 'Jumlah Item', get: orderItemCount },
      { label: 'Subtotal (Rp)', get: orderSubtotal },
      { label: 'Ongkir (Rp)', get: orderShipping },
      { label: 'Total (Rp)', get: (o) => Number(o.total) || 0 },
      { label: 'No. Resi', get: (o) => o.tracking_no || '' },
      { label: 'ID Lengkap', key: 'id' },
    ]);
  }

  function csvOrderItems(orders) {
    const rows = [];
    orders.forEach((o) => items(o).forEach((it) => rows.push({ o, it })));
    return toCSV(rows, [
      { label: 'Kode Pesanan', get: (r) => shortId(r.o.id) },
      { label: 'Tanggal', get: (r) => dateTime(r.o.created_at) },
      { label: 'Pelanggan', get: (r) => customerName(r.o) },
      { label: 'Status', get: (r) => STATUS_LABEL[r.o.status] || r.o.status },
      { label: 'SKU', get: (r) => (r.it.products && r.it.products.sku) || '' },
      { label: 'Produk', get: (r) => productName(r.it) },
      { label: 'Kategori', get: (r) => (r.it.products && r.it.products.category) || '' },
      { label: 'Qty', get: (r) => Number(r.it.qty) || 0 },
      { label: 'Harga Satuan (Rp)', get: (r) => Number(r.it.price) || 0 },
      { label: 'Subtotal Item (Rp)', get: (r) => (Number(r.it.qty) || 0) * (Number(r.it.price) || 0) },
    ]);
  }

  function csvDaily(orders, from, to) {                     // hanya pesanan berpendapatan
    const rev = orders.filter(isRevenue);
    const keys = rev.map((o) => dayKey(o.created_at)).sort();
    const a = from || keys[0], b = to || keys[keys.length - 1];
    const rows = [];
    if (a && b) for (let d = new Date(a + 'T00:00:00'); dayKey(d) <= b; d = addDays(d, 1)) rows.push({ date: dayKey(d), revenue: 0, orders: 0 });
    const map = {}; rows.forEach((r) => { map[r.date] = r; });
    rev.forEach((o) => { const r = map[dayKey(o.created_at)]; if (r) { r.revenue += Number(o.total) || 0; r.orders += 1; } });
    return toCSV(rows, [
      { label: 'Tanggal', key: 'date' }, { label: 'Jumlah Pesanan', key: 'orders' }, { label: 'Pendapatan (Rp)', key: 'revenue' },
    ]);
  }

  function csvProductSales(orders) {                        // hanya pesanan berpendapatan
    const m = {};
    orders.filter(isRevenue).forEach((o) => items(o).forEach((it) => {
      const k = it.product_id || productName(it);
      if (!m[k]) m[k] = { sku: it.products && it.products.sku, name: productName(it), category: it.products && it.products.category, qty: 0, revenue: 0 };
      m[k].qty += Number(it.qty) || 0; m[k].revenue += (Number(it.qty) || 0) * (Number(it.price) || 0);
    }));
    const rows = Object.keys(m).map((k) => m[k]).sort((x, y) => y.revenue - x.revenue);
    return toCSV(rows, [
      { label: 'SKU', get: (r) => r.sku || '' }, { label: 'Produk', key: 'name' }, { label: 'Kategori', get: (r) => r.category || '' },
      { label: 'Qty Terjual', key: 'qty' }, { label: 'Pendapatan (Rp)', key: 'revenue' },
    ]);
  }

  function csvProducts(forecastRows) {
    return toCSV(forecastRows, [
      { label: 'SKU', get: (r) => r.sku || '' }, { label: 'Produk', key: 'name' }, { label: 'Kategori', get: (r) => r.category || '' },
      { label: 'Harga (Rp)', get: (r) => Number(r.price) || 0 }, { label: 'Stok', key: 'stock' },
      { label: 'Status Stok', get: (r) => STOCK_LABEL[r.status] },
      { label: 'Terjual 30 Hari', key: 'soldQty' },
      { label: 'Estimasi Hari Sampai Habis', get: (r) => (r.daysLeft == null ? '' : Math.ceil(r.daysLeft)) },
    ]);
  }

  function csvComplaints(list) {
    return toCSV(list, [
      { label: 'Tanggal', get: (c) => dateTime(c.created_at) },
      { label: 'Pelanggan', get: (c) => (c.profiles && c.profiles.full_name) || 'Pelanggan' },
      { label: 'Kategori', get: (c) => COMPLAINT_CATEGORY[c.category] || c.category },
      { label: 'Subjek', key: 'subject' }, { label: 'Pesan', key: 'message' },
      { label: 'Status', get: (c) => COMPLAINT_LABEL[c.status] || c.status },
      { label: 'Balasan Admin', get: (c) => c.admin_reply || '' },
      { label: 'Dibalas Pada', get: (c) => (c.replied_at ? dateTime(c.replied_at) : '') },
    ]);
  }

  return {
    REVENUE_STATUSES, STATUS_LABEL, NEXT_STATUS, COMPLAINT_LABEL, COMPLAINT_CATEGORY, PALETTE, MONTHS, STOCK_LABEL,
    esc, rupiah, shortId, fmtShort, dayKey, dateTime, dateTimeId, dateIndo,
    isRevenue, orderSubtotal, orderShipping, orderDiscount, orderItemCount, customerName, productName,
    csvCell, toCSV, filterByRange, csvOrders, csvOrderItems, csvDaily, csvProductSales, csvProducts, csvComplaints,
    summarize, coPurchase, stockForecast, stockStatus,
    niceMax, barChartSVG, donutSVG, donutHTML, hbarHTML, pdfSafe, buildReceipt, buildShippingLabel,
  };
});