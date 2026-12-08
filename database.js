const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'aaspathiri_prod.sqlite');
const backupDir = process.env.BACKUP_DIR || path.join(__dirname, 'backups');
fs.mkdirSync(backupDir, { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('synchronous = FULL');

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'doctor', 'patient')),
      specialty TEXT,
      schedule TEXT,
      fee REAL DEFAULT 0,
      phone TEXT,
      dob TEXT,
      blood_group TEXT,
      allergies TEXT DEFAULT 'None known',
      address TEXT,
      can_view_all_patients INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      version INTEGER DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      token_number INTEGER,
      patient_id TEXT NOT NULL,
      doctor_id TEXT NOT NULL,
      date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK(priority IN ('Normal', 'Urgent', 'Emergency')),
      reason TEXT,
      status TEXT NOT NULL DEFAULT 'Waiting' CHECK(status IN ('Waiting', 'In-Consultation', 'Completed', 'Cancelled')),
      diagnosis TEXT DEFAULT '',
      prescription TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      fee REAL DEFAULT 0,
      amount_paid REAL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK(payment_status IN ('Pending', 'Partial', 'Paid')),
      payment_method TEXT DEFAULT '',
      version INTEGER DEFAULT 1,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (patient_id) REFERENCES users(id),
      FOREIGN KEY (doctor_id) REFERENCES users(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_doctor_slot
    ON appointments(doctor_id, date, time_slot)
    WHERE status != 'Cancelled' AND priority != 'Emergency';

    CREATE TABLE IF NOT EXISTS lab_tests (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      turnaround TEXT NOT NULL,
      active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS lab_bookings (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      test_id TEXT NOT NULL,
      date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending Sample' CHECK(status IN ('Pending Sample', 'Processing', 'Completed', 'Cancelled')),
      result_summary TEXT DEFAULT '',
      report_notes TEXT DEFAULT '',
      price REAL DEFAULT 0,
      amount_paid REAL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK(payment_status IN ('Pending', 'Partial', 'Paid')),
      payment_method TEXT DEFAULT '',
      version INTEGER DEFAULT 1,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (patient_id) REFERENCES users(id),
      FOREIGN KEY (test_id) REFERENCES lab_tests(id)
    );

    CREATE TABLE IF NOT EXISTS pharmacy_inventory (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      generic_name TEXT NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      unit_price REAL NOT NULL DEFAULT 0,
      expiry_date TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pharmacy_dispenses (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      appointment_id TEXT,
      items_json TEXT NOT NULL,
      total_amount REAL NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'Paid',
      dispensed_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (patient_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      actor_id TEXT,
      actor_name TEXT,
      actor_role TEXT,
      ip_address TEXT,
      action TEXT NOT NULL,
      details TEXT
    );
  `);

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    const now = new Date().toISOString();
    const today = now.split('T')[0];
    const adminHash = bcrypt.hashSync('admin123', 12);
    const doctorHash = bcrypt.hashSync('doctor123', 12);
    const patientHash = bcrypt.hashSync('patient123', 12);

    const insertUser = db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, specialty, schedule, fee, phone, dob, blood_group, allergies, address, can_view_all_patients, active, version, updated_at)
      VALUES (@id, @name, @email, @password_hash, @role, @specialty, @schedule, @fee, @phone, @dob, @blood_group, @allergies, @address, @can_view_all_patients, @active, 1, @updated_at)
    `);

    const seedUsers = [
      { id: 'USR-ADM-01', name: 'Sivakumar Thangavel', email: 'admin@aaspathiri.com', password_hash: adminHash, role: 'admin', specialty: 'Hospital Administration', schedule: 'Mon - Sat | 08:00 AM - 06:00 PM', fee: 0, phone: '+94 65 222 4810', dob: '1980-05-14', blood_group: 'O+', allergies: 'None', address: 'Trinco Road, Batticaloa', can_view_all_patients: 1, active: 1, updated_at: now },
      { id: 'USR-DOC-01', name: 'Dr. Arulanantham Kugathasan', email: 'dr.kugathasan@aaspathiri.com', password_hash: doctorHash, role: 'doctor', specialty: 'Consultant Cardiologist', schedule: 'Mon, Wed, Fri | 09:00 AM - 01:00 PM', fee: 3500, phone: '+94 77 341 8820', dob: '1978-08-22', blood_group: 'A+', allergies: 'None', address: 'Bar Road, Batticaloa', can_view_all_patients: 0, active: 1, updated_at: now },
      { id: 'USR-DOC-02', name: 'Dr. Kayalvizhi Senthilnathan', email: 'dr.kayalvizhi@aaspathiri.com', password_hash: doctorHash, role: 'doctor', specialty: 'Senior General Physician', schedule: 'Daily | 08:30 AM - 04:30 PM', fee: 2200, phone: '+94 77 612 9045', dob: '1984-03-11', blood_group: 'B+', allergies: 'None', address: 'Kallady, Batticaloa', can_view_all_patients: 1, active: 1, updated_at: now },
      { id: 'USR-DOC-03', name: 'Dr. Mayuranathan Selvarajah', email: 'dr.mayuranathan@aaspathiri.com', password_hash: doctorHash, role: 'doctor', specialty: 'Pediatric & Emergency Specialist', schedule: 'Daily | 10:00 AM - 05:00 PM', fee: 2800, phone: '+94 71 804 3319', dob: '1982-11-05', blood_group: 'O-', allergies: 'None', address: 'Pioneer Road, Batticaloa', can_view_all_patients: 0, active: 1, updated_at: now },
      { id: 'USR-PAT-01', name: 'Kavitha Mahendran', email: 'kavitha@patient.com', password_hash: patientHash, role: 'patient', specialty: null, schedule: null, fee: 0, phone: '+94 76 519 2204', dob: '1994-06-18', blood_group: 'O+', allergies: 'Penicillin (Skin Rash)', address: '42 Lake Road, Batticaloa', can_view_all_patients: 0, active: 1, updated_at: now },
      { id: 'USR-PAT-02', name: 'Tharshan Nadarajah', email: 'tharshan@patient.com', password_hash: patientHash, role: 'patient', specialty: null, schedule: null, fee: 0, phone: '+94 75 908 1172', dob: '1989-12-02', blood_group: 'B+', allergies: 'None known', address: '18 Station Road, Batticaloa', can_view_all_patients: 0, active: 1, updated_at: now }
    ];
    for (const u of seedUsers) insertUser.run(u);

    const insertTest = db.prepare('INSERT INTO lab_tests (id, name, category, price, turnaround, active) VALUES (?, ?, ?, ?, ?, 1)');
    insertTest.run('LAB-01', 'Full Blood Count (FBC)', 'Hematology', 1400, '2 Hours');
    insertTest.run('LAB-02', 'Fasting Blood Sugar (FBS)', 'Biochemistry', 850, '1 Hour');
    insertTest.run('LAB-03', 'Lipid Profile Panel', 'Cardiology Diagnostics', 3200, '4 Hours');
    insertTest.run('LAB-04', '12-Lead Digital ECG', 'Cardiology Diagnostics', 1800, '30 Mins');
    insertTest.run('LAB-05', 'Chest Digital X-Ray (PA)', 'Radiology', 2900, '1 Hour');

    const insertMed = db.prepare('INSERT INTO pharmacy_inventory (id, name, generic_name, stock_qty, unit_price, expiry_date, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insertMed.run('MED-01', 'Panadol 500mg (10s)', 'Paracetamol', 450, 120, '2028-06-30', now);
    insertMed.run('MED-02', 'Augmentin 625mg (6s)', 'Amoxicillin + Clavulanic Acid', 140, 1450, '2027-11-15', now);
    insertMed.run('MED-03', 'Jeevanee ORS Sachet', 'Oral Rehydration Salts', 320, 85, '2028-09-01', now);
    insertMed.run('MED-04', 'Atorva 10mg (10s)', 'Atorvastatin', 210, 480, '2028-02-20', now);

    db.prepare(`
      INSERT INTO appointments (id, token_number, patient_id, doctor_id, date, time_slot, priority, reason, status, diagnosis, prescription, notes, fee, amount_paid, payment_status, payment_method, version, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run('APT-1001', 1, 'USR-PAT-01', 'USR-DOC-02', today, '09:30 AM', 'Normal', 'Recurring migraine & fatigue', 'Completed', 'Tension headache & mild dehydration', 'Paracetamol 500mg SOS, Jeevanee ORS', 'BP 118/76 mmHg. Allergy noted: Penicillin.', 2200, 2200, 'Paid', 'Cash', now);

    db.prepare(`
      INSERT INTO appointments (id, token_number, patient_id, doctor_id, date, time_slot, priority, reason, status, diagnosis, prescription, notes, fee, amount_paid, payment_status, payment_method, version, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run('APT-1002', 1, 'USR-PAT-02', 'USR-DOC-01', today, '10:00 AM', 'Urgent', 'Chest tightness on exertion', 'Waiting', '', '', '', 3500, 1500, 'Partial', 'Card', now);

    db.prepare(`
      INSERT INTO lab_bookings (id, patient_id, test_id, date, time_slot, status, result_summary, report_notes, price, amount_paid, payment_status, payment_method, version, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run('LBK-2001', 'USR-PAT-01', 'LAB-01', today, '08:30 AM', 'Completed', 'Hb: 13.4 g/dL | WBC: 6,800 /uL | Platelets: 245,000 /uL', 'All parameters within normal reference intervals.', 1400, 1400, 'Paid', 'Cash', now);
  }
}

function logAudit(actor, ip, action, details) {
  db.prepare(`
    INSERT INTO audit_logs (id, timestamp, actor_id, actor_name, actor_role, ip_address, action, details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'AUD-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    new Date().toISOString(),
    actor?.id || 'SYSTEM',
    actor?.name || 'System',
    actor?.role || 'system',
    ip || '127.0.0.1',
    action,
    details
  );
}

function runAutomatedBackup() {
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = path.join(backupDir, `aaspathiri_auto_${stamp}.sqlite`);
    db.backup(dest);
    const files = fs.readdirSync(backupDir).filter(f => f.endsWith('.sqlite')).sort();
    while (files.length > 14) {
      const oldest = files.shift();
      fs.unlinkSync(path.join(backupDir, oldest));
    }
  } catch (err) {
    console.error('Automated backup warning:', err.message);
  }
}

module.exports = { db, initializeDatabase, logAudit, runAutomatedBackup, backupDir };
