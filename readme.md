# 🏥 Aaspathiri — Hospital Management System

**Modular Role-Based Clinical, Outpatient (OPD) & Diagnostic Management Platform**

*Designed for Small-to-Medium Clinics & Hospitals in Batticaloa, Sri Lanka*

## 📖 Overview

**Aaspathiri** is a full-stack Hospital Management System engineered for small-to-medium private hospitals, polyclinics, and outpatient (OPD) care centers—especially in environments where internet connectivity can fluctuate.

Built with a clean **modular multi-page architecture**, it separates HTML portals, stylesheets, client-side scripts, Express route controllers, middleware, and SQLite database layers for **Administrators**, **Physicians (Doctors)**, and **Patients**.

## ✨ Key Features

### 👤 Patient Portal (`/pages/patient.html`)

* **Self-Service Registration:** Patients register their own accounts with demographic details, blood group, and allergy notes.

* **Specialist & Lab Booking:** Browse available physicians, view consultation fees (`LKR`), schedule doctor visits with real-time slot locking, and book diagnostic lab tests.

* **Medical History & Printable Reports:** View past diagnoses, prescriptions, lab results, and export printable/PDF clinical summaries.

### 🩺 Physician Portal (`/pages/doctor.html`)

* **Admin-Provisioned Accounts & Self-Service Password Update:** Doctors sign in using credentials issued by the Admin and can securely change their own passwords.

* **Live Queue & Clinical Encounters:** Manage scheduled appointments, view patient **Allergy Warning Banners**, record diagnoses/prescriptions, and issue clinical reports.

* **Controlled Cross-Patient Access:** Doctors view their assigned patients by default, with hospital-wide patient record access unlocked only when explicitly authorized by the Admin.

### 🛡️ Administrator Portal (`/pages/admin.html`)

* **Physician Governance:** Create doctor accounts, toggle active status, and grant/revoke cross-patient record access.

* **Triage Queue, Lab & Pharmacy Management:** Manage emergency/urgent triage priority, publish laboratory test findings, and track pharmacy inventory with automatic stock deduction.

* **Billing & Cashier Desk:** Track `LKR` consultation and diagnostic charges with support for full and partial/split payments.

* **Automated Backups & Audit Trail:** Automatic point-in-time SQLite database backups, cloud snapshot sync/merge, and an immutable security/clinical audit log.

## 🛠️ Technology Stack

| Layer | Technologies | 
| ----- | ----- | 
| **Frontend** | HTML5 (Multi-Page Portals), CSS3, Vanilla JavaScript (ES6+), Offline Mutation Sync Queue | 
| **Backend** | Node.js, Express.js (Modular Routes & Middleware), `helmet`, `cors`, `express-rate-limit`, `dotenv` | 
| **Database** | SQLite via `better-sqlite3` (WAL mode, Foreign Keys, Optimistic Concurrency Versioning) | 
| **Authentication & Security** | JSON Web Tokens (`HttpOnly` + `SameSite=Strict` cookies), `bcryptjs` password hashing, Server-Side RBAC | 

## 📂 Modular Project Structure

```
Aaspathiri_HMS_Modular_v3/
├── middleware/
│   └── auth.js                  # HttpOnly JWT verification & role-based access guards
├── routes/
│   ├── authRoutes.js            # Login, logout, patient registration & password update APIs
│   ├── clinicalRoutes.js        # Doctors, patients, appointments, lab tests & pharmacy APIs
│   └── adminRoutes.js           # Doctor provisioning, permissions, billing, audit & backup APIs
├── public/
│   ├── index.html               # Sign-in & patient self-registration portal
│   ├── pages/
│   │   ├── patient.html         # Dedicated Patient dashboard
│   │   ├── doctor.html          # Dedicated Physician dashboard
│   │   └── admin.html           # Dedicated Administrator dashboard
│   ├── css/
│   │   └── styles.css           # Shared blue-and-green hospital stylesheet
│   └── js/
│       ├── api.js               # Shared fetch client, offline sync queue & session checks
│       ├── auth.js              # Login & registration form handlers
│       ├── patient.js           # Patient dashboard, booking & medical history logic
│       ├── doctor.js            # Doctor queue, allergy alerts & consultation modal logic
│       └── admin.js             # Triage queue, doctor permissions, lab/pharmacy & billing logic
├── backups/                     # Auto-generated SQLite backup snapshots (excluded from Git)
├── database.js                  # SQLite schema initialization, seeding & backup scheduler
├── server.js                    # Express application entry point
├── package.json                 # Dependencies and npm scripts
├── .env.example                 # Environment variable configuration template
├── .gitignore                   # Git exclusion rules
└── README.md                    # Project documentation

```

## 🚀 Getting Started

### Prerequisites

* [Node.js](https://nodejs.org/) (v18 or higher recommended)

* npm (included with Node.js)

### Installation & Local Setup

1. **Clone the repository:**

   ```
   git clone https://github.com/your-username/aaspathiri-hospital-management-system.git
   cd aaspathiri-hospital-management-system
   
   ```

2. **Install dependencies:**

   ```
   npm install
   
   ```

3. **Configure environment variables:**

   ```
   cp .env.example .env
   
   ```

   *(Update `JWT_SECRET` and `PORT` inside `.env` before deploying to production.)*

4. **Start the server:**

   ```
   npm start
   
   ```

5. **Open the application:**
   Navigate to `http://localhost:3000` in your browser. Signing in automatically routes you to `/pages/patient.html`, `/pages/doctor.html`, or `/pages/admin.html`.

## 🔐 Default Portal Credentials

> **Note:** Change default passwords immediately when deploying in a live clinical environment.

| Role | Email | Default Password | Notes | 
| ----- | ----- | ----- | ----- | 
| **Administrator** | `admin@aaspathiri.com` | `admin123` | Full governance, billing, pharmacy, lab & backup control | 
| **Doctor** | `dr.kugathasan@aaspathiri.com` | `doctor123` | Standard physician access (assigned patients) | 
| **Doctor (Extended)** | `dr.kayalvizhi@aaspathiri.com` | `doctor123` | Cross-patient record access pre-enabled | 
| **Patient** | `kavitha@patient.com` | `patient123` | Sample patient profile (self-signup also available) | 

## 📈 Future Scalability

While SQLite provides zero-configuration reliability, high read throughput, and resilient single-node backups for small-to-medium clinics, the modular data layer can be migrated to **PostgreSQL** alongside inpatient ward (IPD) modules when scaling to large multi-branch hospitals.