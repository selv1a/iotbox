let allProducts = [];
let activeCategory = 'Semua';
let searchTerm = '';
let sortBy = 'newest';
let minPrice = null, maxPrice = null, onlyStock = false, onlyWish = false;

async function loadProducts() {
  const grid = document.getElementById('product-grid');
  grid.innerHTML = Array(8).fill('<div class="skeleton" style="aspect-ratio:3/4"></div>').join('');

  const { data, error } = await supabaseClient
    .from('products')
    .select(`
      id, name, sku, short_desc, price, image_url, category, stock, rating_avg, created_at
    `)
    .order('created_at', { ascending: false });

  if (error) {
    grid.innerHTML = `<div class="empty-state"><div class="icon">⚠</div>Gagal memuat produk. Cek koneksi Supabase-mu.</div>`;
    console.error(error);
    return;
  }

  allProducts = data || [];
  renderCategoryChips();
  applyFilters();
}

function renderCategoryChips() {
  const bar = document.getElementById('category-chips');
  if (!bar) return;
  const categories = ['Semua', ...new Set(allProducts.map((p) => p.category))];
  bar.innerHTML = categories.map((c) =>
    `<button class="chip ${c === activeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');

  bar.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      renderCategoryChips();
      applyFilters();
    });
  });
}

function applyFilters() {
  let list = [...allProducts];

  if (activeCategory !== 'Semua') list = list.filter((p) => p.category === activeCategory);
  if (minPrice != null) list = list.filter((p) => p.price >= minPrice);
  if (maxPrice != null) list = list.filter((p) => p.price <= maxPrice);
  if (onlyStock) list = list.filter((p) => p.stock > 0);
  if (onlyWish) list = list.filter((p) => Wishlist.has(p.id));
  if (searchTerm.trim()) {
    const q = searchTerm.toLowerCase();
    list = list.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      p.sku?.toLowerCase().includes(q) ||
      p.short_desc?.toLowerCase().includes(q)
    );
  }

  if (sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
  else if (sortBy === 'price_desc') list.sort((a, b) => b.price - a.price);
  else if (sortBy === 'rating') list.sort((a, b) => (b.rating_avg || 0) - (a.rating_avg || 0));
  else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  renderGrid(list, 'product-grid');
}

// dipakai juga oleh product.js untuk render kartu produk rekomendasi
function productCardHTML(p) {
  const stockOut = p.stock <= 0;
  const stockLow = !stockOut && p.stock <= 5;
  return `
    <article class="product-card ${stockOut ? 'out-of-stock' : ''}" data-id="${p.id}" tabindex="0" role="button" aria-label="Lihat detail ${p.name}">
      <div class="product-thumb">
        <span class="product-category-tag">${p.category}</span>
        <button type="button" class="wish-btn ${Wishlist.has(p.id) ? 'on' : ''}" data-wish="${p.id}" aria-pressed="${Wishlist.has(p.id)}" aria-label="Favorit: ${p.name.replace(/"/g, '')}">${Wishlist.has(p.id) ? '♥' : '♡'}</button>
        ${stockOut ? '<div class="out-of-stock-ribbon"><span>Stok Habis</span></div>' : ''}
        <img src="${p.image_url}" alt="${p.name}" loading="lazy" onerror="onImgError(this, '${p.name.replace(/'/g, '')}')">
      </div>
      <div class="product-body">
        <div class="product-sku">${p.sku || '—'}</div>
        <div class="product-name">${p.name}</div>
        <div class="product-store">
          ${Number(p.rating_avg) > 0
            ? `<span class="store-rating">★ ${Number(p.rating_avg).toFixed(1)}</span><span>rating produk</span>`
            : `<span>Belum ada ulasan</span>`}
        </div>
        <div class="product-footer">
          <span class="product-price">${formatRupiah(p.price)}</span>
          <span class="product-stock ${stockLow || stockOut ? 'low' : ''}">
            ${stockOut ? 'Habis' : stockLow ? `Sisa ${p.stock}` : 'Stok ada'}
          </span>
        </div>
      </div>
    </article>`;
}

function renderGrid(list, targetId) {
  const grid = document.getElementById(targetId);
  if (targetId === 'product-grid') {
    const countEl = document.getElementById('result-count');
    if (countEl) countEl.textContent = list.length + ' produk';
  }

  if (list.length === 0) {
    const filtered = onlyWish || onlyStock || minPrice != null || maxPrice != null;
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="icon">◌</div>${onlyWish && !Wishlist.count() ? 'Belum ada produk favorit. Tekan ikon ♡ pada produk untuk menyimpannya.' : 'Tidak ada produk yang cocok. Coba kata kunci, kategori, atau filter lain.'}${filtered ? '<br><br><button type="button" class="btn btn-outline btn-sm" id="empty-reset">Hapus semua filter</button>' : ''}</div>`;
    document.getElementById('empty-reset')?.addEventListener('click', resetFilters);
    return;
  }

  grid.innerHTML = list.map(productCardHTML).join('');

  grid.querySelectorAll('.product-card').forEach((card) => {
    const go = () => { window.location.href = `product.html?id=${card.dataset.id}`; };
    card.addEventListener('click', go);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });

  revealCardsOnScroll(grid);
}

