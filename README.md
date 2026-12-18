# CivicTrack

A full-stack, mobile-first civic infrastructure complaint management platform connecting **Citizens**, **Municipal Staff**, and **Administrators**.

## Tech Stack
- **Backend**: Python 3.13, Django 5.2 LTS, Django REST Framework, SimpleJWT (with token blacklisting), `drf-spectacular` (OpenAPI/Swagger), WhiteNoise, Gunicorn, MySQL 8.4
- **Frontend**: React 19, Vite 6, Bootstrap 5.3 (Light/Dark themes), React Router, Axios, React Leaflet + OpenStreetMap
- **AI / ML (`ml/`)**: `scikit-learn` (TF-IDF + Naive Bayes), `numpy`, `Pillow` (lightweight visual cues & 64-bit `dHash` duplicate image similarity)
- **Testing**: `pytest` + `pytest-django` (13 backend tests), `Vitest` + React Testing Library (4 frontend tests)

---

## Core Features
- **Public Transparency Without Login**: Anyone can view live city metrics (`/api/v1/public/summary/`), search complaints by tracking code/street, explore the interactive Leaflet map, and inspect complaint timelines and photos.
- **Mobile-First Experience**: Bottom thumb navigation, horizontal category chips, compact `List`/`Map` toggles, collapsible forms, and Light/Dark theme switcher.
- **Transparent Before & After Photo Proof**:
  - Citizens submit up to 5 validated problem photos (`REPORT`) with live previews and a 300 m nearby duplicate check.
  - Admins and authorized staff attach backup resolution proof photos (`RESOLUTION`) and notes; citizens can confirm (`VERIFIED`) or reopen (`IN_PROGRESS`) fixes.
  - Immutable `StatusHistory` audit log tracks every action, role, and timestamp.
- **Human-Reviewed AI/ML Advisory (`ml/`)**:
  - Real-time category, priority, and short-title suggestions (`POST /api/v1/ai/recommend/`) while reporting.
  - Perceptual `dHash` similarity scoring across nearby duplicate candidates.
  - Staff/Admin can accept or dismiss AI recommendations (`POST /api/v1/ai/predictions/<id>/review/`) with full audit logging.
- **Role-Separated Administration**:
  - React **Admin Workspace** (`/admin`) for managing all complaints, departments, categories, and staff/user accounts (including enable/disable and admin-only user deletion).
  - Clean **Django Admin** (`/admin/`) separating **Administrators**, **Municipal Staff**, and **Citizens** with inline photo previews and colored status/priority badges.

---

## Project Structure
```text
CivicTrack/
├── backend/
│   ├── config/                # Django settings, URLs, WSGI
│   ├── apps/
│   │   ├── accounts/          # Custom User, proxy role admins, SimpleJWT auth, RBAC permissions
│   │   ├── assignments/       # Staff assignments & My Queue
│   │   ├── common/            # Base UUID/timestamp models, health check, seed_civictrack
│   │   ├── complaints/        # Categories, complaints, geo queries, AI service, lifecycle rules
│   │   └── departments/       # Municipal departments & staff rosters
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/               # Axios JWT refresh client & resolveMediaUrl()
│   │   ├── components/        # Navbar, MobileBottomNav, AuthLayout, ComplaintCard, ComplaintMap, etc.
│   │   ├── context/           # AuthContext & ThemeContext (Light/Dark)
│   │   ├── pages/             # Landing, ExploreMap, Report, Detail, MyComplaints, Authority, Admin
│   │   └── styles/            # Custom CSS & Bootstrap theme overrides
│   ├── vercel.json            # SPA rewrite config for Vercel
│   └── vite.config.js         # LAN host binding + /api & /media proxy -> 127.0.0.1:8001
├── ml/                        # Isolated ML recommender & perceptual image hash modules
├── docs/                      # Phase 0 architecture, database design, and API docs
└── Dockerfile                 # Production container build (backend + ml + Gunicorn)
```

---

## Local Setup & Running (Windows / PowerShell)

### 1. Create MySQL Database & Configure `.env`
```powershell
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS civictrack CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```
Copy `backend/.env.example` to `backend/.env` and set your `SECRET_KEY` and MySQL credentials (`DB_NAME`, `DB_USER`, `DB_PASSWORD`).  
Copy `frontend/.env.example` to `frontend/.env` and set:
```env
VITE_API_BASE_URL=/api/v1
```

### 2. Terminal 1 — Django Backend (`http://127.0.0.1:8001/`)
*(Vite proxies `/api` and `/media` to port `8001`.)*
```powershell
cd backend
.\venv\Scripts\Activate.ps1
python manage.py migrate
python manage.py seed_civictrack
python manage.py runserver 127.0.0.1:8001
```
- **Swagger / OpenAPI Docs**: `http://127.0.0.1:8001/api/docs/`
- **Django Admin**: `http://127.0.0.1:8001/admin/`
- **Seeded Local Accounts** (password: `Password123!`):
  - Admin: `admin@civictrack.local`
  - Roads Staff: `staff.roads@civictrack.local`
  - Sanitation Staff: `staff.sanitation@civictrack.local`
  - Citizen: `citizen@civictrack.local`

### 3. Terminal 2 — React Frontend (`http://localhost:5173/`)
```powershell
cd frontend
npm run dev
```

### Opening on Your Phone (Same Wi-Fi)
`npm run dev` binds to `0.0.0.0:5173` (`--host`).
1. Ensure your laptop's Wi-Fi profile is set to **Private** (or allow TCP port `5173` inbound in Windows Defender Firewall).
2. Open `http://<YOUR-PC-IPV4>:5173` on your phone, or forward port `5173` in VS Code **Ports** for an `https://` tunnel URL.

---

## Running Tests
### Backend (`pytest`)
```powershell
cd backend
$env:USE_SQLITE='True'
.\venv\Scripts\python.exe -m pytest
```
### Frontend (`Vitest` & Production Build)
```powershell
cd frontend
npm test
npm run build
```

---

## Production Deployment (Vercel + Docker Backend)
1. **Deploy Backend (`Dockerfile` at repo root)** on Render, Railway, or Fly.io with managed MySQL and set:
   - `DEBUG=False`
   - `SECRET_KEY=<strong-random-secret>`
   - `ALLOWED_HOSTS=<your-backend-domain>`
   - `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`
   - `CORS_ALLOWED_ORIGINS=https://<your-app>.vercel.app`
   - `CORS_ALLOW_VERCEL_PREVIEWS=True`
   - `SERVE_MEDIA=True` (or attach object storage/Cloudinary for persistent media across restarts)
2. **Deploy Frontend (`frontend/` root directory)** on **Vercel** ([vercel.json](frontend/vercel.json)):
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variable: `VITE_API_BASE_URL=https://<your-backend-domain>/api/v1`

---

## Phase 0 Reference Docs
- [System Architecture](docs/architecture.md)
- [Database Design & State Machine](docs/database-design.md)
- [REST API Contract](docs/api-documentation.md)
