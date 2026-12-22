# CivicPulse 2.0 — Impact-Aware Civic Issue Intelligence and Accountability Platform

CivicPulse 2.0 is a full-stack smart civic issue reporting, triage, geospatial deduplication, SLA accountability, and analytics platform built with **React + Vite + Tailwind CSS + Leaflet + Recharts** on the frontend and **Django + Django REST Framework + SimpleJWT + MySQL** on the backend.

---

## 1. Problem Statement & Objectives

Municipal grievance portals frequently treat every complaint as a flat ticket queued chronologically without assessing public safety impact, spatial duplication, or citizen-verified completion. Consequently, hazardous failures (such as uncovered manholes near schools) wait behind low-severity requests, duplicate reports fragment department effort, and issues are sometimes marked "resolved" without on-site verification.

**Objectives of CivicPulse 2.0:**
1. Quantify and explain complaint urgency using an interpretable multi-factor heuristic priority engine.
2. Prevent fragmented triage using Haversine geospatial duplicate detection within an admin-configurable radius.
3. Empower neighborhoods through one-vote-per-citizen community verification.
4. Enforce operational accountability via configurable SLA deadlines and stage-deduplicated escalation records.
5. Close the accountability loop by requiring citizen confirmation before final closure.

---

## 2. Existing Systems vs. Proposed System

- **Existing Civic Portals:** Provide complaint submission, category selection, and status tracking, and some offer basic geo-tagging or escalation timers. However, many rely on first-in-first-out queues, lack transparent multi-factor priority scoring explanations, auto-close tickets purely on authority assertion, or offer limited spatial duplicate linking.
- **Proposed CivicPulse 2.0 System:** Retains core ticketing and department routing while adding:
  - Explainable 5-factor priority scoring (`Severity 30%`, `Safety Risk 25%`, `Exposure 20%`, `Community 15%`, `Age 10%`) with human-readable breakdowns and admin override audit trails.
  - Citizen-confirmed Haversine duplicate linking (`duplicate_of` foreign key) rather than blind auto-merging.
  - Community verification (`CONFIRMED`, `WORSENED`, `NOT_EXISTS`) enforced by database unique constraints.
  - Citizen-verified resolution workflow (`RESOLVED_PENDING_CONFIRMATION` → `CLOSED` or `REOPENED`).
  - Optional Gemini API triage assistance with deterministic local rule-engine fallback.

---

## 3. Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router DOM, Axios, Recharts, Leaflet, React Leaflet, OpenStreetMap, Lucide React.
- **Backend:** Python 3, Django, Django REST Framework, DRF SimpleJWT, Django Filters, Pillow, `openpyxl`, `cryptography` (Fernet), WhiteNoise, Gunicorn.
- **Database:** TiDB Cloud (MySQL-compatible serverless via `PyMySQL` + TLS `certifi`, with `config.db_backends.tidb` schema compatibility adapter).
- **Testing:** `pytest`, `pytest-django`, DRF `APIClient`.

---

## 4. Architecture Diagram

```mermaid
flowchart LR
    C["Citizen / Authority / Admin (React + Vite + Leaflet + Recharts)"] -->|JWT Bearer + REST JSON/Multipart| API["Django REST Framework API"]
    API --> AUTH["accounts (CustomUser, JWT, RBAC, AdminAuditLog)"]
    API --> DEPT["departments (Department, IssueCategory)"]
    API --> COMP["complaints (Priority Engine, Haversine Geo, SLA Escalation)"]
    API --> NOTIF["notifications (Persistent In-App Alerts)"]
    API --> ANALYTICS["analytics (Real DB Aggregations)"]
    COMP -->|Optional when GEMINI_API_KEY set| GEMINI["Google Gemini API"]
    COMP -->|Fallback when unconfigured| RULE["Local Rule-Based Classifier"]
    AUTH & DEPT & COMP & NOTIF & ANALYTICS --> DB[("MySQL 8.0 Database")]
```

---

## 5. Database Schema (10 Core Models)

1. `CustomUser` (`accounts`): `CITIZEN`, `AUTHORITY`, `ADMIN` roles, department FK, ward, contact fields.
2. `AdminAuditLog` (`accounts`): Immutable log of admin user/department/category/SLA/priority-override actions.
3. `Department` (`departments`): Municipal departments (`ROADS`, `WASTE`, `DRAIN`, `WATER`, `LIGHT`, `INFRA`).
4. `IssueCategory` (`departments`): Maps categories to departments, baseline severity/safety scores, and triage keywords.
5. `SLAConfiguration` (`complaints`): Resolution hours per priority (`24h`, `48h`, `120h`, `168h`), warning %, `duplicate_radius_meters` (default `100m`).
6. `Complaint` (`complaints`): Unique `reference_id`, coordinates, 5 factor scores, `priority_explanation` JSON, `duplicate_of` FK, `status`, `sla_deadline`, resolution fields.
7. `ComplaintImage` (`complaints`): Report, verification, and resolution evidence images.
8. `ComplaintVerification` (`complaints`): Unique `(complaint, citizen)` constraint preventing duplicate votes.
9. `ComplaintHistory` (`complaints`): Audit trail of all lifecycle transitions and actions.
10. `EscalationRecord` (`complaints`): Unique `(complaint, stage)` constraint preventing duplicate escalations.
11. `Notification` (`notifications`): Persistent per-user notifications with read state.

---

## 6. Key Implemented Features

