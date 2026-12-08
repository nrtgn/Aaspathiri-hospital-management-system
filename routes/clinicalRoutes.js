const express = require('express');
const { db, logAudit } = require('../database');
const { authenticate, requireRole, sanitizeUser } = require('../middleware/auth');

const router = express.Router();

router.get('/doctors', authenticate, (req, res) => {
  const docs = db.prepare("SELECT * FROM users WHERE role = 'doctor' ORDER BY name ASC").all();
  res.json(docs.map(sanitizeUser));
});

router.get('/patients', authenticate, (req, res) => {
  if (req.user.role === 'patient') return res.json([sanitizeUser(req.user)]);
  if (req.user.role === 'admin' || req.user.can_view_all_patients) {
    if (req.user.role === 'doctor') logAudit(req.user, req.ip, 'CROSS_PATIENT_ACCESS', 'Viewed hospital-wide patient directory');
    return res.json(db.prepare("SELECT * FROM users WHERE role = 'patient' ORDER BY name ASC").all().map(sanitizeUser));
  }
  const assigned = db.prepare(`
    SELECT DISTINCT u.* FROM users u
    JOIN appointments a ON a.patient_id = u.id
    WHERE u.role = 'patient' AND a.doctor_id = ?
  `).all(req.user.id);
  res.json(assigned.map(sanitizeUser));
});

router.get('/appointments/booked-slots', authenticate, (req, res) => {
  const { doctor_id, date } = req.query;
  const rows = db.prepare("SELECT time_slot FROM appointments WHERE doctor_id = ? AND date = ? AND status != 'Cancelled' AND priority != 'Emergency'").all(doctor_id, date);
  res.json(rows.map(r => r.time_slot));
});

router.get('/appointments', authenticate, (req, res) => {
  const base = `
    SELECT a.*, p.name AS patient_name, p.phone AS patient_phone, p.blood_group AS patient_blood_group,
           p.allergies AS patient_allergies, p.dob AS patient_dob,
           d.name AS doctor_name, d.specialty AS doctor_specialty
    FROM appointments a
    JOIN users p ON a.patient_id = p.id
    JOIN users d ON a.doctor_id = d.id
  `;
  const order = " ORDER BY a.date DESC, CASE a.priority WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2 ELSE 3 END, a.token_number ASC";

  if (req.user.role === 'patient') {
    return res.json(db.prepare(base + ' WHERE a.patient_id = ?' + order).all(req.user.id));
  }
  if (req.user.role === 'doctor') {
    if (req.query.scope === 'all' && req.user.can_view_all_patients) {
      return res.json(db.prepare(base + order).all());
    }
    return res.json(db.prepare(base + ' WHERE a.doctor_id = ?' + order).all(req.user.id));
  }
  res.json(db.prepare(base + order).all());
});

