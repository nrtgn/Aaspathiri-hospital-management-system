const express = require('express');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const { db, logAudit, runAutomatedBackup, backupDir } = require('../database');
const { authenticate, requireRole, sanitizeUser } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.post('/doctors', (req, res) => {
  const { name, email, password, specialty, schedule, fee, phone, can_view_all_patients } = req.body;
  if (!name || !email || !password || !specialty) return res.status(400).json({ error: 'Missing required fields' });

  const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (exists) return res.status(409).json({ error: 'Email already registered' });

  const id = 'USR-DOC-' + Date.now().toString().slice(-6);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, specialty, schedule, fee, phone, can_view_all_patients, active, version, updated_at)
    VALUES (?, ?, ?, ?, 'doctor', ?, ?, ?, ?, ?, 1, 1, ?)
  `).run(id, name.trim(), email.trim().toLowerCase(), bcrypt.hashSync(password, 12), specialty.trim(), schedule || 'Daily | 09:00 AM - 04:00 PM', Number(fee) || 2500, phone || '', can_view_all_patients ? 1 : 0, now);

  const doc = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  logAudit(req.user, req.ip, 'DOCTOR_CREATED', `Provisioned doctor ${doc.name}`);
  res.status(201).json(sanitizeUser(doc));
});

router.patch('/doctors/:id', (req, res) => {
  const doc = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'doctor'").get(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Doctor not found' });

  const cross = typeof req.body.can_view_all_patients === 'boolean' ? (req.body.can_view_all_patients ? 1 : 0) : doc.can_view_all_patients;
  const active = typeof req.body.active === 'boolean' ? (req.body.active ? 1 : 0) : doc.active;

  db.prepare('UPDATE users SET can_view_all_patients = ?, active = ?, version = version + 1, updated_at = ? WHERE id = ?')
    .run(cross, active, new Date().toISOString(), doc.id);

  logAudit(req.user, req.ip, 'DOCTOR_PERMISSIONS_CHANGED', `Doctor ${doc.name}: CrossAccess=${Boolean(cross)}, Active=${Boolean(active)}`);
  res.json(sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(doc.id)));
});

router.patch('/billing/:type/:id/pay', (req, res) => {
  const { type, id } = req.params;
  const { amount, payment_method } = req.body;
  const table = type === 'lab' ? 'lab_bookings' : 'appointments';
  const totalCol = type === 'lab' ? 'price' : 'fee';

  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
  if (!row) return res.status(404).json({ error: 'Invoice not found' });

  const payAmount = amount ? Number(amount) : (row[totalCol] - row.amount_paid);
  const newPaid = Math.min(row[totalCol], row.amount_paid + payAmount);
  const status = newPaid >= row[totalCol] ? 'Paid' : (newPaid > 0 ? 'Partial' : 'Pending');

  db.prepare(`UPDATE ${table} SET amount_paid = ?, payment_status = ?, payment_method = ?, version = version + 1, updated_at = ? WHERE id = ?`)
    .run(newPaid, status, payment_method || 'Cash', new Date().toISOString(), id);

  logAudit(req.user, req.ip, 'BILLING_PAYMENT', `Recorded LKR ${payAmount} (${status}) for ${id} via ${payment_method || 'Cash'}`);
  res.json({ message: 'Payment updated', payment_status: status, amount_paid: newPaid });
});

router.get('/audit-logs', (req, res) => {
  res.json(db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 250').all());
});

router.get('/backups', (req, res) => {
  const files = fs.readdirSync(backupDir).filter(f => f.endsWith('.sqlite')).sort().reverse();
  res.json(files);
});

router.post('/backups/trigger', (req, res) => {
  runAutomatedBackup();
  logAudit(req.user, req.ip, 'MANUAL_BACKUP_TRIGGERED', 'Administrator created SQLite point-in-time backup');
  res.json({ message: 'Backup snapshot created safely' });
});

module.exports = router;
