// ============================================
// ADMIN DASHBOARD — UNIFIED MASTER SCRIPT
// ============================================
(function () {
  'use strict';

  const sb = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
  if (!sb) {
    console.error('[Admin] supabaseClient belum dimuat.');
    return;
  }

  // --- State Global ---
  let editingProductId = null;
  let rawOrdersData = [];

  // --- Helper & Utility ---
  function imgSrc(u) {
    return /^(https?:|data:|\/)/.test(u || '') ? u : '../' + (u || '');
  }

  // --- Guard & Auth Admin ---
  async function guardAdmin() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      window.location.href = '../login.html';
      return false;
    }

    const { data: profile } = await sb
      .from('profiles')
      .select('role, full_name')
      .eq('id', session.user.id)
      .single();

    if (profile?.role !== 'admin') {
      if (typeof showToast === 'function') showToast('Halaman ini khusus admin.');
      setTimeout(() => (window.location.href = '../shop.html'), 1200);
      return false;
    }

    const nameEl = document.getElementById('admin-name');
    if (nameEl) nameEl.textContent = profile.full_name || session.user.email;
    return true;
  }

  // --- Navigasi Panel Sidebar ---
  function initPanelNav() {
    const shell = document.querySelector('.admin-shell');
    const sidebar = document.getElementById('admin-sidebar');
    const navbar = document.querySelector('.navbar');
    if (navbar) document.documentElement.style.setProperty('--nav-h', navbar.offsetHeight + 'px');

    // Sidebar: terbuka saat kursor diarahkan, menutup sendiri setelah memilih menu / kursor pergi.
    let forcedClosed = false;
    const setOpen = (open) => {
      if (shell) shell.classList.toggle('sb-open', open);
      if (sidebar) sidebar.classList.toggle('is-open', open);
    };
    if (sidebar) {
      sidebar.addEventListener('mouseenter', () => { if (!forcedClosed) setOpen(true); });
      sidebar.addEventListener('mouseleave', () => { forcedClosed = false; setOpen(false); });
      sidebar.addEventListener('focusin', () => { if (!forcedClosed) setOpen(true); });
      sidebar.addEventListener('focusout', (e) => { if (!sidebar.contains(e.relatedTarget)) setOpen(false); });
    }
    setOpen(true);   // terbuka saat pertama masuk, supaya admin tahu isi menunya

    document.querySelectorAll('.admin-nav button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.admin-nav button').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.admin-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        const panel = document.getElementById('panel-' + btn.dataset.panel);
        if (panel) panel.classList.add('active');
        forcedClosed = true;       // tutup dulu walau kursor masih di atas sidebar
        setOpen(false);
        btn.blur();
        window.scrollTo({ top: 0 });
      });
    });
  }

  // --- Statistik Ringkasan ---
  async function loadOverview() {
    const [{ count: productCount }, { count: userCount }, { count: orderCount }] = await Promise.all([
      sb.from('products').select('*', { count: 'exact', head: true }),
      sb.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'user'),
      sb.from('orders').select('*', { count: 'exact', head: true }),
    ]);
    if (document.getElementById('stat-products')) document.getElementById('stat-products').textContent = productCount ?? 0;
    if (document.getElementById('stat-users')) document.getElementById('stat-users').textContent = userCount ?? 0;
    if (document.getElementById('stat-orders')) document.getElementById('stat-orders').textContent = orderCount ?? 0;
  }

  // =====================================================
  // ANALYTICS & EXPORT CSV
  // =====================================================
  async function loadAnalytics() {
    const { data: orders } = await sb.from('orders').select('id, total, status, created_at');
    if (!orders) return;

    const validOrders = orders.filter(o => ['paid', 'shipped', 'completed'].includes((o.status || '').toLowerCase()));
    const totalRev = validOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
    const avgRev = validOrders.length > 0 ? Math.round(totalRev / validOrders.length) : 0;
    const pendingCount = orders.filter(o => (o.status || '').toLowerCase() === 'paid').length;

    if (document.getElementById('revenue-total')) {
      document.getElementById('revenue-total').textContent = typeof formatRupiah === 'function' ? formatRupiah(totalRev) : 'Rp ' + totalRev.toLocaleString('id-ID');
    }
    if (document.getElementById('revenue-avg')) {
      document.getElementById('revenue-avg').textContent = typeof formatRupiah === 'function' ? formatRupiah(avgRev) : 'Rp ' + avgRev.toLocaleString('id-ID');
    }
    if (document.getElementById('pending-orders-count')) {
      document.getElementById('pending-orders-count').textContent = pendingCount;
    }
  }

  function exportToCSV() {
    if (!rawOrdersData || rawOrdersData.length === 0) {
      alert('Tidak ada data pesanan untuk diekspor.');
      return;
    }

    let csvContent = "data:text/csv;charset=utf-8,ID Order,Nama Pembeli,Total Bayar,Status,Tanggal\n";
    rawOrdersData.forEach(o => {
      const name = (o.profiles?.full_name || 'Pembeli').replace(/,/g, '');
      const date = new Date(o.created_at).toLocaleDateString('id-ID');
      csvContent += `${o.id},${name},${o.total},${o.status},${date}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Laporan_Penjualan_IoTBox_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // =====================================================
  // PRINTABLE INVOICE (STRUK NOTA & PERBAIKAN CETAK PDF)
  // =====================================================
  window.openInvoiceModal = async function(orderId) {
    window.__invoiceOrderId = orderId;
    const { data: ord, error } = await sb
      .from('orders')
      .select(`
        *,
        profiles(full_name, phone),
        order_items (
          qty, price, products(name, sku)
        )
      `)
      .eq('id', orderId)
      .single();

    if (error || !ord) {
      alert('Gagal memuat detail nota.');
      return;
    }

    const itemsHtml = (ord.order_items || []).map(item => `
      <tr style="border-bottom:1px solid #eee;">
        <td style="padding:6px 0;">${item.products?.name || 'Produk IoT'} <br><small style="color:#666;">SKU: ${item.products?.sku || '-'}</small></td>
        <td style="text-align:center; padding:6px 0;">${item.qty}</td>
        <td style="text-align:right; padding:6px 0;">${typeof formatRupiah === 'function' ? formatRupiah(item.price) : 'Rp ' + item.price}</td>
        <td style="text-align:right; padding:6px 0;">${typeof formatRupiah === 'function' ? formatRupiah(item.price * item.qty) : 'Rp ' + (item.price * item.qty)}</td>
      </tr>
    `).join('');

    const fmt = (n) => (typeof formatRupiah === 'function' ? formatRupiah(n) : 'Rp ' + n);
    const esc2 = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const shipBlock = ord.shipping_address ? `
          <div style="margin:10px 0; padding:8px 10px; background:#f8fafc; border-radius:6px; font-size:0.85rem;">
            <strong>Dikirim ke:</strong> ${esc2(ord.shipping_address)}<br>
            Jarak ±${ord.distance_km} km${ord.eta_min && window.Shipping ? ' · Estimasi tiba ' + window.Shipping.etaText(ord.eta_min, ord.eta_max, ord.created_at) : ''}${ord.tracking_no ? '<br>No. resi: <b>' + esc2(ord.tracking_no) + '</b>' : ''}
          </div>` : '';
    const feeBlock = ord.shipping_address ? `
          <div style="text-align:right; font-size:0.9rem; margin-top:8px;">
            Subtotal: ${fmt(ord.subtotal != null ? ord.subtotal : ord.total - (ord.shipping_fee || 0))}<br>
            Ongkir: ${Number(ord.shipping_fee) ? fmt(ord.shipping_fee) : 'GRATIS'}${Number(ord.discount) > 0 ? '<br>Diskon' + (ord.coupon_code ? ' (' + esc2(ord.coupon_code) + ')' : '') + ': -' + fmt(ord.discount) : ''}
          </div>` : '';
    const container = document.getElementById('printable-invoice');
    if (container) {
      container.innerHTML = `
        <div style="font-family:sans-serif; color:#1e293b; background:#fff; padding:15px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0284c7; padding-bottom:10px; margin-bottom:15px;">
            <div>
              <h2 style="margin:0; color:#0284c7;">⚡ IoTBox Store</h2>
              <p style="margin:2px 0 0; font-size:0.8rem; color:#64748b;">Platform Komponen & Modul IoT Terlengkap</p>
            </div>
            <div style="text-align:right;">
              <h4 style="margin:0;">STRUK / INVOICE</h4>
              <span style="font-size:0.8rem; font-family:monospace;">#ORD-${ord.id.substring(0,8)}</span>
            </div>
          </div>

          <div style="margin-bottom:15px; font-size:0.85rem;">
            <p style="margin:3px 0;"><strong>Pembeli:</strong> ${ord.profiles?.full_name || 'Pelanggan'}</p>
            <p style="margin:3px 0;"><strong>Tanggal:</strong> ${new Date(ord.created_at).toLocaleString('id-ID')}</p>
            <p style="margin:3px 0;"><strong>Status:</strong> <span style="text-transform:uppercase; font-weight:bold;">${ord.status}</span></p>
            <p style="margin:3px 0;"><strong>Metode Bayar:</strong> ${ord.payment_method === 'qr' ? 'Scan QR (QRIS Simulasi)' : 'Bayar di Tempat (COD)'}</p>
          ${shipBlock}
          </div>

          <table style="width:100%; border-collapse:collapse; font-size:0.85rem; margin-bottom:15px;">
            <thead>
              <tr style="border-bottom:2px solid #ddd; text-align:left;">
                <th style="padding:6px 0;">Item</th>
                <th style="text-align:center; padding:6px 0;">Qty</th>
                <th style="text-align:right; padding:6px 0;">Harga</th>
                <th style="text-align:right; padding:6px 0;">Subtotal</th>
              </tr>
            </thead>
            <tbody>${itemsHtml}</tbody>
          </table>

          ${feeBlock}
          <div style="text-align:right; border-top:2px solid #1e293b; padding-top:10px; margin-top:10px;">
            <span style="font-size:0.9rem; font-weight:bold;">TOTAL BAYAR: </span>
            <span style="font-size:1.2rem; font-weight:800; color:#0284c7;">${typeof formatRupiah === 'function' ? formatRupiah(ord.total) : 'Rp ' + ord.total}</span>
          </div>

          <div style="margin-top:30px; text-align:center; font-size:0.75rem; color:#94a3b8; border-top:1px dashed #cbd5e1; padding-top:10px;">
            Terima kasih telah berbelanja komponen IoT di IoTBox!
          </div>
        </div>
      `;
    }

    document.getElementById('invoice-modal')?.classList.add('show');
  };

  // Cetak / simpan PDF lewat iframe tersembunyi: tanpa popup, tanpa terpengaruh CSS halaman admin.
  window.printInvoice = function () {
    const content = document.getElementById('printable-invoice')?.innerHTML;
    if (!content) return;

    const old = document.getElementById('print-frame');
    if (old) old.remove();

    const frame = document.createElement('iframe');
    frame.id = 'print-frame';
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed; right:0; bottom:0; width:0; height:0; border:0; visibility:hidden;';
    document.body.appendChild(frame);

    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Struk IoTBox</title>
      <style>
        @page { size: A5 portrait; margin: 10mm; }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #1e293b; background: #fff;
               -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        table { width: 100%; border-collapse: collapse; }
        tr { page-break-inside: avoid; }
      </style></head><body>${content}</body></html>`);
    doc.close();

    const run = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (e) { console.error(e); alert('Gagal membuka dialog cetak.'); }
      setTimeout(() => frame.remove(), 2000);
    };
    setTimeout(run, 300);
  };

  // =====================================================
  // REVIEWS & COMPLAINTS
  // =====================================================
  async function loadReviewsTable() {
    const tbody = document.getElementById('review-table-body');
    if (!tbody) return;

    const { data: reviews, error } = await sb
      .from('reviews')
      .select(`
        id, rating, comment, created_at,
        products ( name ),
        profiles ( full_name )
      `)
      .order('created_at', { ascending: false });

    if (error || !reviews || reviews.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-faint); padding:30px">Belum ada ulasan atau keluhan masuk.</td></tr>`;
      return;
    }

    tbody.innerHTML = reviews.map(r => `
      <tr>
        <td>${r.products?.name || 'Produk'}</td>
        <td>${r.profiles?.full_name || 'Anonim'}</td>
        <td>★ ${r.rating} / 5</td>
        <td style="max-width:280px;">${r.comment || '<i>Tidak ada komentar</i>'}</td>
        <td>${new Date(r.created_at).toLocaleDateString('id-ID')}</td>
        <td>
          <button class="btn btn-danger btn-sm" onclick="deleteReview('${r.id}')">Hapus</button>
        </td>
      </tr>
    `).join('');
  }

  window.deleteReview = async function(reviewId) {
    if (!confirm('Hapus ulasan ini?')) return;
    const { error } = await sb.from('reviews').delete().eq('id', reviewId);
    if (error) { alert('Gagal menghapus ulasan.'); return; }
    alert('Ulasan berhasil dihapus.');
    loadReviewsTable();
  };

  // =====================================================
  // DYNAMIC SPECS ROW BUILDER
  // =====================================================
  function addSpecRow(key = '', value = '') {
    const container = document.getElementById('specs-container');
    if (!container) return;

    const row = document.createElement('div');
    row.className = 'spec-row';
    row.style.cssText = 'display:flex; gap:10px; margin-bottom:8px; align-items:center;';
    row.innerHTML = `
      <input type="text" class="field-input spec-key" placeholder="Nama Spec (mis: Tegangan)" value="${key}" style="flex:1;">
      <input type="text" class="field-input spec-val" placeholder="Nilai (mis: 3.3V - 5V)" value="${value}" style="flex:1;">
      <button type="button" class="btn btn-danger btn-sm remove-spec-btn" style="padding:6px 12px; font-weight:bold;">&times;</button>
    `;

    row.querySelector('.remove-spec-btn').addEventListener('click', () => row.remove());
    container.appendChild(row);
  }

  function getSpecsFromUI() {
    const container = document.getElementById('specs-container');
    if (!container) return null;

    const keys = container.querySelectorAll('.spec-key');
    const vals = container.querySelectorAll('.spec-val');
    const specsObj = {};
    let count = 0;

    keys.forEach((kEl, i) => {
      const k = kEl.value.trim();
      const v = vals[i]?.value.trim() || '';
      if (k) {
        specsObj[k] = v;
        count++;
      }
    });

    return count > 0 ? specsObj : null;
  }

  // =====================================================
  // PRODUCTS
  // =====================================================
  async function loadProductsTable() {
    const { data: products } = await sb
      .from('products')
      .select('id, name, sku, price, stock, category, image_url')
      .order('created_at', { ascending: false });

    const tbody = document.getElementById('product-table-body');
    if (!tbody) return;

    if (!products || products.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-faint); padding:30px">Belum ada produk.</td></tr>`;
      return;
    }

    tbody.innerHTML = products.map((p) => `
      <tr>
        <td><img src="${imgSrc(p.image_url)}" alt="" onerror="if(typeof onImgError==='function') onImgError(this,'IMG')"></td>
        <td>${p.name}<br><span style="color:var(--text-faint); font-family:var(--font-mono); font-size:0.72rem">${p.sku || ''}</span></td>
        <td>${p.category}</td>
        <td>${typeof formatRupiah === 'function' ? formatRupiah(p.price) : 'Rp ' + p.price}</td>
        <td>${p.stock}</td>
        <td class="row-actions">
          <button class="btn btn-outline btn-sm" data-edit="${p.id}">Ubah</button>
          <button class="btn btn-danger btn-sm" data-del="${p.id}">Hapus</button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => openProductModal(btn.dataset.edit)));
    tbody.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', () => deleteProduct(btn.dataset.del)));
  }

  async function openProductModal(id = null) {
    editingProductId = id;
    const form = document.getElementById('product-form');
    if (form) form.reset();

    const specsContainer = document.getElementById('specs-container');
    if (specsContainer) specsContainer.innerHTML = '';
    
    const titleEl = document.getElementById('product-modal-title');
    if (titleEl) titleEl.textContent = id ? 'Ubah Produk' : 'Tambah Produk';

    if (id) {
      const { data: p } = await sb.from('products').select('*').eq('id', id).single();
      if (p) {
        if (document.getElementById('product-name')) document.getElementById('product-name').value = p.name;
        if (document.getElementById('product-sku')) document.getElementById('product-sku').value = p.sku || '';
        if (document.getElementById('product-category')) document.getElementById('product-category').value = p.category;
        if (document.getElementById('product-price')) document.getElementById('product-price').value = p.price;
        if (document.getElementById('product-stock')) document.getElementById('product-stock').value = p.stock;
        if (document.getElementById('product-image')) document.getElementById('product-image').value = p.image_url;
        if (document.getElementById('product-gallery')) document.getElementById('product-gallery').value = Array.isArray(p.gallery) ? p.gallery.join(', ') : '';
        if (document.getElementById('product-short-desc')) document.getElementById('product-short-desc').value = p.short_desc || '';
        if (document.getElementById('product-description')) document.getElementById('product-description').value = p.description || '';

        if (p.specs && typeof p.specs === 'object') {
          Object.entries(p.specs).forEach(([k, v]) => addSpecRow(k, v));
        }
      }
    } else {
      addSpecRow('Tegangan Kerja', '');
      addSpecRow('Fitur Utama', '');
    }

    const modal = document.getElementById('product-modal');
    if (modal) modal.classList.add('show');
  }

  function closeProductModal() {
    const modal = document.getElementById('product-modal');
    if (modal) modal.classList.remove('show');
    editingProductId = null;
  }

  async function saveProduct(e) {
    e.preventDefault();

    const specs = getSpecsFromUI();
    const galleryRaw = document.getElementById('product-gallery')?.value.trim();
    const gallery = galleryRaw ? galleryRaw.split(',').map((s) => s.trim()).filter(Boolean) : null;

    const payload = {
      name: document.getElementById('product-name').value.trim(),
      sku: document.getElementById('product-sku').value.trim(),
      category: document.getElementById('product-category').value,
      price: Number(document.getElementById('product-price').value),
      stock: Number(document.getElementById('product-stock').value),
      image_url: document.getElementById('product-image').value.trim(),
      gallery,
      short_desc: document.getElementById('product-short-desc')?.value.trim() || '',
      description: document.getElementById('product-description')?.value.trim() || '',
      specs,
    };

    // Toko tunggal: produk baru otomatis masuk ke toko IoTBox.
    if (!editingProductId) {
      const { data: st } = await sb.from('stores').select('id').order('created_at', { ascending: true }).limit(1);
      if (st && st[0]) payload.store_id = st[0].id;
    }
    const query = editingProductId
      ? sb.from('products').update(payload).eq('id', editingProductId)
      : sb.from('products').insert(payload);

    const { error } = await query;
    if (error) { alert('Gagal menyimpan produk: ' + error.message); console.error(error); return; }

    alert(editingProductId ? 'Produk berhasil diperbarui.' : 'Produk berhasil ditambahkan.');
    closeProductModal();
    loadProductsTable();
    loadOverview();
    window.AdminPro?.refresh();
  }

  async function deleteProduct(id) {
    if (!confirm('Hapus produk ini? Tindakan tidak bisa dibatalkan.')) return;
    const { error } = await sb.from('products').delete().eq('id', id);
    if (error) { alert('Gagal menghapus produk.'); return; }
    alert('Produk dihapus.');
    loadProductsTable();
    loadOverview();
  }

  // =====================================================
  // USERS
  // =====================================================
  async function loadUsersTable() {
    const { data: users } = await sb.from('profiles').select('id, full_name, role, created_at').order('created_at', { ascending: false });
    const tbody = document.getElementById('user-table-body');
    if (!tbody) return;

    tbody.innerHTML = (users || []).map((u) => `
      <tr>
        <td>${u.full_name || '—'}</td>
        <td><span class="badge ${u.role}">${u.role}</span></td>
        <td>${new Date(u.created_at).toLocaleDateString('id-ID')}</td>
        <td class="row-actions">
          <button class="btn btn-outline btn-sm" data-toggle-role="${u.id}" data-current="${u.role}">
            Jadikan ${u.role === 'admin' ? 'User' : 'Admin'}
          </button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-toggle-role]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const newRole = btn.dataset.current === 'admin' ? 'user' : 'admin';
        await sb.from('profiles').update({ role: newRole }).eq('id', btn.dataset.toggleRole);
        alert(`Role diubah menjadi ${newRole}.`);
        loadUsersTable();
      });
    });
  }

  // =====================================================
  // ORDERS (WITH FILTER & SEARCH)
  // =====================================================
  async function loadOrdersTable() {
    const tbody = document.getElementById('order-table-body');
    if (!tbody) return;

    let { data: orders, error } = await sb
      .from('orders')
      .select('id, total, status, created_at, tracking_no, profiles(full_name)')
      .order('created_at', { ascending: false });
    if (error) {   // kolom tracking_no belum ada (update_admin.sql belum dijalankan): muat tanpa resi
      const r2 = await sb.from('orders').select('id, total, status, created_at, profiles(full_name)').order('created_at', { ascending: false });
      orders = r2.data; error = r2.error;
    }

    if (error) {
      console.error('Error load orders:', error);
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#ef4444; padding:20px">Gagal memuat data pesanan.</td></tr>`;
      return;
    }

    rawOrdersData = orders || [];
    renderFilteredOrders();
  }

  function renderFilteredOrders() {
    const tbody = document.getElementById('order-table-body');
    if (!tbody) return;

    const searchText = (document.getElementById('order-search-input')?.value || '').toLowerCase().trim();
    const statusFilter = document.getElementById('order-status-filter')?.value || 'all';

    const filtered = rawOrdersData.filter(o => {
      const matchSearch = o.id.toLowerCase().includes(searchText) || (o.profiles?.full_name || '').toLowerCase().includes(searchText);
      const matchStatus = statusFilter === 'all' || (o.status || '').toLowerCase() === statusFilter;
      return matchSearch && matchStatus;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-faint); padding:30px">Tidak ada pesanan yang sesuai filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((o) => {
      const currentStatus = (o.status || 'paid').toLowerCase().trim();

      return `
        <tr>
          <td style="font-family:var(--font-mono); font-weight:bold;">#${o.id.substring(0, 8)}</td>
          <td>${o.profiles?.full_name || 'Pembeli'}</td>
          <td>${typeof formatRupiah === 'function' ? formatRupiah(o.total) : 'Rp ' + (o.total || 0).toLocaleString('id-ID')}</td>
          <td>
            <select onchange="updateOrderStatus('${o.id}', this.value)" style="padding:4px 8px; border-radius:6px; border:1px solid #cbd5e1; font-weight:600;">
              ${[['pending','Menunggu Bayar (Pending)'],['paid','Dibayar (Paid)'],['shipped','Dikirim (Shipped)'],['completed','Selesai (Completed)'],['cancelled','Dibatalkan (Cancelled)']].map(([v, label]) => {
                const cur = currentStatus === 'canceled' ? 'cancelled' : currentStatus;
                const ok = v === cur || (NEXT[cur] || []).includes(v);
                return `<option value="${v}" ${v === cur ? 'selected' : ''} ${ok ? '' : 'disabled'}>${label}</option>`;
              }).join('')}
            </select>
            ${currentStatus === 'shipped' || o.tracking_no ? `<div style="margin-top:6px; font-size:0.78rem;">🚚 Resi: <b>${o.tracking_no ? String(o.tracking_no).replace(/[<>&"]/g, '') : '—'}</b> <a href="#" onclick="editResi('${o.id}'); return false;" style="text-decoration:underline;">${o.tracking_no ? 'ubah' : 'isi resi'}</a></div>` : ''}
          </td>
          <td>${new Date(o.created_at).toLocaleString('id-ID')}</td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="openInvoiceModal('${o.id}')">🧾 Struk / Nota</button>
            ${['paid', 'shipped'].includes(currentStatus) ? `<button class="btn btn-outline btn-sm" style="margin-top:4px;" onclick="downloadLabelPDF('${o.id}')">📦 Label Kirim</button>` : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  // Urutan status yang sah (sama dengan aturan di database): Dibayar -> Dikirim -> Selesai
  const NEXT = { pending: ['paid', 'cancelled'], paid: ['shipped', 'cancelled'], shipped: ['completed', 'cancelled'], completed: [], cancelled: [] };

  // Modal kecil untuk mengisi nomor resi (menggantikan prompt bawaan browser yang membingungkan)
  function askResi(title, initial) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed; inset:0; z-index:9999; display:grid; place-items:center; padding:20px; background:rgba(40,10,16,0.55);';
      wrap.innerHTML = '<div style="width:min(420px,100%); background:#fff8f2; border-radius:20px; padding:26px; box-shadow:0 24px 60px rgba(0,0,0,.35);">' +
        '<h3 style="margin:0 0 6px; color:#7a2230;">' + title + '</h3>' +
        '<p style="margin:0 0 14px; font-size:0.85rem; color:#6b3a42;">Nomor resi akan tampil di halaman pesanan pelanggan. Boleh dikosongkan.</p>' +
        '<input id="resi-input" maxlength="40" placeholder="contoh: JNE1234567890" style="width:100%; padding:11px 14px; border:1px solid #d9b8ad; border-radius:10px; font:inherit; margin-bottom:16px;">' +
        '<div style="display:flex; gap:10px; justify-content:flex-end;"><button id="resi-no" class="btn btn-outline btn-sm" type="button">Batal</button><button id="resi-ok" class="btn btn-primary btn-sm" type="button">Simpan</button></div></div>';
      document.body.appendChild(wrap);
      const input = wrap.querySelector('#resi-input'); input.value = initial || ''; input.focus();
      const done = (v) => { wrap.remove(); resolve(v); };
      wrap.querySelector('#resi-ok').onclick = () => done(input.value.trim());
      wrap.querySelector('#resi-no').onclick = () => done(null);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(input.value.trim()); if (e.key === 'Escape') done(null); });
    });
  }

  function friendlyError(err) {
    const m = (err && err.message) || 'Error tidak diketahui';
    if (m.includes('Transisi status tidak valid')) return 'Urutan status harus berurutan: Dibayar → Dikirim → Selesai.';
    if (m.includes('tracking_no')) return 'Kolom resi belum ada di database. Jalankan update_admin.sql di Supabase SQL Editor.';
    return m;
  }

  window.editResi = async function(orderId) {
    const cur = (rawOrdersData.find((o) => o.id === orderId) || {}).tracking_no || '';
    const resi = await askResi('Nomor resi pengiriman', cur);
    if (resi === null) return;
    const { error } = await sb.from('orders').update({ tracking_no: resi || null }).eq('id', orderId);
    if (error) return alert('Gagal menyimpan resi: ' + friendlyError(error));
    loadOrdersTable();
  };

  window.updateOrderStatus = async function(orderId, newStatus) {
    try {
      const payload = { status: newStatus };
      if (newStatus === 'shipped') {
        const resi = await askResi('Kirim pesanan: isi nomor resi', '');
        if (resi === null) { loadOrdersTable(); return; }   // Batal: status tidak diubah
        payload.tracking_no = resi || null;
      }
      const { error } = await sb.from('orders').update(payload).eq('id', orderId);
      if (error) throw error;

      alert('Status pesanan berhasil diperbarui menjadi: ' + newStatus);
      loadOrdersTable();
      loadAnalytics();
      loadOverview();
      window.AdminPro?.refresh();
    } catch (err) {
      console.error('Gagal update status:', err);
      alert('Gagal memperbarui status: ' + friendlyError(err));
      loadOrdersTable();
    }
  };

  // =====================================================
  // INIT DASHBOARD
  // =====================================================
  document.addEventListener('DOMContentLoaded', async () => {
    const ok = await guardAdmin();
    if (!ok) return;

    initPanelNav();
    loadOverview();
    loadAnalytics();
    loadProductsTable();
    loadUsersTable();
    loadOrdersTable();
    loadReviewsTable();

    // Event Listeners Utama
    document.getElementById('add-product-btn')?.addEventListener('click', () => openProductModal());
    document.getElementById('product-form')?.addEventListener('submit', saveProduct);
    document.getElementById('add-spec-btn')?.addEventListener('click', () => addSpecRow('', ''));
    document.getElementById('export-csv-btn')?.addEventListener('click', exportToCSV);

    document.getElementById('order-search-input')?.addEventListener('input', renderFilteredOrders);
    document.getElementById('order-status-filter')?.addEventListener('change', renderFilteredOrders);

    document.querySelectorAll('[data-close-modal]').forEach((btn) =>
      btn.addEventListener('click', () => {
        closeProductModal();
        document.getElementById('invoice-modal')?.classList.remove('show');
      }));

    document.getElementById('logout-btn-admin')?.addEventListener('click', async () => {
      await sb.auth.signOut();
      window.location.href = '../shop.html';
    });
  });
})();