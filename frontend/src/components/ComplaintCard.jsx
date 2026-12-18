import { Link } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from './StatusBadge';

export default function ComplaintCard({
  complaint,
  showPriority = true,
  actionLabel = null,
}) {
  const isResolved = complaint.status === 'RESOLVED';

  return (
    <Link
      to={`/complaints/${complaint.id}`}
      className={`card civic-card civic-interactive status-accent-${complaint.status} p-3 text-decoration-none text-body d-block`}
    >
      <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
        <div className="fw-bold small text-truncate">{complaint.title}</div>
        <StatusBadge status={complaint.status} />
      </div>

      <div className="d-flex justify-content-between align-items-center gap-2 small text-muted">
        <span className="text-truncate">
          {complaint.category_name}
          {complaint.address_text ? ` · ${complaint.address_text}` : ''}
        </span>
        {complaint.distance_meters !== undefined ? (
          <span className="flex-shrink-0 fw-semibold">{complaint.distance_meters} m</span>
        ) : showPriority ? (
          <span className="flex-shrink-0">
            <PriorityBadge priority={complaint.priority} />
          </span>
        ) : null}
      </div>

      {(isResolved || actionLabel) && (
        <div className="d-flex justify-content-between align-items-center mt-2 pt-2 border-top small">
          <span className={isResolved ? 'text-success fw-semibold' : 'text-muted'}>
            {isResolved ? (
              <>
                <i className="bi bi-camera-fill me-1" />
                Backup proof ready
              </>
            ) : (
              complaint.tracking_code
            )}
          </span>
          <span className={`fw-semibold ${isResolved ? 'text-success' : 'text-primary'}`}>
            {actionLabel || (isResolved ? 'Verify →' : 'Open →')}
          </span>
        </div>
      )}
    </Link>
  );
}
