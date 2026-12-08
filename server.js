require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const path = require('path');
const { initializeDatabase, runAutomatedBackup } = require('./database');
const authRoutes = require('./routes/authRoutes');
const clinicalRoutes = require('./routes/clinicalRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

initializeDatabase();
runAutomatedBackup();
setInterval(runAutomatedBackup, 6 * 60 * 60 * 1000);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cookieParser());
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', hospital: 'Aaspathiri', location: 'Trinco Road, Batticaloa' });
});

app.use('/api/auth', authRoutes);
app.use('/api', clinicalRoutes);
app.use('/api/admin', adminRoutes);

app.listen(PORT, () => {
  console.log(`Aaspathiri Modular HMS running at http://localhost:${PORT}`);
});
