// Daftar favorit (wishlist) — disimpan di browser (localStorage), jadi bisa dipakai tanpa login.
(function () {
  const KEY = 'iot_wishlist';
  const read = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const write = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) { /* penyimpanan penuh/diblokir */ } };
  const subs = [];
  window.Wishlist = {
    ids: read,
    has: (id) => read().includes(String(id)),
    count: () => read().length,
    toggle(id) {
      id = String(id);
      const a = read(), i = a.indexOf(id);
      if (i >= 0) a.splice(i, 1); else a.push(id);
      write(a);
      subs.forEach((f) => f(id, i < 0));
      return i < 0;           // true = baru ditambahkan
    },
    onChange: (f) => subs.push(f),
  };
})();