### Implemented Features
- **3 Role-Based Portals & Backend RBAC:** Citizen, Municipal Authority, and Super Administrator enforced server-side with JWT.
- **Explainable Priority Scoring Engine:** Weighted formula `(0.30*Severity + 0.25*SafetyRisk + 0.20*Exposure + 0.15*Community + 0.10*Age)` with factor breakdown, heuristic disclaimer, and admin override logging.
- **Haversine Duplicate Detection:** Checks unresolved primary complaints in the same category within configurable radius (default 100m) and lets citizens link via `duplicate_of`.
- **Community Verification:** Citizens can confirm, report worsening, or flag resolved issues (self-verification and duplicate voting blocked).
- **SLA Tracking & Escalation:** Automatic deadline calculation, `python manage.py check_sla` command + on-demand API scan, stage 1/2/3 deduplicated escalation records, closed complaints excluded from overdue counts.
- **Citizen-Confirmed Resolution:** `REPORTED → UNDER_REVIEW → ASSIGNED → IN_PROGRESS → RESOLVED_PENDING_CONFIRMATION → CLOSED` (or `REOPENED` on citizen dispute).
- **Interactive Civic Map:** Leaflet + OpenStreetMap with priority-colored markers, popups, manual coordinate picking, and optional GPS centering.
- **Database-Driven Analytics:** Recharts dashboards for department, category, priority, monthly trends, and ward-wise hotspots with date/category filters.
- **Modular AI Service:** Uses Gemini API if `GEMINI_API_KEY` is configured, else falls back cleanly to the deterministic rule engine while reporting `analysis_source`.
- **Department-Wise Donation & Worker Wallet Distribution (`finance` app):**
  - Worker Registry (`Worker`, `WorkerBankAccount` with Fernet-encrypted account numbers) supporting individual CRUD, CSV/Excel `.xlsx` bulk import, department assignment, and automatic `WorkerWallet` provisioning.
  - Isolated `DepartmentAccount` & immutable `DepartmentAccountTransaction` ledgers ensuring funds never leak or auto-transfer across departments.
  - Payment gateway integration (`RAZORPAY` Orders + HMAC-SHA256 verification + Webhook endpoint, with signed `SANDBOX_HMAC` mode when Razorpay keys are absent) and idempotency protection preventing duplicate credits.
  - Configurable threshold distribution engine (`DistributionBatch`, `DistributionDetail`) with `select_for_update()` locking, `Decimal` paise-safe splitting, remainder retention, and admin approval / optional auto-execution.
  - Worker wallet withdrawal workflow (`UPI` & `Bank Account`) with fund reservation, payout dispatch, verified webhook settlement, and guaranteed one-time refund on failed/rejected payouts.

### Planned Future Enhancements (Not Implemented in Current Scope)
- Push/SMS/Email notification gateway integration (Twilio / SMTP).
- Computer-vision pothole/garbage image severity pre-screening.
- Native mobile offline-first field inspector app.

---

## 7. API Endpoints Summary

- **Auth & Users:** `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/refresh/`, `GET/PATCH /api/auth/profile/`, `GET /api/authorities/`, `CRUD /api/admin/users/`, `GET /api/admin/audit-logs/`
- **Departments & Categories:** `CRUD /api/departments/`, `CRUD /api/categories/`
- **Complaints & Workflow:** `GET/POST /api/complaints/`, `GET /api/complaints/{id}/`, `POST /api/complaints/analyze/`, `POST /api/complaints/check-duplicates/`, `GET /api/complaints/nearby/`, `GET /api/complaints/overdue/`, `POST /api/complaints/run-sla-check/`, `PATCH /api/complaints/{id}/status/`, `POST /api/complaints/{id}/assign/`, `POST /api/complaints/{id}/verify/`, `POST /api/complaints/{id}/confirm-resolution/`, `POST /api/complaints/{id}/reopen/`, `POST /api/complaints/{id}/respond/`, `POST /api/complaints/{id}/override-priority/`
- **SLA & Health:** `GET /api/sla/`, `PATCH /api/sla/{id}/`, `GET /api/health/`
- **Analytics & Dashboards:** `GET /api/dashboard/citizen/`, `GET /api/dashboard/authority/`, `GET /api/dashboard/admin/`, `GET /api/analytics/categories/`, `GET /api/analytics/departments/`, `GET /api/analytics/trends/`, `GET /api/analytics/wards/`
- **Notifications:** `GET /api/notifications/`, `PATCH /api/notifications/{id}/read/`, `POST /api/notifications/read-all/`

---

## 8. Local Installation & Running

### Backend Setup
```bash
cd backend
pip install -r requirements.txt
copy .env.example .env
# Configure MySQL credentials in .env (or set DB_ENGINE=sqlite for local quickstart)
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

### Frontend Setup
```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

### Seeded Demo Accounts (from `seed_demo` & `seed_finance`)
- **Citizen:** `citizen_demo` / `Citizen@2026`
- **Municipal Authority (Roads):** `auth_roads` / `CivicAuth@2026`
- **Department Worker (Roads):** `worker_roads_1` / `Worker@2026`
- **Super Administrator:** `admin_civic` / `CivicAdmin@2026`

---

## 9. Testing Instructions

```bash
cd backend
python -m pytest -v
```

To build the production frontend bundle:
```bash
cd frontend
npm run build
```

For deployment instructions (Render + Vercel + Managed MySQL), see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## 10. Known Limitations

- Heuristic priority scores are weighted decision-support indicators and are not scientifically calibrated physical danger models.
- Media files are stored on local disk (`MEDIA_ROOT`) by default; cloud object storage (S3/Cloudinary) should be attached if deploying on ephemeral container filesystems.
- Local sandbox execution uses `DB_ENGINE=sqlite` when a local MySQL daemon password is not configured; production and full MySQL runs require configuring `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in `backend/.env`.
