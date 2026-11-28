// ============================================
// ADMIN PRO — widget ringkasan, grafik analitik, ekspor CSV/PDF, struk PDF
// Butuh: admin-lib.js, supabaseClient.js, (opsional) vendor/jspdf.umd.min.js
// ============================================
(function () {
  'use strict';
  const A = window.AdminLib;
  const sb = window.supabaseClient;
  if (!A || !sb) { console.error('[AdminPro] AdminLib / supabaseClient belum dimuat.'); return; }

  const $ = (id) => document.getElementById(id);
  const say = (m) => (typeof window.showToast === 'function' ? window.showToast(m) : alert(m));
  const SELECT = '*, profiles(full_name, phone), order_items(product_id, qty, price, products(name, sku, category))';

  const state = { orders: [], products: [], complaints: [], days: 30 };

  // ---------- data ----------
  async function loadData() {
    const [o, p] = await Promise.all([
      sb.from('orders').select(SELECT).order('created_at', { ascending: false }),
      sb.from('products').select('id, name, sku, category, price, stock'),
    ]);
    state.orders = o.data || [];
    state.products = p.data || [];
    if (o.error) console.error('[AdminPro] orders:', o.error);

    let c = await sb.from('complaints').select('id, status, subject, category, message, admin_reply, replied_at, created_at, profiles(full_name)');
    if (c.error) c = await sb.from('complaints').select('id, status, subject, category, message, admin_reply, replied_at, created_at');
    state.complaints = c.error ? [] : (c.data || []);
  }

  function goPanel(name) { document.querySelector('.admin-nav button[data-panel="' + name + '"]')?.click(); }

  // ---------- RINGKASAN ----------
  function renderOverview() {
    const root = $('ov-extra');
    if (!root) return;
    const paid = state.orders.filter((o) => o.status === 'paid').length;
    const stock = A.stockForecast(state.products, state.orders, { days: 30 });
    const out = stock.filter((s) => s.status === 'out'), low = stock.filter((s) => s.status === 'low');
    const open = state.complaints.filter((c) => c.status === 'open').length;

    const att = [];
    if (paid) att.push(['🚚', paid + ' pesanan dibayar, siap dikirim', 'Belum dikirim ke pelanggan', 'orders', 'Proses']);
    if (out.length) att.push(['⛔', out.length + ' produk stok habis', out.slice(0, 2).map((s) => s.name).join(', '), 'products', 'Kelola']);
    if (low.length) att.push(['⚠️', low.length + ' produk stok menipis', 'Stok ≤ 5 unit', 'products', 'Kelola']);
    if (open) att.push(['💬', open + ' keluhan baru', 'Belum dibalas', 'reviews', 'Lihat']);

    const attHtml = att.length ? '<ul class="ap-insights">' + att.map((a) =>
      '<li class="ap-insight ap-att"><span class="ap-att-ic">' + a[0] + '</span><div><strong>' + A.esc(a[1]) + '</strong><small>' + A.esc(a[2]) + '</small></div>' +
      '<button type="button" class="btn btn-outline btn-sm" data-go="' + a[3] + '">' + a[4] + '</button></li>').join('') + '</ul>'
      : '<div class="ap-empty">✅ Semua beres, tidak ada yang perlu ditangani.</div>';

    const recent = state.orders.slice(0, 5);
    const recHtml = recent.length ? '<div class="ap-scroll"><table class="data-table"><tbody>' + recent.map((o) =>
      '<tr><td class="ap-mono">#' + A.shortId(o.id) + '</td><td>' + A.esc(A.customerName(o)) + '</td><td class="ap-num">' + A.rupiah(o.total) + '</td>' +
      '<td><span class="ap-status ap-st-' + A.esc(o.status) + '">' + A.esc(A.STATUS_LABEL[o.status] || o.status) + '</span></td>' +
      '<td><button type="button" class="btn btn-outline btn-sm" data-struk="' + A.esc(o.id) + '">🧾 Struk</button></td></tr>').join('') + '</tbody></table></div>'
      : '<div class="ap-empty">Belum ada pesanan.</div>';

    const s = A.summarize(state.orders, { days: 30 });
    root.innerHTML =
      '<div class="ap-grid-2">' +
        '<div class="ap-card"><h3>Perlu Perhatian</h3><p class="ap-hint">Hal yang butuh tindakanmu sekarang.</p>' + attHtml + '</div>' +
        '<div class="ap-card"><h3>Pesanan Terbaru</h3><p class="ap-hint">5 pesanan terakhir.</p>' + recHtml +
          '<div class="ap-pager"><button type="button" class="ap-link" data-go="orders">Lihat semua →</button></div></div>' +
      '</div>' +
      '<div class="ap-card ap-stack"><h3>Pendapatan 30 Hari Terakhir</h3><p class="ap-hint">Total ' + A.rupiah(s.kpi.revenue) + ' dari ' + s.kpi.orders + ' pesanan (status Dibayar/Dikirim/Selesai).</p>' +
        A.barChartSVG(s.daily, { label: 'Pendapatan 30 hari terakhir' }) + '</div>';
  }

  // ---------- ANALITIK ----------
  const delta = (v) => (v == null ? '<span class="ap-delta flat">baru</span>'
    : '<span class="ap-delta ' + (v > 0.5 ? 'up' : v < -0.5 ? 'down' : 'flat') + '">' + (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + Math.abs(v).toFixed(0) + '%</span>');

  function renderAnalytics() {
    const root = $('an-root');
    if (!root) return;
    const d = state.days, s = A.summarize(state.orders, { days: d });
    const k = s.kpi;
    const stLabel = A.STATUS_LABEL;
    const statusParts = Object.keys(s.byStatus).map((key, i) => ({ label: stLabel[key], value: s.byStatus[key], color: A.PALETTE[i % A.PALETTE.length] }));
    const chips = [[7, '7 hari'], [30, '30 hari'], [90, '90 hari'], [365, '1 tahun']].map((c) =>
      '<button type="button" class="ap-chip' + (c[0] === d ? ' active' : '') + '" data-days="' + c[0] + '">' + c[1] + '</button>').join('');

    const kpi = (label, val, dl) => '<div class="ap-kpi"><div class="ap-kpi-label">' + label + '</div><div class="ap-kpi-num">' + val + '</div><div class="ap-kpi-foot">' + dl + ' <span>vs periode sebelumnya</span></div></div>';
    const paid = state.orders.filter((o) => o.status === 'paid').length;

    root.innerHTML =
      '<div class="ap-toolbar"><div class="ap-chips">' + chips + '</div></div>' +
      '<div class="ap-kpis">' +
        kpi('Total Pendapatan', A.rupiah(k.revenue), delta(k.revenueDelta)) +
        kpi('Pesanan Berpendapatan', k.orders, delta(k.ordersDelta)) +
        kpi('Rata-rata Transaksi', A.rupiah(k.aov), delta(k.aovDelta)) +
        '<div class="ap-kpi"><div class="ap-kpi-label">Perlu Dikirim</div><div class="ap-kpi-num">' + paid + '</div><div class="ap-kpi-foot">pesanan berstatus Dibayar</div></div>' +
      '</div>' +
      '<div class="ap-card ap-stack"><h3>Pendapatan Harian</h3><p class="ap-hint">Sentuh / arahkan kursor ke batang untuk melihat nilainya.</p>' + A.barChartSVG(s.daily) + '</div>' +
      '<div class="ap-grid-2">' +
        '<div class="ap-card"><h3>Status Pesanan</h3><p class="ap-hint">Semua pesanan pada periode ini.</p>' +
          A.donutHTML(statusParts, { centerValue: k.allOrders, centerLabel: 'pesanan' }) + '</div>' +
        '<div class="ap-card"><h3>Pendapatan per Kategori</h3><p class="ap-hint">Dari pesanan berpendapatan.</p>' +
          (s.byCategory.length ? A.hbarHTML(s.byCategory.slice(0, 6).map((c) => ({ label: c.name, value: c.revenue })), { fmt: A.rupiah }) : '<div class="ap-empty">Belum ada penjualan.</div>') + '</div>' +
      '</div>' +
      '<div class="ap-card ap-stack"><h3>Produk Terlaris</h3><p class="ap-hint">Berdasarkan jumlah unit terjual.</p>' +
        (s.topProducts.length ? A.hbarHTML(s.topProducts.slice(0, 5).map((p) => ({ label: p.name, value: p.qty, sub: A.rupiah(p.revenue) })), { fmt: (v) => v + ' unit' }) : '<div class="ap-empty">Belum ada penjualan.</div>') + '</div>' +
      '<div class="ap-card"><h3>Ekspor Laporan</h3><p class="ap-hint">Pilih jenis laporan dan rentang tanggal (kosongkan untuk semua data).</p>' +
        '<div class="ap-toolbar">' +
          '<label class="ap-lbl">Jenis <select id="ex-type" class="ap-input">' +
            '<option value="orders">Daftar pesanan</option><option value="items">Rincian item pesanan</option>' +
            '<option value="daily">Pendapatan harian</option><option value="products">Penjualan per produk</option>' +
            '<option value="stock">Stok produk</option><option value="complaints">Keluhan pelanggan</option></select></label>' +
          '<label class="ap-lbl">Dari <input type="date" id="ex-from" class="ap-input"></label>' +
          '<label class="ap-lbl">Sampai <input type="date" id="ex-to" class="ap-input"></label>' +
        '</div><div class="ap-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" id="ex-csv">📥 Unduh CSV (Excel)</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="ex-pdf">📄 Unduh Laporan PDF</button>' +
        '</div></div>';
  }

  // ---------- ekspor ----------
  function download(name, blobParts, type) {
    const url = URL.createObjectURL(new Blob(blobParts, { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const range = () => ({ from: $('ex-from')?.value || '', to: $('ex-to')?.value || '' });

  function exportCSV() {
    const type = $('ex-type').value, r = range();
    const list = A.filterByRange(state.orders, r.from, r.to);
    let csv;
    if (type === 'orders') csv = A.csvOrders(list);
    else if (type === 'items') csv = A.csvOrderItems(list);
    else if (type === 'daily') csv = A.csvDaily(list, r.from, r.to);
    else if (type === 'products') csv = A.csvProductSales(list);
    else if (type === 'stock') csv = A.csvProducts(A.stockForecast(state.products, state.orders, { days: 30 }));
    else csv = A.csvComplaints(A.filterByRange(state.complaints, r.from, r.to));
    if (!csv || csv.split('\n').length < 2) { say('Tidak ada data pada rentang tanggal ini.'); return; }
    download('laporan-' + type + '-' + A.dayKey(new Date()) + '.csv', ['\ufeff', csv], 'text/csv;charset=utf-8');
    say('CSV berhasil diunduh.');
  }

  function getJsPDF() {
    const J = window.jspdf && window.jspdf.jsPDF;
    if (!J) say('Library PDF belum termuat. Periksa file js/vendor/jspdf.umd.min.js.');
    return J;
  }

  function exportReportPDF() {
    const J = getJsPDF(); if (!J) return;
    const r = range(), list = A.filterByRange(state.orders, r.from, r.to), rev = list.filter(A.isRevenue);
    const total = rev.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const prod = {};
    rev.forEach((o) => (o.order_items || []).forEach((it) => {
      const n = A.productName(it); prod[n] = prod[n] || { qty: 0, rev: 0 };
      prod[n].qty += Number(it.qty) || 0; prod[n].rev += (Number(it.qty) || 0) * (Number(it.price) || 0);
    }));
    const top = Object.keys(prod).map((n) => ({ n, ...prod[n] })).sort((a, b) => b.rev - a.rev).slice(0, 10);

    const doc = new J({ unit: 'mm', format: 'a4' });
    let y = 18; const put = (t, x, opt) => doc.text(A.pdfSafe(t), x, y, opt);
    const need = (h) => { if (y + h > 285) { doc.addPage(); y = 18; } };
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16); put('Laporan Penjualan IoTBox', 14); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    put('Periode: ' + (r.from || 'awal') + ' s/d ' + (r.to || 'sekarang') + '   |   Dicetak: ' + A.dateTimeId(new Date()), 14); y += 9;

    doc.setFontSize(10);
    [['Total pesanan', list.length], ['Pesanan berpendapatan', rev.length], ['Total pendapatan', A.rupiah(total)],
     ['Rata-rata transaksi', A.rupiah(rev.length ? total / rev.length : 0)]].forEach((row) => {
      put(row[0], 14); doc.setFont('helvetica', 'bold'); put(String(row[1]), 80); doc.setFont('helvetica', 'normal'); y += 6;
    });

    y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(11); put('Produk Terlaris', 14); y += 6; doc.setFontSize(9);
    put('Produk', 14); put('Qty', 140, { align: 'right' }); put('Pendapatan', 196, { align: 'right' }); y += 2; doc.line(14, y, 196, y); y += 5;
    doc.setFont('helvetica', 'normal');
    if (!top.length) { put('Belum ada penjualan.', 14); y += 6; }
    top.forEach((t) => { need(6); put(doc.splitTextToSize(A.pdfSafe(t.n), 110)[0], 14); put(String(t.qty), 140, { align: 'right' }); put(A.rupiah(t.rev), 196, { align: 'right' }); y += 6; });

    y += 4; need(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); put('Daftar Pesanan', 14); y += 6; doc.setFontSize(9);
    put('Kode', 14); put('Tanggal', 42); put('Pelanggan', 80); put('Status', 135); put('Total', 196, { align: 'right' }); y += 2; doc.line(14, y, 196, y); y += 5;
    doc.setFont('helvetica', 'normal');
    list.slice(0, 200).forEach((o) => {
      need(6);
      put('#' + A.shortId(o.id), 14); put(A.dateTimeId(o.created_at), 42); put(doc.splitTextToSize(A.pdfSafe(A.customerName(o)), 50)[0], 80);
      put(A.STATUS_LABEL[o.status] || o.status, 135); put(A.rupiah(o.total), 196, { align: 'right' }); y += 6;
    });
    doc.save('laporan-penjualan-' + A.dayKey(new Date()) + '.pdf');
    say('Laporan PDF berhasil dibuat.');
  }

  // ---------- struk PDF (dipakai tombol di modal struk) ----------
  window.downloadReceiptPDF = async function (orderId) {
    const J = getJsPDF(); if (!J) return;
    let order = state.orders.find((o) => o.id === orderId);
    if (!order) {
      const { data } = await sb.from('orders').select(SELECT).eq('id', orderId).single();
      order = data;
    }
    if (!order) { say('Data struk tidak ditemukan.'); return; }
    A.buildReceipt(J, order, { name: 'IoTBox', tagline: 'Toko Komponen IoT' }).save('struk-' + A.shortId(order.id) + '.pdf');
  };

  // ---------- label pengiriman PDF ----------
  window.downloadLabelPDF = async function (orderId) {
    const J = getJsPDF(); if (!J) return;
    const { data: order } = await sb.from('orders').select(SELECT).eq('id', orderId).single();
    if (!order) { say('Data pesanan tidak ditemukan.'); return; }
    A.buildShippingLabel(J, order, { name: 'IoTBox' }).save('label-' + A.shortId(order.id) + '.pdf');
  };

  // ---------- init & event ----------
  async function refresh() {
    await loadData();
    renderOverview();
    renderAnalytics();
  }
  window.AdminPro = { refresh };

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-struk],[data-days],#ex-csv,#ex-pdf');
    if (!t) return;
    if (t.dataset.go) goPanel(t.dataset.go);
    else if (t.dataset.struk) window.openInvoiceModal?.(t.dataset.struk);
    else if (t.dataset.days) { state.days = Number(t.dataset.days); renderAnalytics(); }
    else if (t.id === 'ex-csv') exportCSV();
    else if (t.id === 'ex-pdf') exportReportPDF();
  });

  // tunggu admin.js selesai memeriksa login admin (elemen nama admin terisi), lalu muat data
  let tries = 0;
  const wait = setInterval(() => {
    if (($('admin-name')?.textContent || '').trim() || ++tries > 40) { clearInterval(wait); refresh(); }
  }, 250);
})();
