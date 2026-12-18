# CivicTrack — System Architecture & Phase 0 Plan

## 1. Problem Statement & Validation

Municipal issue reporting frequently breaks down across three gaps:
1. **Citizens** lack a transparent, location-aware way to report infrastructure problems (potholes, broken streetlights, uncollected garbage, water leaks) and verify when they are genuinely fixed.
2. **Municipal authorities** struggle with duplicate reports for the same location, unprioritized queues, unclear department routing, and missing resolution proof.
3. **Administrators** lack reliable SLA metrics, recurring-hotspot visibility, and audit trails linking intake, assignment, and verified closure.

**Core Engineering Principle:** Build a complete, deterministic, role-secured complaint management system first (Phases 1–5). Introduce AI/ML only in Phase 6 as an **advisory layer** with confidence scores and human review—never as an autonomous gatekeeper.

---

## 2. User Roles & User Stories

### Citizen (`CITIZEN`)
- Register and authenticate securely with email/password.
- Submit a complaint with category, description, GPS coordinates (map pin or browser geolocation), and photos.
- View nearby existing complaints before submitting, to see if an issue is already reported.
- Track real-time complaint status and view the chronological status history.
- Confirm resolution (`VERIFIED`) or reopen a complaint if resolution evidence does not match reality on the ground.

### Municipal Staff (`STAFF`)
- View complaints routed to their assigned department, sorted by priority, SLA deadline, and age.
- Inspect complaint photos, map location, and nearby duplicate candidates.
- Claim or receive assignments, transition statuses (`TRIAGED` → `ASSIGNED` → `IN_PROGRESS` → `RESOLVED`), and link duplicate reports to a primary complaint.
- Upload mandatory resolution notes and "after" photos when marking a complaint resolved.
- Review AI category/priority/duplicate suggestions (Phase 6) and accept or override them.

### Administrator (`ADMIN`)
- Manage departments, issue categories, default SLA targets, and staff accounts.
- Reassign complaints across departments and override priorities or statuses with mandatory audit notes.
- Monitor department performance, SLA compliance, average resolution time, and geographic hotspots.
- Audit all manual and AI-assisted decisions via immutable history logs.

---

## 3. High-Level System Architecture

```mermaid
flowchart TD
    Citizen["Citizen Browser (React + Vite + Bootstrap + Leaflet)"]
    Staff["Authority / Admin Browser (React + Vite)"]
    API["Django 5.2 + DRF REST API (SimpleJWT + drf-spectacular)"]
    Workers["Celery Workers (Async Tasks & Phase 6/7 Jobs)"]
    Redis["Redis (Broker & Cache)"]
    DB["PostgreSQL (Core Relational Data + Lat/Lon)"]
    Storage["Media Storage (Local Dev / Cloudinary Prod)"]
    ML["Isolated ML Modules (Phase 6: scikit-learn, OpenCV, ImageHash, PyTorch)"]

    Citizen -->|"HTTPS / JSON + Multipart"| API
    Staff -->|"HTTPS / JSON + Multipart"| API
    API -->|"ORM Queries"| DB
    API -->|"Upload / Serve Photos"| Storage
    API -->|"Enqueue Jobs"| Redis
    Redis --> Workers
    Workers -->|"Update Results / Send Emails"| DB
    Workers -->|"Advisory Inference Only"| ML
```

### Layer Responsibilities
- **Frontend (`frontend/`)**: React + Vite SPA, Bootstrap 5 + custom CSS, React Router, Axios (with JWT refresh interceptor), Context API for auth state, React Leaflet + OpenStreetMap for interactive pin dropping and spatial filtering.
- **Backend (`backend/`)**: Django 5.2 LTS + Django REST Framework. Modular apps under `apps/`:
  - `common`: Base timestamped models, custom exception handler, shared permissions, health endpoint.
  - `accounts`: Custom User model, role definitions (`CITIZEN`, `STAFF`, `ADMIN`), SimpleJWT auth endpoints.
  - `departments`: Municipal departments and SLA configurations.
  - `complaints`: Categories, complaints, images, spatial proximity queries, status history, verification/reopen workflow.
  - `assignments`: Staff assignment records, queues, SLA deadline tracking, resolution evidence.
  - `notifications` (Phase 7): In-app notifications and Celery-backed email dispatch.
  - `analytics` (Phase 7): Aggregated resolution times, category breakdowns, ward/geo hotspots.
- **ML Layer (`ml/`)** (Phase 6): Strictly decoupled from Django models/views. Invoked through a service boundary that writes advisory predictions and confidence scores without mutating or rejecting citizen complaints automatically.

