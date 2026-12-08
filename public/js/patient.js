let currentPatient = null;

document.addEventListener('DOMContentLoaded', async () => {
  currentPatient = await requireSession('patient');
  if (!currentPatient) return;

  document.querySelectorAll('.nav-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadPatientTab(btn.dataset.tab);
    });
  });

  loadPatientTab('history');
});

async function loadPatientTab(tab) {
  const root = document.getElementById('patientContent');
  root.innerHTML = '<div class="card">Loading...</div>';

  try {
    if (tab === 'history') await renderHistory(root);
    else if (tab === 'doctors') await renderDoctors(root);
    else if (tab === 'book') await renderBookAppt(root);
    else if (tab === 'lab') await renderBookLab(root);
  } catch (err) {
    root.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

async function renderHistory(root) {
  const [appts, labs] = await Promise.all([api('/api/appointments'), api('/api/lab-bookings')]);
  root.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card"><span>Consultations</span><h3>${appts.length}</h3></div>
      <div class="stat-card green"><span>Diagnostic Lab Tests</span><h3>${labs.length}</h3></div>
      <div class="stat-card"><span>Blood / Allergies</span><h3>${currentPatient.blood_group}</h3><small>${currentPatient.allergies || 'None'}</small></div>
    </div>
    <div class="card">
      <div class="card-header">
        <h3>Consultations & Live Queue Tokens</h3>
        <button class="btn btn-green btn-sm" onclick="window.print()">Download / Print Medical PDF</button>
      </div>
      <table>
        <thead><tr><th>Token</th><th>Date & Slot</th><th>Doctor</th><th>Diagnosis & Rx</th><th>Billing</th></tr></thead>
        <tbody>
          ${appts.map(a => `
            <tr>
              <td><span class="badge badge-blue">#${a.token_number}</span></td>
              <td>${a.date}<br><small>${a.time_slot}</small></td>
              <td>${a.doctor_name}<br><small>${a.doctor_specialty}</small></td>
              <td>${a.diagnosis ? `<strong>${a.diagnosis}</strong><br><small>${a.prescription}</small>` : `<span class="badge badge-warn">${a.status}</span>`}</td>
              <td>LKR ${a.amount_paid}/${a.fee} <span class="badge ${a.payment_status === 'Paid' ? 'badge-green' : 'badge-warn'}">${a.payment_status}</span></td>
            </tr>
          `).join('') || '<tr><td colspan="5">No appointments recorded.</td></tr>'}
        </tbody>
      </table>
    </div>
    <div class="card">
      <div class="card-header"><h3>Diagnostic Laboratory Reports</h3></div>
      <table>
        <thead><tr><th>ID</th><th>Test</th><th>Date</th><th>Status & Results</th><th>Billing</th></tr></thead>
        <tbody>
          ${labs.map(l => `
            <tr>
              <td><strong>${l.id}</strong></td>
              <td>${l.test_name}</td>
              <td>${l.date}</td>
              <td>${l.result_summary ? `<strong>${l.result_summary}</strong><br><small>${l.report_notes || ''}</small>` : `<span class="badge badge-blue">${l.status}</span>`}</td>
              <td>LKR ${l.amount_paid}/${l.price} <span class="badge ${l.payment_status === 'Paid' ? 'badge-green' : 'badge-warn'}">${l.payment_status}</span></td>
            </tr>
          `).join('') || '<tr><td colspan="5">No diagnostic tests booked.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

async function renderDoctors(root) {
  const docs = await api('/api/doctors');
  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Available Physicians</h3></div>
      <div class="doctor-grid">
        ${docs.filter(d => d.active).map(d => `
          <div class="doctor-card">
            <h4>${d.name}</h4>
            <p style="color:var(--green-700); font-weight:600; font-size:13px;">${d.specialty}</p>
            <p style="font-size:12.5px; margin:6px 0;">${d.schedule}</p>
            <p style="font-size:13px; font-weight:600;">Fee: LKR ${d.fee}</p>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

async function renderBookAppt(root) {
  const docs = (await api('/api/doctors')).filter(d => d.active);
  const today = new Date().toISOString().split('T')[0];
  root.innerHTML = `
    <div class="card" style="max-width:600px;">
      <div class="card-header"><h3>Book Doctor Appointment</h3></div>
      <form id="bookApptForm">
        <div class="form-group">
          <label>Physician</label>
          <select id="bDoc" required>
            ${docs.map(d => `<option value="${d.id}">${d.name} — ${d.specialty} (LKR ${d.fee})</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="form-group"><label>Date</label><input type="date" id="bDate" value="${today}" min="${today}" required /></div>
          <div class="form-group"><label>Time Slot</label><select id="bSlot" required></select></div>
        </div>
        <div class="form-group"><label>Reason / Symptoms</label><textarea id="bReason" rows="3" required></textarea></div>
        <button type="submit" class="btn btn-green">Confirm Booking</button>
      </form>
    </div>
  `;

  const refreshSlots = async () => {
    const docId = document.getElementById('bDoc').value;
    const date = document.getElementById('bDate').value;
    const booked = await api(`/api/appointments/booked-slots?doctor_id=${docId}&date=${date}`);
    document.getElementById('bSlot').innerHTML = TIME_SLOTS.map(s => {
      const taken = booked.includes(s);
      return `<option value="${s}" ${taken ? 'disabled' : ''}>${s} ${taken ? '(Booked)' : ''}</option>`;
    }).join('');
  };

  document.getElementById('bDoc').addEventListener('change', refreshSlots);
  document.getElementById('bDate').addEventListener('change', refreshSlots);
  await refreshSlots();

  document.getElementById('bookApptForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctor_id: document.getElementById('bDoc').value,
          date: document.getElementById('bDate').value,
          time_slot: document.getElementById('bSlot').value,
          reason: document.getElementById('bReason').value
        })
      });
      showToast(res.tokenNumber ? `Booked! Queue Token #${res.tokenNumber}` : 'Appointment queued');
      document.querySelector('[data-tab="history"]').click();
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function renderBookLab(root) {
  const tests = await api('/api/lab-tests');
  const today = new Date().toISOString().split('T')[0];
  root.innerHTML = `
    <div class="card" style="max-width:600px;">
      <div class="card-header"><h3>Book Diagnostic Test</h3></div>
      <form id="bookLabForm">
        <div class="form-group">
          <label>Select Diagnostic Test</label>
          <select id="lTest">${tests.map(t => `<option value="${t.id}">${t.name} — LKR ${t.price} (${t.turnaround})</option>`).join('')}</select>
        </div>
        <div class="grid-2">
          <div class="form-group"><label>Date</label><input type="date" id="lDate" value="${today}" min="${today}" required /></div>
          <div class="form-group"><label>Time Slot</label><select id="lSlot">${TIME_SLOTS.map(s => `<option>${s}</option>`).join('')}</select></div>
        </div>
        <button type="submit" class="btn btn-primary">Schedule Diagnostic Test</button>
      </form>
    </div>
  `;

  document.getElementById('bookLabForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/lab-bookings', {
        method: 'POST',
        body: JSON.stringify({
          test_id: document.getElementById('lTest').value,
          date: document.getElementById('lDate').value,
          time_slot: document.getElementById('lSlot').value
        })
      });
      showToast('Diagnostic test scheduled');
      document.querySelector('[data-tab="history"]').click();
    } catch (err) {
      showToast(err.message);
    }
  });
}
