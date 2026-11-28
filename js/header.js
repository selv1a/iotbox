// Header bersama (sama dengan landing dan halaman produk) untuk halaman non-landing.
// Dimuat sebelum js/site.js agar menu, tas, dan pop-up login ikut aktif.
(function () {
  if (document.querySelector('.l-top')) return;
  const html = `
<header class="l-top" id="l-top">
  <div class="l-top-left"><a class="l-pill" href="shop.html">Katalog <span aria-hidden="true">→</span></a></div>
  <a class="l-badge" href="index.html" aria-label="IOTBOX, beranda"><span>IOTBOX</span></a>
  <div class="l-top-right">
    <a class="l-bag" href="cart.html" aria-label="Tas belanja">Tas <span class="l-bag-n" id="l-bag-n">0</span></a>
    <button class="l-menu-btn" id="l-menu-btn" type="button" aria-expanded="false" aria-controls="l-menu">MENU <span class="l-bars" aria-hidden="true"></span></button>
  </div>
</header>
<nav class="l-menu" id="l-menu" aria-label="Menu utama" hidden>
  <button class="l-menu-close" id="l-menu-close" type="button">TUTUP ✕</button>
  <ul>
    <li><a href="index.html">Beranda</a></li>
    <li><a href="shop.html">Katalog</a></li>
    <li><a href="cart.html">Tas Belanja</a></li>
    <li><a href="faq.html">FAQ</a></li>
    <li><a href="tentang.html">Tentang</a></li>
    <li><a href="keluhan.html">Bantuan</a></li>
  </ul>
  <div class="l-menu-auth" id="l-menu-auth"><a href="login.html">Masuk</a><a href="signup.html" class="l-solid">Daftar</a></div>
</nav>`;
  document.body.insertAdjacentHTML('afterbegin', html);
  document.body.classList.add('has-l-top');
  // style.css menyembunyikan body sampai kelas page-loaded ada; halaman tanpa common.js perlu ini
  if (!document.body.classList.contains('page-loaded')) { document.body.classList.add('page-loaded'); document.body.style.opacity = '1'; }
})();
