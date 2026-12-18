import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { resolveMediaUrl } from '../api/client';
import CollapsibleSection from '../components/CollapsibleSection';
import ComplaintMap from '../components/ComplaintMap';
import SegmentedTabs from '../components/SegmentedTabs';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const LIFECYCLE_STAGES = [
  { key: 'SUBMITTED', label: 'Submitted', sub: 'Intake', icon: 'bi-send-check' },
  { key: 'TRIAGED', label: 'Triaged', sub: 'Reviewed', icon: 'bi-funnel' },
  { key: 'ASSIGNED', label: 'Assigned', sub: 'Routed', icon: 'bi-person-check' },
  { key: 'IN_PROGRESS', label: 'Working', sub: 'Field team', icon: 'bi-tools' },
  { key: 'RESOLVED', label: 'Resolved', sub: 'Proof sent', icon: 'bi-camera' },
  { key: 'VERIFIED', label: 'Verified', sub: 'Closed', icon: 'bi-patch-check' },
];

export default function ComplaintDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [complaint, setComplaint] = useState(null);
  const [mobileSection, setMobileSection] = useState('photos');
  const [duplicates, setDuplicates] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedStaff, setSelectedStaff] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolutionFiles, setResolutionFiles] = useState([]);
  const [reopenNote, setReopenNote] = useState('');
  const [rejectNote, setRejectNote] = useState('');
  const [lightboxImage, setLightboxImage] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const isAuthority = user && (user.role === 'STAFF' || user.role === 'ADMIN');

  const resolutionPreviews = useMemo(
    () =>
      Array.from(resolutionFiles).map((f) => ({
        name: f.name,
        url: URL.createObjectURL(f),
      })),
    [resolutionFiles]
  );

  useEffect(() => {
    return () => {
      resolutionPreviews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [resolutionPreviews]);

  const loadComplaint = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.get(`/complaints/${id}/`);
        setComplaint(res.data);
        if (!silent) setSelectedDept(res.data.department);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    loadComplaint(false);
    const timer = setInterval(() => loadComplaint(true), 15000);
    return () => clearInterval(timer);
  }, [loadComplaint]);

  useEffect(() => {
    if (!isAuthority) return;
    api.get('/departments/').then((res) => setDepartments(res.data.results || res.data));
    api
      .get(`/complaints/${id}/duplicate-candidates/`)
      .then((res) => setDuplicates(res.data))
      .catch(() => setDuplicates([]));
  }, [id, isAuthority]);

  useEffect(() => {
    if (!isAuthority || !selectedDept) return;
    api
      .get(`/departments/${selectedDept}/staff/`)
      .then((res) => {
        const members = res.data.results || res.data;
        setStaffList(members);
        setSelectedStaff(members[0]?.id || '');
      })
      .catch(() => setStaffList([]));
  }, [selectedDept, isAuthority]);

  const runAction = async (fn, successMessage) => {
    setActionError('');
    setActionMsg('');
    try {
      const res = await fn();
      setComplaint(res.data);
      setResolutionFiles([]);
      setResolutionNote('');
      setActionMsg(successMessage);
    } catch (err) {
      const data = err.response?.data;
      setActionError(
        typeof data === 'object'
          ? Object.values(data).flat().join(' ')
          : err.response?.data?.detail || 'Action failed.'
      );
    }
  };

  const reviewAi = (decision) => {
    if (!complaint?.ai_prediction) return;
    runAction(
      () => api.post(`/ai/predictions/${complaint.ai_prediction.id}/review/`, { decision }),
      `AI recommendation ${decision.toLowerCase()}.`
    );
  };

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border text-primary" role="status" />
      </div>
    );
  }

  if (!complaint) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">Complaint not found.</div>
      </div>
    );
  }

  const reportImages = complaint.images.filter((i) => i.image_type === 'REPORT');
  const resolutionImages = complaint.images.filter((i) => i.image_type === 'RESOLUTION');
  const canCitizenVerify =
    complaint.status === 'RESOLVED' &&
    user &&
    (user.role === 'ADMIN' || user.id === complaint.citizen);
  const canActAsStaff =
    user &&
    (user.role === 'ADMIN' ||
      (user.role === 'STAFF' && user.department === complaint.department));
  const isResolvable = ['SUBMITTED', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS'].includes(
    complaint.status
  );
  const stageIdx = LIFECYCLE_STAGES.findIndex((s) => s.key === complaint.status);
  const progressPct = stageIdx >= 0 ? Math.round(((stageIdx + 1) / LIFECYCLE_STAGES.length) * 100) : 100;

  const mobileTabs = [
    { key: 'photos', label: 'Photos', icon: 'bi-images' },
    { key: 'timeline', label: 'Steps', icon: 'bi-clock-history', count: complaint.history.length },
    { key: 'map', label: 'Map', icon: 'bi-geo-alt' },
    ...(canCitizenVerify || canActAsStaff || !user
      ? [{ key: 'actions', label: canCitizenVerify ? 'Verify' : 'Action', icon: 'bi-sliders' }]
      : []),
  ];

  const evidenceBlock = (
    <div className="card civic-card p-3 p-lg-4 mb-3">
      <h2 className="h6 fw-bold mb-3">Before &amp; After Evidence</h2>
      <div className="row g-3">
        <div className="col-md-6">
          <div className="evidence-box-before p-3 h-100">
            <span className="badge bg-warning text-dark mb-2">
              Citizen ({reportImages.length})
            </span>
            {reportImages.length === 0 ? (
              <p className="text-muted small mb-0">No photos attached.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {reportImages.map((img) => (
                  <img
                    key={img.id}
                    src={resolveMediaUrl(img.image)}
                    alt="Citizen problem submission"
                    className="complaint-thumb"
                    onClick={() =>
                      setLightboxImage({
                        url: resolveMediaUrl(img.image),
                        label: 'Citizen Photo',
                      })
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-md-6">
          <div className="evidence-box-after p-3 h-100">
            <span className="badge bg-success mb-2">
              Backup Proof ({resolutionImages.length})
            </span>
            {resolutionImages.length === 0 ? (
              <p className="text-muted small mb-0">Awaiting resolution photo.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {resolutionImages.map((img) => (
                  <div key={img.id}>
                    <img
                      src={resolveMediaUrl(img.image)}
                      alt="Authority backup proof"
                      className="complaint-thumb"
                      onClick={() =>
                        setLightboxImage({
                          url: resolveMediaUrl(img.image),
                          label: `Backup Proof (${img.uploaded_by_name})`,
                        })
                      }
                    />
                    <div className="small text-muted mt-1">{img.uploaded_by_name}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const mapBlock = (
    <div className="card civic-card p-3 p-lg-4 mb-3">
      <p className="small mb-2">{complaint.description}</p>
      <div className="small text-muted mb-2">
        <i className="bi bi-geo-alt-fill text-danger me-1" />
        {complaint.address_text || `${complaint.latitude}, ${complaint.longitude}`}
      </div>
      <ComplaintMap
        center={[Number(complaint.latitude), Number(complaint.longitude)]}
        complaints={[complaint]}
        height="240px"
      />
    </div>
  );

  const timelineBlock = (
    <div className="card civic-card p-3 p-lg-4 mb-3">
      <h2 className="h6 fw-bold mb-3">Audit Timeline</h2>
      {complaint.history.map((item) => (
        <div key={item.id} className="timeline-item pb-3">
          <div className="d-flex justify-content-between align-items-center gap-1">
            <StatusBadge status={item.to_status} />
            <span className="small text-muted">
              {new Date(item.created_at).toLocaleString()}
            </span>
          </div>
          <div className="small text-muted mt-1">
            {item.changed_by_name} · {item.changed_by_role}
          </div>
          {item.note && (
            <div className="small mt-1 p-2 rounded border bg-body-tertiary">{item.note}</div>
          )}
        </div>
      ))}
    </div>
  );

  const actionsBlock = (
    <div className="d-flex flex-column gap-3">
      {!user && (
        <div className="card civic-card p-3">
          <div className="fw-bold small mb-1">Public View</div>
          <p className="small text-muted mb-2">Sign in to verify or manage this ticket.</p>
          <div className="d-flex gap-2">
            <Link to="/login" className="btn btn-primary btn-sm">
              Sign in
            </Link>
            <Link to="/register" className="btn btn-outline-primary btn-sm">
              Register
            </Link>
          </div>
        </div>
      )}

      {canCitizenVerify && (
        <div className="card civic-card border-success p-3">
          <div className="fw-bold small text-success mb-2">Confirm Resolution</div>
          <button
            className="btn btn-success w-100 mb-2 fw-semibold"
            onClick={() =>
              runAction(
                () => api.post(`/complaints/${id}/verify/`, { note: 'Confirmed fixed.' }),
                'Complaint marked VERIFIED.'
              )
            }
          >
            Confirm Issue Fixed
          </button>
          <div className="input-group input-group-sm">
            <input
              type="text"
              className="form-control"
              placeholder="Not fixed? Reason..."
              value={reopenNote}
              onChange={(e) => setReopenNote(e.target.value)}
            />
            <button
              className="btn btn-outline-danger"
              onClick={() =>
                runAction(
                  () => api.post(`/complaints/${id}/reopen/`, { note: reopenNote }),
                  'Complaint reopened.'
                )
              }
            >
              Reopen
            </button>
          </div>
        </div>
      )}

      {canActAsStaff && (
        <>
          {complaint.ai_prediction && (
            <div className="ai-banner p-3">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="small fw-bold text-primary">
                  <i className="bi bi-stars me-1" />
                  AI ({Math.round(complaint.ai_prediction.confidence * 100)}%)
                </span>
                <span className="badge bg-secondary-subtle text-body border">
                  {complaint.ai_prediction.staff_decision}
                </span>
              </div>
              <div className="small mb-2">
                {complaint.ai_prediction.predicted_category_name} ·{' '}
                <PriorityBadge priority={complaint.ai_prediction.predicted_priority} />
              </div>
              {complaint.ai_prediction.staff_decision === 'PENDING' && (
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm flex-grow-1"
                    onClick={() => reviewAi('ACCEPTED')}
                  >
                    Accept AI
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => reviewAi('OVERRIDDEN')}
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          )}

          {isResolvable && (
            <div className="card civic-card evidence-box-after p-3">
              <div className="fw-bold small text-success mb-2">
                <i className="bi bi-camera-fill me-1" />
                Send Backup Photo &amp; Resolve
              </div>
              <textarea
                className="form-control form-control-sm mb-2"
                rows={2}
                placeholder="Resolution note..."
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
              />
              <input
                type="file"
                className="form-control form-control-sm mb-2"
                accept="image/*"
                multiple
                onChange={(e) => setResolutionFiles(e.target.files)}
              />
              {resolutionPreviews.length > 0 && (
                <div className="row g-2 mb-2">
                  {resolutionPreviews.map((p) => (
                    <div className="col-4" key={p.url}>
                      <img
                        src={p.url}
                        alt={p.name}
                        className="w-100 rounded border"
                        style={{ height: 56, objectFit: 'cover' }}
                      />
                    </div>
                  ))}
                </div>
              )}
              <button
                className="btn btn-success btn-sm w-100 fw-semibold"
                onClick={() => {
                  const fd = new FormData();
                  fd.append('resolution_note', resolutionNote);
                  Array.from(resolutionFiles).forEach((f) => fd.append('images', f));
                  return runAction(
                    () =>
                      api.post(`/complaints/${id}/resolve/`, fd, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                      }),
                    'Backup proof photo sent.'
                  );
                }}
              >
                Send Backup Photo
              </button>
            </div>
          )}

          <CollapsibleSection title="Workflow & Assignment" icon="bi-sliders" defaultOpen={false}>
            {complaint.status === 'SUBMITTED' && (
              <button
                className="btn btn-outline-info btn-sm w-100 mb-2"
                onClick={() =>
                  runAction(
                    () =>
                      api.post(`/complaints/${id}/transition/`, {
                        to_status: 'TRIAGED',
                        note: 'Triaged by authority.',
                      }),
                    'Complaint triaged.'
                  )
                }
              >
                Mark Triaged
              </button>
            )}

            {isResolvable && (
              <div className="mb-2">
                {user.role === 'ADMIN' && (
                  <select
                    className="form-select form-select-sm mb-2"
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  className="form-select form-select-sm mb-2"
                  value={selectedStaff}
                  onChange={(e) => setSelectedStaff(e.target.value)}
                >
                  <option value="">Select staff...</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
                <button
                  className="btn btn-primary btn-sm w-100"
                  disabled={!selectedStaff}
                  onClick={() =>
                    runAction(
                      () =>
                        api.post(`/complaints/${id}/assign/`, {
                          department: selectedDept,
                          assigned_to: selectedStaff,
                          note: assignNote,
                        }),
                      'Complaint assigned.'
                    )
                  }
                >
                  Assign Staff
                </button>
              </div>
            )}

            {complaint.status === 'ASSIGNED' && (
              <button
                className="btn btn-warning btn-sm w-100 mb-2"
                onClick={() =>
                  runAction(
                    () =>
                      api.post(`/complaints/${id}/transition/`, {
                        to_status: 'IN_PROGRESS',
                        note: 'Field work started.',
                      }),
                    'Moved to IN_PROGRESS.'
                  )
                }
              >
                Start Work
              </button>
            )}

            {['SUBMITTED', 'TRIAGED', 'ASSIGNED'].includes(complaint.status) && (
              <div className="input-group input-group-sm">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Rejection reason..."
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                />
                <button
                  className="btn btn-outline-danger"
                  onClick={() =>
                    runAction(
                      () =>
                        api.post(`/complaints/${id}/transition/`, {
                          to_status: 'REJECTED',
                          note: rejectNote,
                        }),
                      'Complaint rejected.'
                    )
                  }
                >
                  Reject
                </button>
              </div>
            )}
          </CollapsibleSection>

          {['SUBMITTED', 'TRIAGED'].includes(complaint.status) && duplicates.length > 0 && (
            <CollapsibleSection
              title="Duplicate Candidates"
              icon="bi-intersect"
              badge={duplicates.length}
            >
              {duplicates.map((dup) => (
                <div
                  key={dup.id}
                  className="d-flex justify-content-between align-items-center border-bottom py-2 small"
                >
                  <span>
                    <Link to={`/complaints/${dup.id}`} className="fw-semibold">
                      {dup.tracking_code}
                    </Link>{' '}
                    ({dup.distance_meters} m)
                  </span>
                  <button
                    className="btn btn-outline-secondary btn-sm py-0"
                    onClick={() =>
                      runAction(
                        () =>
                          api.post(`/complaints/${id}/transition/`, {
                            to_status: 'DUPLICATE',
                            duplicate_of: dup.id,
                            note: `Duplicate of ${dup.tracking_code}`,
                          }),
                        `Linked to ${dup.tracking_code}.`
                      )
                    }
                  >
                    Link
                  </button>
                </div>
              ))}
            </CollapsibleSection>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="container py-3 py-lg-4">
      <div className={`card civic-card status-accent-${complaint.status} p-3 p-lg-4 mb-3`}>
        <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
          <div className="min-w-0">
            <div className="d-flex flex-wrap align-items-center gap-1 mb-1">
              <span className="badge bg-dark-subtle text-body border">{complaint.tracking_code}</span>
              <StatusBadge status={complaint.status} />
              <PriorityBadge priority={complaint.priority} />
            </div>
            <h1 className="h5 fw-bold mb-1">{complaint.title}</h1>
            <div className="small text-muted">
              {complaint.category_name} · {complaint.department_name}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm flex-shrink-0"
            onClick={() => loadComplaint(false)}
            aria-label="Sync complaint"
          >
            <i className="bi bi-arrow-clockwise" />
          </button>
        </div>

        {/* Compact progress bar on phone */}
        <div className="d-md-none mt-2">
          <div className="d-flex justify-content-between small mb-1">
            <span className="fw-semibold">
              {stageIdx >= 0
                ? `Step ${stageIdx + 1}/${LIFECYCLE_STAGES.length}: ${LIFECYCLE_STAGES[stageIdx].label}`
                : complaint.status}
            </span>
            <span className="text-muted">{progressPct}%</span>
          </div>
          <div className="mobile-progress-bar">
            <div className="mobile-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* Full stepper on tablet/desktop */}
        {stageIdx >= 0 && (
          <div className="stepper-grid d-none d-md-grid mt-3">
            {LIFECYCLE_STAGES.map((stage, idx) => {
              const isDone = idx < stageIdx || (stage.key === 'VERIFIED' && complaint.status === 'VERIFIED');
              const isActive = idx === stageIdx && complaint.status !== 'VERIFIED';
              const stepLog = [...complaint.history].reverse().find((h) => h.to_status === stage.key);
              return (
                <div
                  key={stage.key}
                  className={`stepper-step ${isDone ? 'stepper-step-done' : ''} ${
                    isActive ? 'stepper-step-active' : ''
                  }`}
                >
                  <div className="d-flex align-items-center gap-2 small fw-bold">
                    <i
                      className={`bi ${isDone ? 'bi-check-circle-fill text-success' : stage.icon} ${
                        isActive ? 'text-primary' : ''
                      }`}
                    />
                    <span>{stage.label}</span>
                  </div>
                  <div className="small text-muted">
                    {stepLog ? stepLog.changed_by_name.split(' ')[0] : stage.sub}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {complaint.status === 'RESOLVED' && (
        <div className="alert alert-success py-2 small d-flex align-items-center gap-2 mb-3">
          <i className="bi bi-camera-fill" />
          <span>Backup proof photo ready — review &amp; verify below.</span>
        </div>
      )}

      {actionError && <div className="alert alert-danger py-2 small">{actionError}</div>}
      {actionMsg && <div className="alert alert-success py-2 small">{actionMsg}</div>}

      {/* Mobile tabbed view */}
      <div className="d-lg-none">
        <SegmentedTabs
          tabs={mobileTabs}
          activeKey={mobileSection}
          onChange={setMobileSection}
          className="mb-3"
        />
        {mobileSection === 'photos' && evidenceBlock}
        {mobileSection === 'timeline' && timelineBlock}
        {mobileSection === 'map' && mapBlock}
        {mobileSection === 'actions' && actionsBlock}
      </div>

      {/* Desktop 2-column view */}
      <div className="row g-4 d-none d-lg-flex">
        <div className="col-lg-7">
          {evidenceBlock}
          {mapBlock}
          {timelineBlock}
        </div>
        <div className="col-lg-5">{actionsBlock}</div>
      </div>

      {lightboxImage && (
        <div
          className="photo-lightbox-backdrop"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="text-center" style={{ maxWidth: '90vw', maxHeight: '90vh' }}>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.label}
              className="img-fluid rounded shadow-lg"
              style={{ maxHeight: '80vh' }}
            />
            <div className="text-white small mt-2">{lightboxImage.label}</div>
          </div>
        </div>
      )}
    </div>
  );
}
