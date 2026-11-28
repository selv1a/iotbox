// ============================================
// AUTH: Login & Signup
// ============================================

function showFormMsg(el, text, type = 'error') {
  el.textContent = text;
  el.className = 'form-msg show ' + type;
}

const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('form-msg');
    const btn = loginForm.querySelector('button[type="submit"]');
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    btn.disabled = true;
    btn.textContent = 'Memproses...';

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
      showFormMsg(msg, 'Email atau kata sandi salah. Coba lagi.', 'error');
      btn.disabled = false;
      btn.textContent = 'Masuk';
      return;
    }

    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .single();

    showFormMsg(msg, 'Berhasil masuk. Mengalihkan...', 'success');
    setTimeout(() => {
      window.location.href = profile?.role === 'admin' ? 'admin/dashboard.html' : 'shop.html';
    }, 500);
  });
}

const signupForm = document.getElementById('signup-form');
if (signupForm) {
  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('form-msg');
    const btn = signupForm.querySelector('button[type="submit"]');
    const fullName = document.getElementById('full_name').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirm_password').value;

    if (password !== confirmPassword) { showFormMsg(msg, 'Konfirmasi kata sandi tidak cocok.', 'error'); return; }
    if (password.length < 6) { showFormMsg(msg, 'Kata sandi minimal 6 karakter.', 'error'); return; }

    btn.disabled = true;
    btn.textContent = 'Memproses...';

    const { data, error } = await supabaseClient.auth.signUp({
      email, password,
      options: { data: { full_name: fullName } },
    });

    if (error) {
      showFormMsg(msg, error.message.includes('already') ? 'Email ini sudah terdaftar.' : 'Pendaftaran gagal. Coba lagi.', 'error');
      btn.disabled = false;
      btn.textContent = 'Daftar';
      return;
    }

    if (data.user) {
      await supabaseClient.from('profiles').insert({ id: data.user.id, full_name: fullName, role: 'user' });
    }

    showFormMsg(msg, 'Akun berhasil dibuat. Mengalihkan ke login...', 'success');
    setTimeout(() => { window.location.href = 'login.html'; }, 1200);
  });
}
// Kalau sudah login, halaman Masuk/Daftar tidak perlu ditampilkan
(async () => {
  if (!document.getElementById('login-form') && !document.getElementById('signup-form')) return;
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabaseClient.from('profiles').select('role').eq('id', session.user.id).single();
    window.location.replace(profile?.role === 'admin' ? 'admin/dashboard.html' : 'shop.html');
  } catch (e) { /* biarkan form tampil */ }
})();
