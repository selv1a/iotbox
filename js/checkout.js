// ============================================
// CHECKOUT PAGE - AUTO PROFILE & ORDER FIX
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
  const resumeId = new URLSearchParams(location.search).get('order');
  if (resumeId) { resumeQrOrder(resumeId); return; }

  const cart = JSON.parse(localStorage.getItem('iot_cart') || '[]');
  const itemsContainer = document.getElementById('checkout-items-list');
  const payBtn = document.getElementById('btn-pay-now');

  if (!itemsContainer || !payBtn) return;

  if (cart.length === 0) {
    itemsContainer.innerHTML = `<div class="empty-state">Keranjang kamu kosong.<br><br><a href="shop.html" class="btn btn-primary btn-sm">Belanja dulu</a></div>`;
    payBtn.disabled = true;
    return;
  }

  let subtotal = 0;
  let shippingFee = 0;

  itemsContainer.innerHTML = cart.map((item) => {
    const itemTotal = item.price * item.qty;
    subtotal += itemTotal;
    return `
      <div class="ck-item-row" style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid #e2e8f0;">
        <div class="ck-item-left" style="display:flex; gap:12px; align-items:center;">
          <img src="${item.image_url}" alt="${item.name}" style="width:50px; height:50px; object-fit:cover; border-radius:6px;" onerror="if(typeof onImgError==='function') onImgError(this, 'Produk')">
          <div>
            <div style="font-weight:700; font-size:0.9rem;">${item.name}</div>
            <div style="font-size:0.8rem; color:#64748b;">${item.qty} x ${typeof formatRupiah === 'function' ? formatRupiah(item.price) : 'Rp ' + item.price.toLocaleString('id-ID')}</div>
          </div>
        </div>
        <div style="font-weight:700;">${typeof formatRupiah === 'function' ? formatRupiah(itemTotal) : 'Rp ' + itemTotal.toLocaleString('id-ID')}</div>
      </div>
    `;
  }).join('');

  const rp = (n) => (typeof formatRupiah === 'function' ? formatRupiah(n) : 'Rp ' + Number(n).toLocaleString('id-ID'));
  const subtotalEl = document.getElementById('summary-subtotal');
  const shippingEl = document.getElementById('summary-shipping');
  const totalEl = document.getElementById('summary-total');
  const addrEl = document.getElementById('ck-address');
  const infoEl = document.getElementById('ck-ship-info');

  // ---- Alamat & ongkir (simulasi berdasarkan jarak ke titik toko) ----
  const S = await Shipping.getSettings();
  let loc = null, quote = null, lastAuto = '';
  payBtn.disabled = true;

  // ---- Kode promo (dihitung ulang oleh server saat pesanan dibuat; lihat kupon.sql) ----
  let coupon = null;   // { code, discount }
  const cpInput = document.getElementById('ck-coupon'), cpBtn = document.getElementById('ck-coupon-btn'), cpMsg = document.getElementById('ck-coupon-msg');
  const cpSay = (t, ok) => { cpMsg.textContent = t; cpMsg.style.color = ok ? '#15803d' : '#dc2626'; };
  function setCouponUI() {
    cpBtn.textContent = coupon ? 'Lepas' : 'Pakai';
    cpInput.readOnly = !!coupon;
  }
  async function checkCoupon(code) {
    const { data, error } = await supabaseClient.rpc('check_coupon', { p_code: code, p_subtotal: subtotal, p_shipping: shippingFee });
    if (error) return { ok: false, message: 'Fitur kupon belum aktif (jalankan kupon.sql di Supabase). ' + error.message };
    return data;
  }
  async function revalidateCoupon() {   // subtotal/ongkir berubah -> cek ulang kupon yang terpasang
    if (!coupon) return;
    const r = await checkCoupon(coupon.code);
    if (r.ok) { coupon = { code: r.code, discount: r.discount }; cpSay(r.code + ' terpasang, hemat ' + rp(r.discount) + '.', true); }
    else { coupon = null; cpInput.value = ''; cpSay(r.message, false); setCouponUI(); }
    updateTotals();
  }
  cpBtn.addEventListener('click', async () => {
    if (coupon) { coupon = null; cpInput.value = ''; cpSay('', true); setCouponUI(); return updateTotals(); }
    const code = cpInput.value.trim().toUpperCase();
    if (!code) return cpSay('Masukkan kode promo dulu.', false);
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return cpSay('Masuk dulu untuk memakai kode promo.', false);
    if (!quote || quote.out) return cpSay('Tentukan lokasi pengantaran dulu agar kode bisa dihitung.', false);
    cpBtn.disabled = true; cpBtn.textContent = 'Mengecek…';
    const r = await checkCoupon(code);
    cpBtn.disabled = false;
    if (!r.ok) { cpSay(r.message, false); return setCouponUI(); }
    coupon = { code: r.code, discount: r.discount };
    cpSay(r.code + ' terpasang, hemat ' + rp(r.discount) + '.', true); setCouponUI(); updateTotals();
  });

  function updateTotals() {
    const disc = coupon ? coupon.discount : 0;
    subtotalEl.textContent = rp(subtotal);
    shippingEl.textContent = !quote ? 'Pilih lokasi' : quote.out ? '—' : quote.free ? 'GRATIS' : rp(shippingFee);
    document.getElementById('summary-discount-row').hidden = !disc;
    document.getElementById('summary-discount-label').textContent = 'Diskon' + (coupon ? ' (' + coupon.code + ')' : '');
    document.getElementById('summary-discount').textContent = '-' + rp(disc);
    totalEl.textContent = rp(subtotal + shippingFee - disc);
  }
  function refreshQuote() {
    if (!loc) {
      quote = null; shippingFee = 0; payBtn.disabled = true; coupon = null; setCouponUI();
      infoEl.textContent = 'Tentukan lokasi pengantaran di peta untuk melihat ongkir dan estimasi tiba.';
      return updateTotals();
    }
    quote = Shipping.quote(S, loc.lat, loc.lng, subtotal);
    shippingFee = quote.out ? 0 : quote.fee;
    if (quote.out) {
      infoEl.innerHTML = '<span class="bad">Di luar jangkauan pengiriman (maks ' + S.max_km + ' km dari toko). Pilih lokasi yang lebih dekat.</span>';
    } else {
      const need = S.free_threshold - subtotal;
      infoEl.innerHTML = 'Jarak ke toko ±<b>' + quote.km + ' km</b> · estimasi tiba <b>' + Shipping.etaText(quote.etaMin, quote.etaMax) + '</b><br>' +
        (quote.free ? 'Selamat, kamu dapat <b>GRATIS ongkir</b> (belanja ≥ ' + rp(S.free_threshold) + ').'
                    : 'Ongkir <b>' + rp(quote.fee) + '</b> · belanja <b>' + rp(need) + '</b> lagi untuk gratis ongkir.');
    }
    payBtn.disabled = quote.out || !addrEl.value.trim();
    if (quote.out) { coupon = null; setCouponUI(); }
    updateTotals();
    revalidateCoupon();
  }
  addrEl.addEventListener('input', () => { if (quote) payBtn.disabled = quote.out || !addrEl.value.trim(); });

  // isi otomatis dari alamat yang tersimpan di akun
  try {
    const { data: { session: sess0 } } = await supabaseClient.auth.getSession();
    if (sess0) {
      const { data: pr } = await supabaseClient.from('profiles').select('address, address_lat, address_lng').eq('id', sess0.user.id).single();
      if (pr) { addrEl.value = pr.address || ''; if (pr.address_lat != null) loc = { lat: Number(pr.address_lat), lng: Number(pr.address_lng) }; }
    }
  } catch (e) { /* alamat belum tersimpan */ }

  Shipping.mountPicker(document.getElementById('ck-picker'), {
    lat: loc ? loc.lat : undefined, lng: loc ? loc.lng : undefined, store: S,
    onChange: (lat, lng, name) => {
      loc = { lat, lng };
      if (name && (!addrEl.value.trim() || addrEl.value === lastAuto)) { addrEl.value = name.slice(0, 300); lastAuto = addrEl.value; }
      refreshQuote();
    },
  });
  refreshQuote();

  payBtn.addEventListener('click', async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) {
      alert('Silakan masuk (login) ke akun Anda terlebih dahulu untuk melakukan transaksi!');
      window.location.href = 'login.html';
      return;
    }

    if (!loc || !quote || quote.out || !addrEl.value.trim()) { alert('Lengkapi alamat dan tentukan lokasi pengantaran di peta dulu.'); return; }
    const method = document.getElementById('payment-method')?.value === 'cod' ? 'cod' : 'qr';
    payBtn.disabled = true;
    payBtn.textContent = 'Memproses Pesanan...';
    let order = null;

    try {
      const fullName = session.user.user_metadata?.full_name || session.user.email.split('@')[0];
      await supabaseClient.from('profiles').upsert({ id: session.user.id, full_name: fullName, role: 'user' }, { onConflict: 'id' });

      // COD langsung masuk antrean kirim (paid); QR menunggu pembayaran (pending)
      const { data, error: orderError } = await supabaseClient
        .from('orders')
        .insert({
          user_id: session.user.id, total: subtotal + shippingFee - (coupon ? coupon.discount : 0), subtotal, shipping_fee: shippingFee,
          ...(coupon ? { coupon_code: coupon.code, discount: coupon.discount } : {}),
          status: method === 'cod' ? 'paid' : 'pending', payment_method: method,
          shipping_address: addrEl.value.trim(), ship_lat: loc.lat, ship_lng: loc.lng,
          distance_km: quote.km, eta_min: quote.etaMin, eta_max: quote.etaMax,
        })
        .select()
        .single();
      if (orderError) throw new Error('Gagal membuat pesanan: ' + orderError.message);
      order = data;

      const { error: itemsError } = await supabaseClient.from('order_items').insert(
        cart.map((item) => ({ order_id: order.id, product_id: item.id, qty: item.qty, price: item.price }))
      );
      if (itemsError) throw new Error('Gagal menyimpan item pesanan: ' + itemsError.message);

      if (document.getElementById('ck-save-addr')?.checked) {
        await supabaseClient.from('profiles').update({ address: addrEl.value.trim(), address_lat: loc.lat, address_lng: loc.lng }).eq('id', session.user.id);
      }
      localStorage.removeItem('iot_cart');
      if (typeof updateCartBadge === 'function') updateCartBadge();

      if (method === 'cod') {
        alert('Pesanan berhasil dibuat! Bayar saat barang tiba (COD).');
        window.location.href = 'orders.html';
      } else {
        history.replaceState(null, '', 'checkout.html?order=' + order.id);
        showQrPanel(order);
      }
    } catch (err) {
      console.error('Error Checkout:', err);
      if (order) await supabaseClient.rpc('cancel_my_order', { p_order: order.id });   // jangan sisakan pesanan setengah jadi
      alert(err.message || 'Terjadi kesalahan saat memproses pesanan.');
      payBtn.disabled = false;
      payBtn.textContent = 'Konfirmasi & Bayar Sekarang';
    }
  });
});

