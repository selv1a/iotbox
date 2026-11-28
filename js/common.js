// ============================================
// COMMON UTILITIES — dipakai di semua halaman
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  document.body.classList.add('page-loaded');

  document.querySelectorAll('a[href]').forEach((link) => {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto')) return;
    if (link.target === '_blank') return;

    link.addEventListener('click', (e) => {
      e.preventDefault();
      document.body.classList.remove('page-loaded');
      document.body.classList.add('page-leaving');
      setTimeout(() => { window.location.href = href; }, 200);
    });
  });
});

function showToast(message, duration = 2600) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}

function formatRupiah(num) {
  return 'Rp' + Number(num || 0).toLocaleString('id-ID');
}

function renderStars(rating) {
  const r = Math.round(Number(rating || 0) * 2) / 2;
  const full = Math.floor(r);
  const half = r % 1 !== 0;
  let s = '★'.repeat(full);
  if (half) s += '⯨';
  s += '☆'.repeat(Math.max(0, 5 - full - (half ? 1 : 0)));
  return s;
}

function getInitials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

// Placeholder gambar netral kalau image_url kosong/gagal load
function onImgError(imgEl, label) {
  imgEl.onerror = null;
  imgEl.src = `https://placehold.co/600x450/f1f5f9/94a3b8?text=${encodeURIComponent(label || 'Produk')}`;
}

async function initNavAuth() {
  const slot = document.getElementById('nav-auth-slot');

  const { data: { session } } = await supabaseClient.auth.getSession();

  if (!slot) return;
  const inAdminFolder = location.pathname.includes('/admin/');
  const prefix = inAdminFolder ? '../' : '';

  if (!session) {
    slot.innerHTML = `
      <a href="${prefix}login.html">Masuk</a>
      <a href="${prefix}signup.html" class="btn btn-primary btn-sm">Daftar</a>
    `;
    return;
  }

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('full_name, role')
    .eq('id', session.user.id)
    .single();

  const name = profile?.full_name || session.user.email.split('@')[0];
  const isAdmin = profile?.role === 'admin';

  // Halaman admin punya navbar sendiri, hindari tampilkan "Pesanan Saya" saat di area admin
  if (inAdminFolder) {
    slot.innerHTML = `
      <a href="../index.html">Lihat Toko</a>
      <span style="color: var(--text-muted); font-size: 0.85rem;">Admin: <b>${name.split(' ')[0]}</b></span>
      <button class="linklike" id="logout-btn">Keluar</button>
    `;
  } else {
    slot.innerHTML = `
      ${isAdmin ? `<a href="admin/dashboard.html" style="color:var(--primary); font-weight:600;">Dasbor Admin</a>` : ''}
      <a href="orders.html">Pesanan Saya</a>
      <a href="cart.html" class="cart-badge is-shown">Keranjang <span class="count" id="cart-count" style="display:none">0</span></a>
      <a href="akun.html">Akun</a>
      <button class="linklike" id="logout-btn">Keluar</button>
    `;
  }

  updateCartBadge();
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = prefix + 'index.html';
  });
}

function updateCartBadge() {
  const bag = document.getElementById('l-bag-n');
  if (bag) { try { bag.textContent = JSON.parse(localStorage.getItem('iot_cart') || '[]').reduce((t, i) => t + (Number(i.qty) || 0), 0); } catch (e) { /* abaikan */ } }
  const badge = document.getElementById('cart-count');
  if (!badge) return;
  const cart = JSON.parse(localStorage.getItem('iot_cart') || '[]');
  const total = cart.reduce((sum, item) => sum + item.qty, 0);
  badge.textContent = total;
  badge.style.display = total > 0 ? 'flex' : 'none';
}

document.addEventListener('DOMContentLoaded', () => {
  initNavAuth();
  updateCartBadge();
});