document.addEventListener('DOMContentLoaded', async () => {
  const admin = await requireSession('admin');
  if (!admin) return;

  document.querySelectorAll('.nav-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadAdminTab(btn.dataset.tab);
    });
  });

  loadAdminTab('triage');
});

async function loadAdminTab(tab) {
  const root = document.getElementById('adminContent');
  root.innerHTML = '<div class="card">Loading...</div>';

  try {
    if (tab === 'triage') await renderTriage(root);
    else if (tab === 'doctors') await renderDoctors(root);
    else if (tab === 'lab-pharmacy') await renderLabPharmacy(root);
    else if (tab === 'billing') await renderBilling(root);
    else if (tab === 'backups') await renderBackups(root);
  } catch (err) {
    root.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

async function renderTriage(root) {
  const [patients, docs, appts] = await Promise.all([
    api('/api/patients'),
    api('/api/doctors'),
    api('/api/appointments')
  ]);
  const today = new Date().toISOString().split('T')[0];

  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Walk-In & Emergency Triage Registration</h3></div>
      <form id="triageForm">
        <div class="grid-2">
          <div class="form-group">
            <label>Patient</label>
            <select id="tPat">${patients.map(p => `<option value="${p.id}">${p.name} (${p.phone})</option>`).join('')}</select>
          </div>
          <div class="form-group">
            <label>Assign Doctor</label>
            <select id="tDoc">${docs.filter(d => d.active).map(d => `<option value="${d.id}">${d.name} — ${d.specialty}</option>`).join('')}</select>
          </div>
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label>Triage Priority</label>
            <select id="tPrio">
              <option value="Normal">Normal</option>
              <option value="Urgent">Urgent</option>
              <option value="Emergency">Emergency (Immediate Override)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Time Slot (Ignored for Emergency)</label>
            <select id="tSlot">${TIME_SLOTS.map(s => `<option>${s}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-group"><label>Chief Complaint</label><input type="text" id="tReason" required /></div>
        <button type="submit" class="btn btn-primary">Assign Queue Token</button>
      </form>
    </div>
    <div class="card">
      <div class="card-header"><h3>Active Hospital Queue (${today})</h3></div>
      <table>
        <thead><tr><th>Token</th><th>Priority</th><th>Patient</th><th>Doctor</th><th>Slot</th><th>Status</th></tr></thead>
        <tbody>
          ${appts.map(a => `
            <tr>
              <td><strong>#${a.token_number}</strong></td>
              <td><span class="badge ${a.priority === 'Emergency' ? 'badge-danger' : (a.priority === 'Urgent' ? 'badge-warn' : 'badge-blue')}">${a.priority}</span></td>
              <td>${a.patient_name}</td>
              <td>${a.doctor_name}</td>
              <td>${a.date} (${a.time_slot})</td>
              <td>${a.status}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('triageForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: document.getElementById('tPat').value,
          doctor_id: document.getElementById('tDoc').value,
          date: today,
          time_slot: document.getElementById('tSlot').value,
          priority: document.getElementById('tPrio').value,
          reason: document.getElementById('tReason').value
        })
      });
      showToast(`Assigned Queue Token #${res.tokenNumber}`);
      loadAdminTab('triage');
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function renderDoctors(root) {
  const docs = await api('/api/doctors');
  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Create Doctor Account</h3></div>
      <form id="createDocForm">
        <div class="grid-2">
          <div class="form-group"><label>Name</label><input type="text" id="dName" required /></div>
          <div class="form-group"><label>Specialty</label><input type="text" id="dSpec" required /></div>
        </div>
        <div class="grid-2">
          <div class="form-group"><label>Email</label><input type="email" id="dEmail" required /></div>
          <div class="form-group"><label>Initial Password</label><input type="password" id="dPass" minlength="6" required /></div>
        </div>
        <div class="grid-2">
          <div class="form-group"><label>Schedule</label><input type="text" id="dSched" value="Mon - Fri | 09:00 AM - 04:00 PM" /></div>
          <div class="form-group"><label>Fee (LKR)</label><input type="number" id="dFee" value="2500" /></div>
        </div>
        <div class="form-group"><label><input type="checkbox" id="dCross" style="width:auto;" /> Grant Special Cross-Patient Access</label></div>
        <button type="submit" class="btn btn-primary">Create Doctor</button>
      </form>
    </div>
    <div class="card">
      <div class="card-header"><h3>Doctors Directory & Permissions</h3></div>
      <table>
        <thead><tr><th>Doctor</th><th>Specialty</th><th>Cross-Patient Access</th><th>Account Status</th></tr></thead>
        <tbody>
          ${docs.map(d => `
            <tr>
              <td><strong>${d.name}</strong><br><small>${d.email}</small></td>
              <td>${d.specialty}</td>
              <td><button class="btn btn-sm ${d.can_view_all_patients ? 'btn-green' : 'btn-outline'}" onclick="toggleDoc('${d.id}', ${!d.can_view_all_patients})">${d.can_view_all_patients ? 'Enabled' : 'Restricted'}</button></td>
              <td><span class="badge ${d.active ? 'badge-green' : 'badge-danger'}">${d.active ? 'Active' : 'Inactive'}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('createDocForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/doctors', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('dName').value,
          specialty: document.getElementById('dSpec').value,
          email: document.getElementById('dEmail').value,
          password: document.getElementById('dPass').value,
          schedule: document.getElementById('dSched').value,
          fee: document.getElementById('dFee').value,
          can_view_all_patients: document.getElementById('dCross').checked
        })
      });
      showToast('Doctor created');
      loadAdminTab('doctors');
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function toggleDoc(id, val) {
  await api(`/api/admin/doctors/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ can_view_all_patients: val })
  });
  showToast('Access updated');
  loadAdminTab('doctors');
}