// =====================================================
// TAHAP BAYAR VIA QR
// =====================================================
const PAY_WINDOW_MS = 30 * 60 * 1000;   // harus sama dengan batas 30 menit di pembayaran_qr.sql

async function resumeQrOrder(id) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) { window.location.href = 'login.html'; return; }
  const { data: order, error } = await supabaseClient.from('orders').select('id, total, status, created_at, pay_token, payment_method').eq('id', id).single();
  if (error || !order || order.payment_method !== 'qr') { window.location.href = 'orders.html'; return; }
  showQrPanel(order);
}

function showQrPanel(order) {
  const rp = (n) => (typeof formatRupiah === 'function' ? formatRupiah(n) : 'Rp' + Number(n).toLocaleString('id-ID'));
  const body = document.getElementById('qr-body');
  document.getElementById('ck-layout').hidden = true;
  document.getElementById('qr-panel').hidden = false;
  document.getElementById('ck-title').textContent = 'Scan untuk Membayar';

  if (order.status !== 'pending') {
    body.innerHTML = order.status === 'cancelled'
      ? '<h3>Pesanan dibatalkan</h3><p style="color:var(--text-muted)">Batas waktu pembayaran sudah lewat.</p><a href="shop.html" class="btn btn-primary btn-sm" style="margin-top:14px">Belanja lagi</a>'
      : '<h3>✅ Pesanan sudah dibayar</h3><a href="orders.html" class="btn btn-primary btn-sm" style="margin-top:14px">Lihat Pesanan Saya</a>';
    return;
  }

  const payUrl = new URL('pay.html?o=' + encodeURIComponent(order.id) + '&t=' + encodeURIComponent(order.pay_token), location.href).href;
  const qr = qrcode(0, 'M');
  qr.addData(payUrl);
  qr.make();
  const isLocal = /^(localhost|127\.|\[::1\])/.test(location.hostname);

  body.innerHTML = `
    <div style="color:var(--text-muted); font-size:0.85rem;">Total pembayaran</div>
    <div style="font-family:var(--font-mono); font-size:1.8rem; font-weight:800; color:var(--accent-strong);">${rp(order.total)}</div>
    <div style="width:240px; max-width:100%; margin:16px auto; padding:12px; background:#fff; border-radius:16px; border:1px solid var(--border);">
      ${qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true })}
    </div>
    <p style="font-size:0.9rem;">Scan QR ini dengan kamera HP atau laptop lain, lalu tekan <b>Bayar</b>.</p>
    <p id="qr-status" style="margin:10px 0; font-weight:600;">⏳ Menunggu pembayaran… <span id="qr-timer"></span></p>
    ${isLocal ? '<p style="font-size:0.78rem; background:#fef3c7; color:#92400e; padding:8px 10px; border-radius:10px; margin-bottom:10px;">Kamu membuka lewat <b>localhost</b>, jadi HP tidak bisa membuka QR ini. Buka web lewat alamat hosting (atau IP Wi-Fi laptop) agar bisa di-scan HP.</p>' : ''}
    <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
      <button class="btn btn-outline btn-sm" id="qr-copy">🔗 Salin link bayar</button>
      <button class="btn btn-danger btn-sm" id="qr-cancel">Batalkan pesanan</button>
    </div>
    <p style="font-size:0.72rem; color:var(--text-faint); margin-top:12px;">Mode simulasi — tidak ada uang sungguhan.</p>`;

  document.getElementById('qr-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(payUrl); if (typeof showToast === 'function') showToast('Link disalin.'); }
    catch (e) { prompt('Salin link ini:', payUrl); }
  });

  let timer, poll;
  const stop = () => { clearInterval(timer); clearInterval(poll); };
  const deadline = new Date(order.created_at).getTime() + PAY_WINDOW_MS;
  const tick = async () => {
    const left = deadline - Date.now();
    const el = document.getElementById('qr-timer');
    if (left <= 0) { stop(); await supabaseClient.rpc('cancel_my_order', { p_order: order.id }); showQrPanel({ ...order, status: 'cancelled' }); return; }
    if (el) el.textContent = '(' + Math.floor(left / 60000) + ':' + String(Math.floor((left % 60000) / 1000)).padStart(2, '0') + ')';
  };
  tick(); timer = setInterval(tick, 1000);

  poll = setInterval(async () => {
    const { data } = await supabaseClient.from('orders').select('status').eq('id', order.id).single();
    if (!data || data.status === 'pending') return;
    stop();
    if (data.status === 'cancelled') { showQrPanel({ ...order, status: 'cancelled' }); return; }
    document.getElementById('qr-status').innerHTML = '✅ Pembayaran diterima! Mengalihkan…';
    setTimeout(() => { window.location.href = 'orders.html'; }, 1800);
  }, 3000);

  document.getElementById('qr-cancel').addEventListener('click', async () => {
    if (!confirm('Batalkan pesanan ini?')) return;
    stop();
    await supabaseClient.rpc('cancel_my_order', { p_order: order.id });
    window.location.href = 'orders.html';
  });
}