---

## 4. Key Architectural Decisions (Design Rationale)

### 4.1 Why Standard Lat/Lon First, PostGIS Later?
- **Phase 1–5**: Store `latitude` (`DecimalField(max_digits=9, decimal_places=6)`) and `longitude` (`DecimalField(max_digits=9, decimal_places=6)`) with B-tree composite indexing and a bounding-box pre-filter + Haversine distance calculation in Python/SQL.
- **Why**: Avoids GDAL/GEOS/PROJ installation friction on Windows during early development while still delivering accurate radius queries (e.g., "complaints within 500m") at prototype/mid scale.
- **Upgrade Path**: In Phase 4/9 optimization, migrate to GeoDjango `PointField` + PostGIS GiST spatial indexes once the core workflow is stable.

### 4.2 Handling Duplicate Reports ("Two Citizens Report the Same Pothole")
- **Detection (Phase 4 & 6)**:
  1. When a citizen selects a location and category, the API checks for open complaints within a configurable radius (e.g., 50–100m) and shows nearby active reports on the map so the citizen can inspect them before submitting.
  2. In Phase 6, perceptual image hashing (`ImageHash`) + geographic distance + text similarity flag candidate duplicates for staff review.
- **Resolution Workflow**:
  - Citizens are **never** blocked or auto-rejected from submitting.
  - Staff can mark a report as `DUPLICATE` linked via `duplicate_of_id` to the primary complaint.
  - Duplicate reporters still receive status updates synced from the primary complaint's resolution, preserving civic trust and preserving report volume data (useful for priority weighting!).

### 4.3 Preventing Unauthorized Access
- **Authentication**: Short-lived JWT access tokens + refresh tokens via `djangorestframework-simplejwt`.
- **Authorization**: Explicit DRF permission classes (`IsCitizen`, `IsDepartmentStaff`, `IsAdminRole`, `IsOwnerOrDepartmentStaff`) enforced on every endpoint and object lookup.
- **State Machine Guardrails**: Citizens cannot call assignment/resolution endpoints; staff can only act on complaints within their department (unless `ADMIN`); invalid status transitions return `400 Bad Request` or `403 Forbidden`.
- **Upload Security**: File extension, MIME-type, and max-size validation, plus non-executable media serving and UUID-randomized filenames.

### 4.4 Verifying a Complaint Was Actually Resolved
- Moving a complaint to `RESOLVED` requires **both** a non-empty `resolution_note` and at least one `RESOLUTION` photo uploaded by assigned staff.
- Citizens (and admins) can inspect the resolution photo and either **confirm** (`RESOLVED` → `VERIFIED`) or **reopen** (`RESOLVED` → `IN_PROGRESS` with a reason recorded in `StatusHistory`).

### 4.5 What Happens When an AI Model Makes a Wrong Prediction?
- **Never auto-reject**: AI predictions are strictly advisory.
- **Confidence + Explainability**: Every prediction stores `model_name`, `model_version`, predicted label, and confidence score.
- **Human-in-the-Loop**: Below-threshold predictions are flagged for review; staff can accept or override any AI suggestion in one click.
- **Immutable Audit Trail**: Both the AI prediction and the staff member's final decision (`ACCEPTED` / `OVERRIDDEN`) are logged for model retraining and accountability.

---

## 5. Phased Execution Plan

| Phase | Scope | Exit Gate |
|---|---|---|
| **0** | Planning, user stories, architecture, ER diagram, API contract | Docs reviewed & approved |
| **1** | Python 3.13 venv, Django + DRF, React + Vite, PostgreSQL, `.env`, health check | Both servers & DB connected |
| **2** | Custom User, roles, JWT auth, permission classes + pytest tests | Auth & RBAC tests pass |
| **3** | Complaint CRUD, categories, image uploads, GPS coords, status history | End-to-end citizen report works |
| **4** | Leaflet map, nearby filtering, duplicate candidate surfacing | Spatial filter & map UI verified |
| **5** | Department dashboard, assignments, transitions, resolution proof & verify/reopen | Full non-AI workflow complete |
| **6** | Image preprocessing, perceptual hash duplicates, ML priority/category + human review | Model metrics & override UI tested |
| **7** | Celery + Redis async notifications, SLA & hotspot analytics | Background jobs & charts verified |
| **8** | Security audit, edge-case tests, frontend Vitest suite, query optimization | Full test suite green |
| **9** | Docker Compose, production Django settings, secret management | Production build verified |
| **10** | Final README, diagrams, screenshots, seed demo data, interview prep | Portfolio ready |