async function renderLabPharmacy(root) {
  const [labs, meds, patients] = await Promise.all([
    api('/api/lab-bookings'),
    api('/api/pharmacy/inventory'),
    api('/api/patients')
  ]);

  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Diagnostic Lab Results Entry</h3></div>
      <table>
        <thead><tr><th>ID</th><th>Patient</th><th>Test</th><th>Status</th><th>Publish Result</th></tr></thead>
        <tbody>
          ${labs.map(l => `
            <tr>
              <td><strong>${l.id}</strong></td>
              <td>${l.patient_name}</td>
              <td>${l.test_name}</td>
              <td><span class="badge ${l.status === 'Completed' ? 'badge-green' : 'badge-warn'}">${l.status}</span></td>
              <td>
                <div style="display:flex; gap:6px;">
                  <input type="text" id="res-${l.id}" value="${l.result_summary || ''}" placeholder="Enter lab findings" />
                  <button class="btn btn-green btn-sm" onclick="publishLab('${l.id}')">Publish</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    <div class="card">
      <div class="card-header"><h3>Pharmacy Dispensing & Live Stock</h3></div>
      <form id="dispenseForm" style="margin-bottom:16px;">
        <div class="grid-2">
          <div class="form-group"><label>Patient</label><select id="pPat">${patients.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select></div>
          <div class="form-group"><label>Medication</label><select id="pMed">${meds.map(m => `<option value="${m.id}">${m.name} (Stock: ${m.stock_qty} | LKR ${m.unit_price})</option>`).join('')}</select></div>
        </div>
        <div class="form-group" style="max-width:200px;"><label>Quantity (Packs/Units)</label><input type="number" id="pQty" value="1" min="1" required /></div>
        <button type="submit" class="btn btn-primary">Dispense & Deduct Stock</button>
      </form>
      <table>
        <thead><tr><th>Code</th><th>Brand Name</th><th>Generic</th><th>Stock</th><th>Unit Price</th><th>Expiry</th></tr></thead>
        <tbody>
          ${meds.map(m => `
            <tr>
              <td>${m.id}</td><td><strong>${m.name}</strong></td><td>${m.generic_name}</td>
              <td><span class="badge ${m.stock_qty < 50 ? 'badge-danger' : 'badge-green'}">${m.stock_qty}</span></td>
              <td>LKR ${m.unit_price}</td><td>${m.expiry_date}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('dispenseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/pharmacy/dispense', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: document.getElementById('pPat').value,
          medicine_id: document.getElementById('pMed').value,
          quantity: document.getElementById('pQty').value
        })
      });
      showToast(`Dispensed ${res.medicine} — Total LKR ${res.total}`);
      loadAdminTab('lab-pharmacy');
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function publishLab(id) {
  const val = document.getElementById('res-' + id).value;
  await api(`/api/lab-bookings/${id}/result`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Completed', result_summary: val })
  });
  showToast('Lab report published');
  loadAdminTab('lab-pharmacy');
}

async function renderBilling(root) {
  const appts = await api('/api/appointments');
  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Consultation Billing (Supports Partial & Split Payments)</h3></div>
      <table>
        <thead><tr><th>ID</th><th>Patient</th><th>Paid / Total</th><th>Status</th><th>Record Payment</th></tr></thead>
        <tbody>
          ${appts.map(a => `
            <tr>
              <td><strong>${a.id}</strong></td>
              <td>${a.patient_name}</td>
              <td>LKR ${a.amount_paid} / ${a.fee}</td>
              <td><span class="badge ${a.payment_status === 'Paid' ? 'badge-green' : 'badge-warn'}">${a.payment_status}</span></td>
              <td>
                ${a.payment_status !== 'Paid' ? `
                  <div style="display:flex; gap:6px;">
                    <input type="number" id="pay-${a.id}" value="${a.fee - a.amount_paid}" style="width:110px;" />
                    <button class="btn btn-green btn-sm" onclick="recordPay('appointment', '${a.id}')">Pay</button>
                  </div>
                ` : 'Settled'}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function recordPay(type, id) {
  const amount = document.getElementById('pay-' + id).value;
  await api(`/api/admin/billing/${type}/${id}/pay`, {
    method: 'PATCH',
    body: JSON.stringify({ amount, payment_method: 'Cash' })
  });
  showToast('Payment recorded');
  loadAdminTab('billing');
}

async function renderBackups(root) {
  const [backups, logs] = await Promise.all([
    api('/api/admin/backups'),
    api('/api/admin/audit-logs')
  ]);

  root.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3>Automated Point-in-Time SQLite Backups</h3>
        <button class="btn btn-primary btn-sm" onclick="triggerBackup()">Create Backup Now</button>
      </div>
      <ul>${backups.map(b => `<li style="font-size:13px; margin-left:18px;">${b}</li>`).join('')}</ul>
    </div>
    <div class="card">
      <div class="card-header"><h3>Security & Clinical Audit Log</h3></div>
      <table>
        <thead><tr><th>Time</th><th>User</th><th>IP</th><th>Action</th><th>Details</th></tr></thead>
        <tbody>
          ${logs.map(l => `
            <tr>
              <td><small>${new Date(l.timestamp).toLocaleString()}</small></td>
              <td>${l.actor_name} (${l.actor_role})</td>
              <td><small>${l.ip_address}</small></td>
              <td><strong>${l.action}</strong></td>
              <td>${l.details}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function triggerBackup() {
  await api('/api/admin/backups/trigger', { method: 'POST' });
  showToast('SQLite backup created');
  loadAdminTab('backups');
}
