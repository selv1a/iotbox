// Panel "Pengaturan Pengiriman" di dasbor admin: titik toko + tarif ongkir
document.addEventListener('DOMContentLoaded', async () => {
  const sb = window.supabaseClient, $ = (id) => document.getElementById(id);
  if (!sb || !window.Shipping || !$('panel-settings')) return;
  const rp = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
  const say = (t, ok) => { const m = $('st-msg'); m.textContent = t; m.style.color = ok ? '#0f766e' : '#dc2626'; };

  let S = await Shipping.getSettings(true);
  let pos = { lat: S.lat, lng: S.lng };
  $('st-name').value = S.store_name; $('st-address').value = S.address;
  $('st-base').value = S.base_fee; $('st-perkm').value = S.per_km; $('st-free').value = S.free_threshold; $('st-max').value = S.max_km;

  const picker = Shipping.mountPicker($('st-picker'), {
    lat: S.lat, lng: S.lng,
    onChange: (lat, lng, name) => { pos = { lat, lng }; if (name) $('st-address').value = name.slice(0, 200); $('st-coord').textContent = lat.toFixed(5) + ', ' + lng.toFixed(5); },
  });
  $('st-coord').textContent = S.lat.toFixed(5) + ', ' + S.lng.toFixed(5);

  const form = () => ({ base_fee: Number($('st-base').value) || 0, per_km: Number($('st-perkm').value) || 0, free_threshold: Number($('st-free').value) || 0, max_km: Number($('st-max').value) || 1 });
  function examples() {
    const f = form(), box = $('st-examples');
    // titik uji: bergeser ke timur dari toko, jarak garis lurus kira-kira km / 1,3
    box.innerHTML = [2, 5, 10, 20, 40].map((km) => {
      const q = Shipping.quote({ ...S, ...f, lat: 0, lng: 0 }, 0, (km / 1.3) / 111.32, 0);
      return '<tr><td>±' + q.km + ' km</td><td>' + rp(q.fullFee) + '</td><td>' + Shipping.etaText(q.etaMin, q.etaMax) + '</td></tr>';
    }).join('');
  }
  ['st-base', 'st-perkm', 'st-free', 'st-max'].forEach((id) => $(id).addEventListener('input', examples));
  examples();

  document.querySelector('.admin-nav button[data-panel="settings"]')?.addEventListener('click', () => picker.refresh());

  $('st-save').addEventListener('click', async () => {
    const f = form();
    if (f.base_fee < 0 || f.per_km < 0 || f.free_threshold < 0) return say('Angka tidak boleh negatif.', false);
    const btn = $('st-save'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    const { error } = await sb.from('store_settings').upsert({ id: 1, store_name: $('st-name').value.trim() || 'IOTBOX', address: $('st-address').value.trim(), lat: pos.lat, lng: pos.lng, ...f, updated_at: new Date().toISOString() });
    btn.disabled = false; btn.textContent = 'Simpan Pengaturan';
    if (error) return say('Gagal menyimpan: ' + error.message + ' (sudah menjalankan ongkir.sql?)', false);
    S = await Shipping.getSettings(true);
    say('Pengaturan tersimpan.', true);
  });
});
