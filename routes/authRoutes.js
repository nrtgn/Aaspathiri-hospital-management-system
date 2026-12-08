const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { db, logAudit } = require('../database');
const { setAuthCookie, authenticate, sanitizeUser } = require('../middleware/auth');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.post('/login', authLimiter, (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (!user || !user.active || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  setAuthCookie(res, user);
  logAudit(user, req.ip, 'LOGIN_SUCCESS', 'Authenticated via HttpOnly secure session');
  res.json({ user: sanitizeUser(user) });
});

router.post('/logout', (req, res) => {
  res.clearCookie('aaspathiri_session');
  res.json({ message: 'Signed out' });
});

router.post('/register', authLimiter, (req, res) => {
  const { name, email, password, phone, dob, blood_group, allergies, address } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email, and password required' });

  const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (exists) return res.status(409).json({ error: 'Email is already registered' });

  const id = 'USR-PAT-' + Date.now().toString().slice(-6);
  const now = new Date().toISOString();
  const hash = bcrypt.hashSync(password, 12);

  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, dob, blood_group, allergies, address, can_view_all_patients, active, version, updated_at)
    VALUES (?, ?, ?, ?, 'patient', ?, ?, ?, ?, ?, 0, 1, 1, ?)
  `).run(id, name.trim(), email.trim().toLowerCase(), hash, phone || '', dob || '', blood_group || 'O+', allergies || 'None known', address || 'Batticaloa', now);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  setAuthCookie(res, user);
  logAudit(user, req.ip, 'PATIENT_REGISTERED', `Self-registered patient: ${user.name}`);
  res.status(201).json({ user: sanitizeUser(user) });
});

router.post('/change-password', authenticate, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  if (!bcrypt.compareSync(currentPassword, req.user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  const hash = bcrypt.hashSync(newPassword, 12);
  db.prepare('UPDATE users SET password_hash = ?, version = version + 1, updated_at = ? WHERE id = ?')
    .run(hash, new Date().toISOString(), req.user.id);
  logAudit(req.user, req.ip, 'PASSWORD_UPDATED', 'Changed account password');
  res.json({ message: 'Password updated successfully' });
});

module.exports = router;
