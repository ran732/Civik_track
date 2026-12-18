# CivicTrack — Database Design (Phase 0)

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ COMPLAINT : submits
    USER }o--o| DEPARTMENT : belongs_to
    DEPARTMENT ||--o{ CATEGORY : handles_default
    DEPARTMENT ||--o{ COMPLAINT : owns
    CATEGORY ||--o{ COMPLAINT : classifies
    COMPLAINT ||--o{ COMPLAINT : duplicate_of
    COMPLAINT ||--o{ COMPLAINT_IMAGE : has
    USER ||--o{ COMPLAINT_IMAGE : uploads
    COMPLAINT ||--o{ STATUS_HISTORY : logs
    USER ||--o{ STATUS_HISTORY : triggers
    COMPLAINT ||--o{ ASSIGNMENT : tracks
    DEPARTMENT ||--o{ ASSIGNMENT : receives
    USER ||--o{ ASSIGNMENT : assigned_to
    USER ||--o{ ASSIGNMENT : assigned_by
    COMPLAINT ||--o{ AI_PREDICTION_LOG : evaluated_by
    USER ||--o{ AI_PREDICTION_LOG : reviewed_by
    USER ||--o{ NOTIFICATION : receives
    COMPLAINT ||--o{ NOTIFICATION : references

    USER {
        uuid id PK
        string email UK
        string full_name
        string phone
        string role
        uuid department_id FK
        boolean is_active
        datetime created_at
    }

    DEPARTMENT {
        uuid id PK
        string name UK
        string slug UK
        text description
        int default_sla_hours
        boolean is_active
    }

    CATEGORY {
        uuid id PK
        string name UK
        string slug UK
        uuid default_department_id FK
        string default_priority
        int sla_hours
        boolean is_active
    }

    COMPLAINT {
        uuid id PK
        string tracking_code UK
        uuid citizen_id FK
        uuid category_id FK
        uuid department_id FK
        uuid duplicate_of_id FK
        string title
        text description
        string status
        string priority
        decimal latitude
        decimal longitude
        string address_text
        string ward_or_zone
        datetime due_at
        datetime resolved_at
        datetime verified_at
        datetime created_at
        datetime updated_at
    }

    COMPLAINT_IMAGE {
        uuid id PK
        uuid complaint_id FK
        uuid uploaded_by_id FK
        string image_path
        string image_type
        string phash
        datetime created_at
    }

    STATUS_HISTORY {
        uuid id PK
        uuid complaint_id FK
        uuid changed_by_id FK
        string from_status
        string to_status
        text note
        boolean is_ai_assisted
        datetime created_at
    }

    ASSIGNMENT {
        uuid id PK
        uuid complaint_id FK
        uuid department_id FK
        uuid assigned_to_id FK
        uuid assigned_by_id FK
        datetime due_at
        text resolution_note
        boolean is_active
        datetime created_at
        datetime completed_at
    }

    AI_PREDICTION_LOG {
        uuid id PK
        uuid complaint_id FK
        string model_name
        string model_version
        uuid predicted_category_id FK
        string predicted_priority
        float category_confidence
        float priority_confidence
        json duplicate_candidate_ids
        string staff_decision
        uuid reviewed_by_id FK
        datetime reviewed_at
        datetime created_at
    }

    NOTIFICATION {
        uuid id PK
        uuid recipient_id FK
        uuid complaint_id FK
        string channel
        string event_type
        text message
        boolean is_read
        datetime sent_at
        datetime created_at
    }
```

---

## 2. Table Specifications & Constraints

### 2.1 `accounts_user` (Phase 2)
- Extends Django `AbstractUser` with `UUIDField` primary key and `email` as `USERNAME_FIELD`.
- `role`: `CITIZEN` (default), `STAFF`, `ADMIN`.
- `department`: Nullable FK to `departments_department` (required when `role == STAFF`, null for `CITIZEN`).
- Indexes: `email` (unique), `(role, department_id)`.

### 2.2 `departments_department` & `complaints_category` (Phase 3 / 5)
- **Department**: Represents municipal divisions (e.g., *Roads & Potholes*, *Sanitation*, *Street Lighting*, *Water & Drainage*).
- **Category**: Maps citizen-facing issue types to a `default_department`, `default_priority` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), and `sla_hours` (e.g., 48h for pothole, 24h for exposed live wire).

### 2.3 `complaints_complaint` (Phase 3–5)
- `tracking_code`: Human-readable unique code (e.g., `CT-2026-000142`) generated safely on creation.
- `status`: `SUBMITTED`, `TRIAGED`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `VERIFIED`, `REJECTED`, `DUPLICATE`.
- `priority`: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`.
- `latitude` / `longitude`: `DecimalField(max_digits=9, decimal_places=6)` validated to `[-90, 90]` and `[-180, 180]`.
- `duplicate_of`: Self-referencing nullable FK (`ON DELETE SET NULL`), populated only when `status == DUPLICATE` (must not point to self).
- `due_at`: Computed on intake/assignment from category or department SLA hours.
- Indexes:
  - `(status, priority, created_at)` for authority work queues
  - `(department_id, status)` for department dashboards
  - `(latitude, longitude)` for bounding-box spatial pre-filtering
  - `(citizen_id, created_at)` for "My Complaints"

### 2.4 `complaints_complaintimage` (Phase 3 & 5)
- `image_type`: `REPORT` (citizen intake photo) or `RESOLUTION` (staff completion proof).
- `phash`: Nullable 64-char hex perceptual hash populated in Phase 6 for visual similarity checks.
- Constraint: Limit max images per upload batch (e.g., up to 5 report images, max 5 MB each).

### 2.5 `complaints_statushistory` (Phase 3 & 5)
- Append-only audit log written on every creation and status transition inside the same database transaction (`transaction.atomic()`).
- Captures `from_status`, `to_status`, `changed_by`, `note`, and `is_ai_assisted`.

### 2.6 `assignments_assignment` (Phase 5)
- Tracks ownership history when a complaint is assigned or reassigned between staff/departments.
- Partial unique constraint (PostgreSQL): at most one active assignment (`is_active = True`) per complaint at any time.

### 2.7 `ai_prediction_log` (Phase 6) & `notifications_notification` (Phase 7)
- Introduced only in Phases 6 and 7 so the core schema remains lean during Phases 1–5.
- `AI_PREDICTION_LOG` keeps AI suggestions completely separate from `COMPLAINT` truth until a staff member explicitly accepts or overrides them.

---

## 3. Complaint Status State Machine

```mermaid
flowchart LR
    SUBMITTED --> TRIAGED
    SUBMITTED --> DUPLICATE
    SUBMITTED --> REJECTED
    TRIAGED --> ASSIGNED
    TRIAGED --> DUPLICATE
    TRIAGED --> REJECTED
    ASSIGNED --> IN_PROGRESS
    ASSIGNED --> REJECTED
    IN_PROGRESS --> RESOLVED
    RESOLVED --> VERIFIED
    RESOLVED -->|"Citizen / Admin Reopen"| IN_PROGRESS
```

### Allowed Transitions & Guards

| From | To | Allowed Roles | Required Conditions |
|---|---|---|---|
| *(new)* | `SUBMITTED` | `CITIZEN`, `STAFF`, `ADMIN` | Valid category, description, lat/lon |
| `SUBMITTED` | `TRIAGED` | `STAFF`, `ADMIN` | Department confirmed, priority set |
| `SUBMITTED` / `TRIAGED` | `DUPLICATE` | `STAFF`, `ADMIN` | `duplicate_of` points to an existing primary complaint |
| `SUBMITTED` / `TRIAGED` / `ASSIGNED` | `REJECTED` | `STAFF`, `ADMIN` | Mandatory rejection reason `note` |
| `TRIAGED` | `ASSIGNED` | `STAFF`, `ADMIN` | Active `Assignment` created with `assigned_to` |
| `ASSIGNED` | `IN_PROGRESS` | `STAFF`, `ADMIN` | Assigned staff (or admin) begins work |
| `IN_PROGRESS` | `RESOLVED` | `STAFF`, `ADMIN` | Non-empty `resolution_note` AND at least 1 `RESOLUTION` image |
| `RESOLVED` | `VERIFIED` | `CITIZEN` (owner), `ADMIN` | Confirmation from reporting citizen or admin |
| `RESOLVED` | `IN_PROGRESS` | `CITIZEN` (owner), `ADMIN` | Mandatory reopen reason `note` |

---

## 4. Spatial Proximity & PostGIS Migration Path

- **Phase 4 (Initial Implementation)**:
  1. Compute a degree bounding box around `(lat, lon)` for radius `R` km:
     - `delta_lat = R / 111.32`
     - `delta_lon = R / (111.32 * cos(radians(lat)))`
  2. Filter PostgreSQL rows using the `(latitude, longitude)` index within the bounding box.
  3. Compute exact Haversine distance in Python (or SQL expression) and sort ascending by distance.
- **Phase 6/9 (PostGIS Upgrade)**:
  - Add `location = PointField(geography=True, srid=4326)` alongside `latitude`/`longitude`, backfill existing rows, and switch nearby/hotspot queries to `ST_DWithin` and `ST_Distance` backed by a GiST index.
