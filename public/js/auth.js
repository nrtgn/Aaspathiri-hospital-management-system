document.addEventListener('DOMContentLoaded', async () => {
  try {
    const me = await api('/api/auth/me');
    if (me.user) {
      redirectByRole(me.user.role);
      return;
    }
  } catch (_) {}

  const tabLogin = document.getElementById('tabLogin');
  const tabRegister = document.getElementById('tabRegister');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  tabLogin.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  });

  tabRegister.addEventListener('click', () => {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: document.getElementById('loginEmail').value,
          password: document.getElementById('loginPassword').value
        })
      });
      redirectByRole(data.user.role);
    } catch (err) {
      showToast(err.message);
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('regName').value,
          email: document.getElementById('regEmail').value,
          phone: document.getElementById('regPhone').value,
          dob: document.getElementById('regDob').value,
          blood_group: document.getElementById('regBlood').value,
          allergies: document.getElementById('regAllergies').value,
          address: document.getElementById('regAddress').value,
          password: document.getElementById('regPassword').value
        })
      });
      redirectByRole(data.user.role);
    } catch (err) {
      showToast(err.message);
    }
  });
});
