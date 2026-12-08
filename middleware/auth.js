const jwt = require('jsonwebtoken');
const { db } = require('../database');

const JWT_SECRET = process.env.JWT_SECRET || 'aaspathiri_batticaloa_prod_secret_2026';
const IS_PROD = process.env.NODE_ENV === 'production';

function setAuthCookie(res, user) {
  const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '12h' });
  res.cookie('aaspathiri_session', token, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'strict',
    maxAge: 12 * 60 * 60 * 1000
  });
}

function authenticate(req, res, next) {
  const token = req.cookies?.aaspathiri_session;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  jwt.verify(token, JWT_SECRET, (err, payload) => {
    if (err) return res.status(403).json({ error: 'Session expired. Please sign in again.' });
    const user = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(payload.id);
    if (!user) return res.status(403).json({ error: 'Account inactive or not found' });
    req.user = user;
    next();
  });
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied for your role' });
    }
    next();
  };
}

function sanitizeUser(u) {
  if (!u) return null;
  const { password_hash, ...safe } = u;
  return { ...safe, can_view_all_patients: Boolean(u.can_view_all_patients), active: Boolean(u.active) };
}

module.exports = { setAuthCookie, authenticate, requireRole, sanitizeUser };
