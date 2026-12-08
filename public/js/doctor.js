let currentDoctor = null;
let cachedAppts = [];

document.addEventListener('DOMContentLoaded', async () => {
  currentDoctor = await requireSession('doctor');
  if (!currentDoctor) return;

  if (currentDoctor.can_view_all_patients) {
    document.getElementById('tabAllPatients').classList.remove('hidden');
  }

  document.querySelectorAll('.nav-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadDoctorTab(btn.dataset.tab);
    });
  });

  document.getElementById('closeModalBtn').addEventListener('click', () => {
    document.getElementById('clinicalModal').classList.add('hidden');
  });

  document.getElementById('clinicalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editApptId').value;
    try {
      await api(`/api/appointments/${id}/clinical`, {
        method: 'PATCH',
        body: JSON.stringify({
          expected_version: document.getElementById('editApptVersion').value,
          status: document.getElementById('editApptStatus').value,
          diagnosis: document.getElementById('editDiagnosis').value,
          prescription: document.getElementById('editPrescription').value,
          notes: document.getElementById('editNotes').value
        })
      });
      document.getElementById('clinicalModal').classList.add('hidden');
      showToast('Consultation saved');
      loadDoctorTab('queue');
    } catch (err) {
      showToast(err.message);
    }
  });

  loadDoctorTab('queue');
});

async function loadDoctorTab(tab) {
  const root = document.getElementById('doctorContent');
  root.innerHTML = '<div class="card">Loading...</div>';

  try {
    if (tab === 'queue') await renderQueue(root);
    else if (tab === 'patients') await renderPatients(root, false);
    else if (tab === 'all-patients') await renderPatients(root, true);
    else if (tab === 'password') renderPassword(root);
  } catch (err) {
    root.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

async function renderQueue(root) {
  cachedAppts = await api('/api/appointments');
  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Live Consultation Queue</h3></div>
      <table>
        <thead><tr><th>Token / Priority</th><th>Patient & Allergies</th><th>Slot</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          ${cachedAppts.map(a => `
            <tr>
              <td>
                <strong>#${a.token_number}</strong>
                <span class="badge ${a.priority === 'Emergency' ? 'badge-danger' : (a.priority === 'Urgent' ? 'badge-warn' : 'badge-blue')}">${a.priority}</span>
              </td>
              <td>
                <strong>${a.patient_name}</strong> (${a.patient_blood_group})<br>
                <small style="color:var(--danger);">Allergies: ${a.patient_allergies || 'None'}</small>
              </td>
              <td>${a.date}<br><small>${a.time_slot}</small></td>
              <td>${a.reason}</td>
              <td><span class="badge ${a.status === 'Completed' ? 'badge-green' : 'badge-warn'}">${a.status}</span></td>
              <td><button class="btn btn-primary btn-sm" onclick="openClinical('${a.id}')">Consult</button></td>
            </tr>
          `).join('') || '<tr><td colspan="6">No patients in queue.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

function openClinical(id) {
  const a = cachedAppts.find(x => x.id === id);
  if (!a) return;
  document.getElementById('editApptId').value = a.id;
  document.getElementById('editApptVersion').value = a.version;
  document.getElementById('editApptStatus').value = a.status;
  document.getElementById('editDiagnosis').value = a.diagnosis || '';
  document.getElementById('editPrescription').value = a.prescription || '';
  document.getElementById('editNotes').value = a.notes || '';

  const alertBox = document.getElementById('modalAllergyAlert');
  if (a.patient_allergies && a.patient_allergies !== 'None' && a.patient_allergies !== 'None known') {
    alertBox.textContent = `ALLERGY WARNING: ${a.patient_allergies}`;
    alertBox.classList.remove('hidden');
  } else {
    alertBox.classList.add('hidden');
  }
  document.getElementById('clinicalModal').classList.remove('hidden');
}

async function renderPatients(root, all) {
  const [patients, appts] = await Promise.all([
    api('/api/patients'),
    api(all ? '/api/appointments?scope=all' : '/api/appointments')
  ]);
  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>${all ? 'Hospital-Wide Patient Records' : 'My Assigned Patients'}</h3></div>
      <table>
        <thead><tr><th>ID</th><th>Patient</th><th>Blood & Allergies</th><th>Phone</th><th>History</th></tr></thead>
        <tbody>
          ${patients.map(p => {
            const hist = appts.filter(a => a.patient_id === p.id);
            return `
              <tr>
                <td><strong>${p.id}</strong></td>
                <td>${p.name}<br><small>${p.address || ''}</small></td>
                <td><span class="badge badge-blue">${p.blood_group}</span><br><small style="color:var(--danger);">${p.allergies || 'None'}</small></td>
                <td>${p.phone}</td>
                <td>${hist.map(h => `<div>${h.date}: ${h.diagnosis || h.reason}</div>`).join('') || 'No visits'}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderPassword(root) {
  root.innerHTML = `
    <div class="card" style="max-width:440px;">
      <div class="card-header"><h3>Change Physician Password</h3></div>
      <form id="pwdForm">
        <div class="form-group"><label>Current Password</label><input type="password" id="cPwd" required /></div>
        <div class="form-group"><label>New Password</label><input type="password" id="nPwd" minlength="6" required /></div>
        <button type="submit" class="btn btn-green">Update Password</button>
      </form>
    </div>
  `;

  document.getElementById('pwdForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: document.getElementById('cPwd').value,
          newPassword: document.getElementById('nPwd').value
        })
      });
      e.target.reset();
      showToast('Password updated');
    } catch (err) {
      showToast(err.message);
    }
  });
}