router.post('/appointments', authenticate, (req, res) => {
  const { doctor_id, date, time_slot, reason, priority, patient_id } = req.body;
  const targetPatientId = req.user.role === 'patient' ? req.user.id : patient_id;
  const apptPriority = (req.user.role !== 'patient' && ['Normal', 'Urgent', 'Emergency'].includes(priority)) ? priority : 'Normal';

  const doctor = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'doctor' AND active = 1").get(doctor_id);
  if (!doctor) return res.status(404).json({ error: 'Physician unavailable' });

  const createTx = db.transaction(() => {
    if (apptPriority !== 'Emergency') {
      const conflict = db.prepare("SELECT id FROM appointments WHERE doctor_id = ? AND date = ? AND time_slot = ? AND status != 'Cancelled' AND priority != 'Emergency'").get(doctor_id, date, time_slot);
      if (conflict) throw new Error(`Slot ${time_slot} on ${date} is already booked.`);
    }

    const maxToken = db.prepare('SELECT COALESCE(MAX(token_number), 0) as m FROM appointments WHERE doctor_id = ? AND date = ?').get(doctor_id, date).m;
    const tokenNumber = maxToken + 1;
    const id = 'APT-' + Date.now().toString().slice(-6);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO appointments (id, token_number, patient_id, doctor_id, date, time_slot, priority, reason, status, fee, amount_paid, payment_status, version, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Waiting', ?, 0, 'Pending', 1, ?)
    `).run(id, tokenNumber, targetPatientId, doctor_id, date, apptPriority === 'Emergency' ? 'EMERGENCY-IMMEDIATE' : time_slot, apptPriority, reason || 'Consultation', doctor.fee || 2500, now);

    return { id, tokenNumber };
  });

  try {
    const result = createTx();
    logAudit(req.user, req.ip, 'APPOINTMENT_CREATED', `Appointment ${result.id} (Token #${result.tokenNumber}, Priority: ${apptPriority})`);
    res.status(201).json(result);
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

router.patch('/appointments/:id/clinical', authenticate, requireRole('doctor', 'admin'), (req, res) => {
  const { status, diagnosis, prescription, notes, expected_version } = req.body;
  const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found' });

  if (expected_version && appt.version !== Number(expected_version)) {
    return res.status(409).json({ error: 'Conflict detected: Another user updated this record. Please refresh.' });
  }

  db.prepare(`
    UPDATE appointments
    SET status = ?, diagnosis = ?, prescription = ?, notes = ?, version = version + 1, updated_at = ?
    WHERE id = ?
  `).run(status || appt.status, diagnosis ?? appt.diagnosis, prescription ?? appt.prescription, notes ?? appt.notes, new Date().toISOString(), appt.id);

  logAudit(req.user, req.ip, 'CLINICAL_UPDATED', `Updated clinical notes for ${appt.id}`);
  res.json({ message: 'Clinical record saved' });
});

router.get('/lab-tests', authenticate, (req, res) => {
  res.json(db.prepare('SELECT * FROM lab_tests WHERE active = 1').all());
});

router.get('/lab-bookings', authenticate, (req, res) => {
  const q = `
    SELECT lb.*, lt.name AS test_name, lt.category AS test_category, lt.turnaround, p.name AS patient_name
    FROM lab_bookings lb
    JOIN lab_tests lt ON lb.test_id = lt.id
    JOIN users p ON lb.patient_id = p.id
  `;
  if (req.user.role === 'patient') return res.json(db.prepare(q + ' WHERE lb.patient_id = ? ORDER BY lb.date DESC').all(req.user.id));
  res.json(db.prepare(q + ' ORDER BY lb.date DESC').all());
});

router.post('/lab-bookings', authenticate, (req, res) => {
  const { test_id, date, time_slot, patient_id } = req.body;
  const targetPatient = req.user.role === 'patient' ? req.user.id : patient_id;
  const test = db.prepare('SELECT * FROM lab_tests WHERE id = ?').get(test_id);
  if (!test) return res.status(404).json({ error: 'Lab test not found' });

  const id = 'LBK-' + Date.now().toString().slice(-6);
  db.prepare(`
    INSERT INTO lab_bookings (id, patient_id, test_id, date, time_slot, status, price, amount_paid, payment_status, version, updated_at)
    VALUES (?, ?, ?, ?, ?, 'Pending Sample', ?, 0, 'Pending', 1, ?)
  `).run(id, targetPatient, test.id, date, time_slot, test.price, new Date().toISOString());

  logAudit(req.user, req.ip, 'LAB_BOOKED', `Booked ${test.name} (${id})`);
  res.status(201).json({ id });
});

router.patch('/lab-bookings/:id/result', authenticate, requireRole('admin', 'doctor'), (req, res) => {
  const { status, result_summary, report_notes } = req.body;
  db.prepare(`
    UPDATE lab_bookings
    SET status = ?, result_summary = ?, report_notes = ?, version = version + 1, updated_at = ?
    WHERE id = ?
  `).run(status || 'Completed', result_summary || '', report_notes || '', new Date().toISOString(), req.params.id);

  logAudit(req.user, req.ip, 'LAB_RESULT_PUBLISHED', `Published lab report for ${req.params.id}`);
  res.json({ message: 'Lab result published' });
});

router.get('/pharmacy/inventory', authenticate, (req, res) => {
  res.json(db.prepare('SELECT * FROM pharmacy_inventory ORDER BY name ASC').all());
});

router.post('/pharmacy/dispense', authenticate, requireRole('admin', 'doctor'), (req, res) => {
  const { patient_id, appointment_id, medicine_id, quantity } = req.body;
  const qty = Number(quantity);
  if (!patient_id || !medicine_id || qty <= 0) return res.status(400).json({ error: 'Valid patient, medicine, and quantity required' });

  const dispenseTx = db.transaction(() => {
    const med = db.prepare('SELECT * FROM pharmacy_inventory WHERE id = ?').get(medicine_id);
    if (!med) throw new Error('Medicine not found');
    if (med.stock_qty < qty) throw new Error(`Insufficient stock for ${med.name} (Available: ${med.stock_qty})`);

    const total = med.unit_price * qty;
    db.prepare('UPDATE pharmacy_inventory SET stock_qty = stock_qty - ?, updated_at = ? WHERE id = ?')
      .run(qty, new Date().toISOString(), med.id);

    const id = 'PHM-' + Date.now().toString().slice(-6);
    db.prepare(`
      INSERT INTO pharmacy_dispenses (id, patient_id, appointment_id, items_json, total_amount, payment_status, dispensed_by, created_at)
      VALUES (?, ?, ?, ?, ?, 'Paid', ?, ?)
    `).run(id, patient_id, appointment_id || null, JSON.stringify([{ name: med.name, qty, unit_price: med.unit_price }]), total, req.user.name, new Date().toISOString());

    return { id, total, medicine: med.name };
  });

  try {
    const resData = dispenseTx();
    logAudit(req.user, req.ip, 'PHARMACY_DISPENSED', `Dispensed ${qty}x ${resData.medicine} (LKR ${resData.total})`);
    res.status(201).json(resData);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
