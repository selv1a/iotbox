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
      <div class="cart-item">
        <img src="${item.image_url}" alt="${item.name}" onerror="onImgError(this, '${(item.name || 'Produk').replace(/'/g, '')}')">
        <div class="cart-item-info">
          <div class="cart-item-name">${item.name}</div>
          <div class="cart-item-store">${item.store || 'IoTBox Store'}</div>
          <div class="cart-item-price">${formatRupiah(item.price)}</div>
        </div>
        <div class="cart-item-actions">
          <div class="qty-control">
            <button data-action="minus" data-idx="${i}" type="button" aria-label="Kurangi jumlah">−</button>
            <span>${item.qty}</span>
            <button data-action="plus" data-idx="${i}" type="button" aria-label="Tambah jumlah">+</button>
          </div>
          <button class="cart-remove" data-action="remove" data-idx="${i}" type="button">Hapus</button>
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