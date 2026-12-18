# CivicTrack — REST API Contract (Phase 0)

## 1. Conventions

- **Base URL**: `/api/v1/`
- **Documentation**: OpenAPI 3.0 schema at `/api/schema/`, Swagger UI at `/api/docs/` via `drf-spectacular`.
- **Authentication**: JWT Bearer (`Authorization: Bearer <access_token>`) via `SimpleJWT`.
- **Pagination**: Standard DRF PageNumberPagination (`?page=1&page_size=20`):
  ```json
  {
    "count": 42,
    "next": "http://127.0.0.1:8000/api/v1/complaints/?page=2",
    "previous": null,
    "results": []
  }
  ```
- **Error Format**:
  ```json
  {
    "error": {
      "code": "validation_error",
      "message": "Invalid input.",
      "details": { "latitude": ["Ensure this value is between -90 and 90."] }
    }
  }
  ```

---

## 2. Endpoint Inventory by Phase

### Phase 1 — Health & Connectivity
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/health/` | Public | Verify Django API and PostgreSQL DB connectivity |

### Phase 2 — Authentication & Accounts
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/auth/register/` | Public | Register a new `CITIZEN` account (role cannot be self-elevated) |
| `POST` | `/api/v1/auth/login/` | Public | Obtain `access` and `refresh` JWT tokens + user profile |
| `POST` | `/api/v1/auth/refresh/` | Public | Refresh expired `access` token |
| `POST` | `/api/v1/auth/logout/` | Authenticated | Blacklist `refresh` token |
| `GET` / `PATCH` | `/api/v1/auth/me/` | Authenticated | Read or update current user profile |
| `GET` / `POST` | `/api/v1/users/` | `ADMIN` | List users or create `STAFF`/`ADMIN` accounts |
| `PATCH` | `/api/v1/users/{id}/` | `ADMIN` | Activate/deactivate user or update staff department |

### Phase 3 — Complaints, Categories & Photos
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/categories/` | Public | List active issue categories |
| `POST` / `PATCH` | `/api/v1/categories/` | `ADMIN` | Create or update issue categories & SLA defaults |
| `GET` | `/api/v1/complaints/` | Authenticated | List complaints (Citizen: own or public map summary; Staff: department/all; Admin: all) |
| `POST` | `/api/v1/complaints/` | `CITIZEN`, `STAFF`, `ADMIN` | Create a new complaint (`SUBMITTED`) + log initial `StatusHistory` |
| `GET` | `/api/v1/complaints/{id}/` | Authenticated | Retrieve complaint details, images, active assignment, and history |
| `POST` | `/api/v1/complaints/{id}/images/` | Owner / Assigned `STAFF` / `ADMIN` | Upload `REPORT` or `RESOLUTION` photos (multipart/form-data) |
| `GET` | `/api/v1/complaints/{id}/history/` | Authenticated | Chronological `StatusHistory` audit log |

### Phase 4 — Location Intelligence & Duplicate Candidates
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/complaints/nearby/?lat=..&lng=..&radius_m=500&category=..` | Authenticated | Return active complaints within radius sorted by Haversine distance |
| `GET` | `/api/v1/complaints/{id}/duplicate-candidates/` | `STAFF`, `ADMIN` | Return nearby open complaints in same category (plus Phase 6 image hash similarity) |

### Phase 5 — Authority Dashboard, Assignments & Resolution
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/api/v1/departments/` | Auth (`GET`) / `ADMIN` (`POST`) | List or create municipal departments |
| `GET` | `/api/v1/assignments/my-queue/` | `STAFF` | Complaints currently assigned to the logged-in staff user |
| `POST` | `/api/v1/complaints/{id}/assign/` | `STAFF`, `ADMIN` | Assign complaint to a department & staff member (`TRIAGED` → `ASSIGNED`) |
| `POST` | `/api/v1/complaints/{id}/transition/` | `STAFF`, `ADMIN` | Transition status (`TRIAGED`, `IN_PROGRESS`, `DUPLICATE`, `REJECTED`) with audit note |
| `POST` | `/api/v1/complaints/{id}/resolve/` | Assigned `STAFF`, `ADMIN` | Mark `RESOLVED` (requires `resolution_note` + ≥1 `RESOLUTION` image) |
| `POST` | `/api/v1/complaints/{id}/verify/` | Owner `CITIZEN`, `ADMIN` | Confirm fix (`RESOLVED` → `VERIFIED`) |
| `POST` | `/api/v1/complaints/{id}/reopen/` | Owner `CITIZEN`, `ADMIN` | Reopen unfixed issue (`RESOLVED` → `IN_PROGRESS` with reason) |

### Phase 6 — AI/ML Advisory Endpoints
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/complaints/{id}/ai-suggestions/` | `STAFF`, `ADMIN` | View predicted category, priority, confidence scores, and duplicate candidates |
| `POST` | `/api/v1/ai/predictions/{id}/review/` | `STAFF`, `ADMIN` | Record `ACCEPTED` or `OVERRIDDEN` decision with optional override values |

### Phase 7 — Notifications & Analytics
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/notifications/` | Authenticated | List user notifications (`?unread_only=true`) |
| `POST` | `/api/v1/notifications/{id}/read/` | Owner | Mark notification as read |
| `GET` | `/api/v1/analytics/summary/` | `STAFF`, `ADMIN` | Counts by status, category, SLA compliance rate, average resolution hours |
| `GET` | `/api/v1/analytics/hotspots/` | `ADMIN`, `STAFF` | Geographic cluster counts by ward/grid cell |
| `GET` | `/api/v1/analytics/departments/` | `ADMIN` | Department-by-department SLA and throughput comparison |

---

## 3. Sample Payloads

### Create Complaint (`POST /api/v1/complaints/`)
**Request:**
```json
{
  "title": "Deep pothole near Central Market gate",
  "description": "Large water-filled pothole causing two-wheeler skids near the east entrance.",
  "category": "b6d1e8c4-1111-4a22-9999-000000000001",
  "latitude": "28.613939",
  "longitude": "77.209021",
  "address_text": "East Gate, Central Market Road",
  "ward_or_zone": "Ward 14"
}
```
**Response (`201 Created`):**
```json
{
  "id": "9f2a1d3e-2222-4b33-8888-111111111111",
  "tracking_code": "CT-2026-000001",
  "status": "SUBMITTED",
  "priority": "MEDIUM",
  "department": {
    "id": "a1b2c3d4-0000-4000-8000-000000000001",
    "name": "Roads & Potholes"
  },
  "due_at": "2026-12-15T22:30:00Z",
  "created_at": "2026-12-13T22:30:00Z"
}
```

### Resolve Complaint (`POST /api/v1/complaints/{id}/resolve/`)
**Request (`multipart/form-data`):**
- `resolution_note`: `"Pothole cleaned, filled with cold-mix asphalt, and compacted."`
- `images`: `[after_repair.jpg]`

**Validation Rules:**
- Returns `400 Bad Request` if `resolution_note` is blank or no `RESOLUTION` photo is attached/existing.
- Returns `403 Forbidden` if requester is not the assigned staff member (within the owning department) or an `ADMIN`.
