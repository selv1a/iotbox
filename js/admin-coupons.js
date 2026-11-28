// Panel "Kupon" di dasbor admin: tambah, aktif/nonaktif, hapus kode promo
document.addEventListener('DOMContentLoaded', () => {
  const sb = window.supabaseClient, $ = (id) => document.getElementById(id);
  if (!sb || !$('panel-coupons')) return;
  const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (t, ok) => { const m = $('cp-msg'); m.textContent = t; m.style.color = ok ? '#0f766e' : '#dc2626'; };
  const KIND = { percent: 'Diskon %', fixed: 'Potongan Rp', freeship: 'Gratis ongkir' };
  let rows = [];

  const detail = (c) => c.kind === 'percent' ? c.value + '%' + (c.max_discount ? ' (maks ' + rp(c.max_discount) + ')' : '')
    : c.kind === 'fixed' ? rp(c.value) : 'Ongkir' + (c.max_discount ? ' (maks ' + rp(c.max_discount) + ')' : '');
  const state = (c) => !c.active ? ['Nonaktif', '#64748b'] : c.expires_at && new Date(c.expires_at) < new Date() ? ['Kedaluwarsa', '#dc2626']
    : c.quota != null && c.used_count >= c.quota ? ['Kuota habis', '#dc2626'] : ['Aktif', '#15803d'];

  function render() {
    const body = $('coupon-table-body');
    if (!rows.length) { body.innerHTML = '<tr><td colspan="7" style="text-align:center;opacity:.7;">Belum ada kupon.</td></tr>'; return; }
    body.innerHTML = rows.map((c) => {
      const [t, col] = state(c);
      return '<tr><td><b style="font-family:var(--font-mono)">' + esc(c.code) + '</b><div style="font-size:.76rem;opacity:.7">' + esc(c.description) + '</div></td>' +
        '<td>' + KIND[c.kind] + '<div style="font-size:.78rem">' + esc(detail(c)) + '</div></td>' +
        '<td>Min ' + rp(c.min_subtotal) + (c.one_per_user ? '<div style="font-size:.76rem;opacity:.7">1x per akun</div>' : '') + '</td>' +
        '<td>' + c.used_count + (c.quota != null ? ' / ' + c.quota : '') + '</td>' +
        '<td>' + (c.expires_at ? new Date(c.expires_at).toLocaleDateString('id-ID') : 'Tanpa batas') + '</td>' +
        '<td><b style="color:' + col + '">' + t + '</b></td>' +
        '<td style="white-space:nowrap"><button class="btn btn-outline btn-sm" data-act="toggle" data-code="' + esc(c.code) + '">' + (c.active ? 'Nonaktifkan' : 'Aktifkan') + '</button> ' +
        '<button class="btn btn-danger btn-sm" data-act="del" data-code="' + esc(c.code) + '">Hapus</button></td></tr>';
    }).join('');
  }

  async function load() {
    const { data, error } = await sb.from('coupons').select('*').order('created_at', { ascending: false });
    if (error) { $('coupon-table-body').innerHTML = '<tr><td colspan="7" style="color:#dc2626">Gagal memuat: ' + esc(error.message) + ' (sudah menjalankan kupon.sql?)</td></tr>'; return; }
    rows = data || []; render();
  }

  $('cp-kind').addEventListener('change', () => {
    const k = $('cp-kind').value;
    $('cp-value-lbl').textContent = k === 'percent' ? 'Nilai (%)' : k === 'fixed' ? 'Nilai (Rp)' : 'Nilai (tidak dipakai)';
    $('cp-value').disabled = k === 'freeship';
  });

  $('cp-save').addEventListener('click', async () => {
    const kind = $('cp-kind').value, code = $('cp-code').value.trim().toUpperCase();
    const value = kind === 'freeship' ? 0 : Number($('cp-value').value);
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) return say('Kode 3-24 karakter: huruf, angka, - atau _.', false);
    if (kind !== 'freeship' && !(value > 0)) return say('Isi nilai kupon.', false);
    if (kind === 'percent' && value > 100) return say('Persen maksimal 100.', false);
    const num = (id) => ($(id).value === '' ? null : Number($(id).value));
    const exp = $('cp-exp').value ? new Date($('cp-exp').value + 'T23:59:59').toISOString() : null;
    const btn = $('cp-save'); btn.disabled = true;
    const { error } = await sb.from('coupons').insert({ code, kind, value, description: $('cp-desc').value.trim(), min_subtotal: num('cp-min') || 0, max_discount: num('cp-max'), quota: num('cp-quota'), one_per_user: $('cp-once').checked, expires_at: exp });
    btn.disabled = false;
    if (error) return say(error.code === '23505' ? 'Kode itu sudah ada.' : 'Gagal menyimpan: ' + error.message, false);
    say('Kupon ' + code + ' tersimpan.', true);
    ['cp-code', 'cp-value', 'cp-max', 'cp-quota', 'cp-exp', 'cp-desc'].forEach((id) => { $(id).value = ''; });
    load();
  });

  $('coupon-table-body').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const c = rows.find((x) => x.code === b.dataset.code); if (!c) return;
    if (b.dataset.act === 'del') {
      if (!confirm('Hapus kupon ' + c.code + '? Pesanan lama yang memakainya tetap tercatat.')) return;
      const { error } = await sb.from('coupons').delete().eq('code', c.code);
      if (error) return alert('Gagal menghapus: ' + error.message);
    } else {
      const { error } = await sb.from('coupons').update({ active: !c.active }).eq('code', c.code);
      if (error) return alert('Gagal mengubah: ' + error.message);
    }
    load();
  });

  load();
});
