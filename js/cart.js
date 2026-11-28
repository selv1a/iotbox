// ============================================
// CART PAGE
// ============================================

function getCart() { 
  return JSON.parse(localStorage.getItem('iot_cart') || '[]'); 
}

function saveCart(cart) { 
  localStorage.setItem('iot_cart', JSON.stringify(cart)); 
  if (typeof updateCartBadge === 'function') updateCartBadge(); 
}

// (formatRupiah diambil dari js/common.js)

async function renderCart() {
  const list = document.getElementById('cart-list');
  const summary = document.getElementById('cart-summary');

  // 1. Cek Login User via Supabase
  if (typeof supabaseClient !== 'undefined') {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) {
      if (list) {
        list.innerHTML = `
          <div class="empty-state" style="text-align:center; padding:40px 0;">
            <p style="font-size:1.1rem; margin-bottom:12px;">Kamu belum login ke akun IoTBox.</p>
            <a href="login.html" class="btn btn-primary btn-sm">Masuk Sekarang</a>
          </div>
        `;
      }
      if (summary) summary.style.display = 'none';
      return;
    }
  }

  // 2. Ambil data dari localStorage
  const cart = getCart();

  if (cart.length === 0) {
    if (list) {
      list.innerHTML = `
        <div class="empty-state" style="text-align:center; padding:40px 0;">
          <div class="icon" style="font-size:2rem; margin-bottom:8px;">🛒</div>
          Keranjangmu masih kosong.<br><br>
          <a href="shop.html" class="btn btn-primary btn-sm">Mulai Belanja</a>
        </div>
      `;
    }
    if (summary) summary.style.display = 'none';
    return;
  }

  // 3. Render Item Keranjang
  if (list) {
    list.innerHTML = cart.map((item, i) => `
      <div class="cart-item" style="display:flex; align-items:center; justify-content:space-between; padding:16px; border:1px solid #e2e8f0; border-radius:12px; margin-bottom:12px; background:#fff;">
        <div style="display:flex; align-items:center; gap:16px;">
          <img src="${item.image_url}" alt="${item.name}" onerror="onImgError(this, '${(item.name || 'Produk').replace(/'/g, '')}')" style="width:64px; height:64px; object-fit:contain; background:#fff; border:1px solid #f1f5f9; border-radius:8px;">
          <div>
            <div style="font-weight:600; font-size:1rem; color:#1e293b;">${item.name}</div>
            <div style="font-size:0.85rem; color:#64748b; margin-top:2px;">${item.store || 'IoTBox Store'}</div>
            <div style="font-weight:700; color:#059669; margin-top:4px;">${formatRupiah(item.price)}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="qty-control" style="display:flex; align-items:center; gap:8px;">
            <button data-action="minus" data-idx="${i}" type="button" style="padding:4px 10px;">−</button>
            <span>${item.qty}</span>
            <button data-action="plus" data-idx="${i}" type="button" style="padding:4px 10px;">+</button>
          </div>
          <button class="btn btn-danger btn-sm" data-action="remove" data-idx="${i}" type="button" style="background:#ef4444; color:white; border:none; padding:6px 12px; border-radius:6px; cursor:pointer;">Hapus</button>
        </div>
      </div>
    `).join('');
  }

  const total = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const totalEl = document.getElementById('cart-total');
  if (totalEl) totalEl.textContent = formatRupiah(total);
  if (summary) summary.style.display = 'flex';

  // Listener untuk Tombol +, -, dan Hapus
  if (list) {
    list.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const cart = getCart();
        if (btn.dataset.action === 'plus') cart[idx].qty++;
        if (btn.dataset.action === 'minus') cart[idx].qty = Math.max(1, cart[idx].qty - 1);
        if (btn.dataset.action === 'remove') cart.splice(idx, 1);
        saveCart(cart);
        renderCart();
      });
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  renderCart();

  document.getElementById('checkout-btn')?.addEventListener('click', () => {
    if (getCart().length === 0) { 
      alert('Keranjang masih kosong.'); 
      return; 
    }
    window.location.href = 'checkout.html';
  });
});