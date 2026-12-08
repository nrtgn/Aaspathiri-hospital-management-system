const TIME_SLOTS = [
  '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM',
  '10:30 AM', '11:30 AM', '02:00 PM', '03:00 PM', '04:00 PM'
];

function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast hidden';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 3400);
}

const OfflineQueue = {
  key: 'aaspathiri_offline_queue',
  get() {
    return JSON.parse(localStorage.getItem(this.key) || '[]');
  },
  push(req) {
    const q = this.get();
    q.push({ ...req, queuedAt: new Date().toISOString() });
    localStorage.setItem(this.key, JSON.stringify(q));
    this.updateBadge();
  },
  updateBadge() {
    const q = this.get();
    const b = document.getElementById('offlineQueueBadge');
    if (!b) return;
    if (q.length > 0) {
      b.textContent = `Pending Offline Sync: ${q.length}`;
      b.classList.remove('hidden');
    } else {
      b.classList.add('hidden');
    }
  },
  async flush() {
    const q = this.get();
    if (q.length === 0 || !navigator.onLine) return;
    const remaining = [];
    for (const item of q) {
      try {
        const res = await fetch(item.url, {
          method: item.method,
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: item.body
        });
        if (!res.ok && res.status >= 500) remaining.push(item);
      } catch (_) {
        remaining.push(item);
      }
    }
    localStorage.setItem(this.key, JSON.stringify(remaining));
    this.updateBadge();
    if (q.length > remaining.length) {
      showToast('Offline changes synchronized with hospital server');
    }
  }
};

window.addEventListener('online', () => OfflineQueue.flush());

async function api(url, options = {}) {
  try {
    const res = await fetch(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      credentials: 'same-origin'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  } catch (err) {
    if (!navigator.onLine && options.method && options.method !== 'GET') {
      OfflineQueue.push({ url, method: options.method, body: options.body });
      showToast('Saved offline — will sync automatically when network returns');
      return { queued: true };
    }
    throw err;
  }
}

function redirectByRole(role) {
  if (role === 'patient') window.location.href = '/pages/patient.html';
  else if (role === 'doctor') window.location.href = '/pages/doctor.html';
  else if (role === 'admin') window.location.href = '/pages/admin.html';
}

async function requireSession(expectedRole) {
  try {
    const data = await api('/api/auth/me');
    if (!data.user) {
      window.location.href = '/index.html';
      return null;
    }
    if (expectedRole && data.user.role !== expectedRole) {
      redirectByRole(data.user.role);
      return null;
    }
    const badge = document.getElementById('userBadge');
    if (badge) {
      badge.textContent = `${data.user.name} (${data.user.role.toUpperCase()})`;
    }
    OfflineQueue.updateBadge();
    return data.user;
  } catch (_) {
    window.location.href = '/index.html';
    return null;
  }
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  window.location.href = '/index.html';
}