function revealCardsOnScroll(scope = document) {
  const cards = scope.querySelectorAll('.product-card:not(.in-view)');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('in-view'), (i % 8) * 50);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  cards.forEach((c) => observer.observe(c));
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('product-grid')) return;
    const qs = new URLSearchParams(location.search);
  if (qs.get('cat')) activeCategory = qs.get('cat');
  if (qs.get('q')) {
    searchTerm = qs.get('q');
    const box = document.getElementById('search-input');
    if (box) box.value = searchTerm;
  }
  loadProducts();

  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    let debounce;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(debounce);
      debounce = setTimeout(() => { searchTerm = e.target.value; applyFilters(); }, 250);
    });
  }

  const sortSelect = document.getElementById('sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => { sortBy = e.target.value; applyFilters(); });
  }
});

// ---------- favorit: tombol hati di kartu (capture agar tidak ikut membuka halaman detail) ----------
function syncWishUI() {
  document.querySelectorAll('.wish-btn').forEach((b) => {
    const on = Wishlist.has(b.dataset.wish);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '♥' : '♡';
  });
  const c = document.getElementById('wish-count'); if (c) c.textContent = Wishlist.count();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.wish-btn'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const added = Wishlist.toggle(b.dataset.wish);
  if (window.Site) Site.toast(added ? 'Ditambahkan ke favorit ♥' : 'Dihapus dari favorit');
  syncWishUI();
  if (onlyWish) applyFilters();     // daftar favorit ikut menyusut saat hati dilepas
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest && e.target.closest('.wish-btn')) e.stopPropagation(); }, true);

// ---------- filter harga / stok / favorit ----------
function resetFilters() {
  minPrice = maxPrice = null; onlyStock = onlyWish = false;
  ['price-min', 'price-max'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
  ['only-stock', 'only-wish'].forEach((id) => { const el = document.getElementById(id); if (el) el.checked = false; });
  applyFilters();
}
document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('product-grid')) return;
  const num = (id) => { const v = document.getElementById(id).value; return v === '' ? null : Math.max(0, Number(v)); };
  let t;
  ['price-min', 'price-max'].forEach((id) => document.getElementById(id)?.addEventListener('input', () => {
    clearTimeout(t); t = setTimeout(() => { minPrice = num('price-min'); maxPrice = num('price-max'); applyFilters(); }, 250);
  }));
  document.getElementById('only-stock')?.addEventListener('change', (e) => { onlyStock = e.target.checked; applyFilters(); });
  document.getElementById('only-wish')?.addEventListener('change', (e) => { onlyWish = e.target.checked; applyFilters(); });
  document.getElementById('filter-reset')?.addEventListener('click', resetFilters);
  document.querySelectorAll('[data-price]').forEach((b) => b.addEventListener('click', () => {
    const [lo, hi] = b.dataset.price.split('-');
    document.getElementById('price-min').value = lo; document.getElementById('price-max').value = hi;
    minPrice = lo === '' ? null : Number(lo); maxPrice = hi === '' ? null : Number(hi); applyFilters();
  }));
  syncWishUI();
});
