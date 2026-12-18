# CivicTrack

A production-minded civic infrastructure complaint management platform connecting **Citizens**, **Municipal Authorities**, and **Administrators**.

## Stack
- **Backend**: Python 3.13, Django 5.2 LTS, Django REST Framework, SimpleJWT, `drf-spectacular` (OpenAPI/Swagger), MySQL 8.4
- **Frontend**: React, Vite, Bootstrap 5, React Router, Axios, React Leaflet + OpenStreetMap
- **Testing**: `pytest` + `pytest-django` (backend), `Vitest` + React Testing Library (frontend)

## Documentation (Phase 0)
- [System Architecture](docs/architecture.md)
- [Database Design & State Machine](docs/database-design.md)
- [REST API Contract](docs/api-documentation.md)

## Quick Start (Two Terminals)

### 1. Backend (Port 8000)
```powershell
cd backend
.\venv\Scripts\Activate.ps1
python manage.py migrate
python manage.py runserver
```

### 2. Frontend (Port 5173)
```powershell
cd frontend
npm run dev
```
