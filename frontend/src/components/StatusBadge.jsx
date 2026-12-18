const STATUS_META = {
  SUBMITTED: { cls: 'bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle', icon: 'bi-send' },
  TRIAGED: { cls: 'bg-info-subtle text-info-emphasis border border-info-subtle', icon: 'bi-funnel' },
  ASSIGNED: { cls: 'bg-primary-subtle text-primary-emphasis border border-primary-subtle', icon: 'bi-person-badge' },
  IN_PROGRESS: { cls: 'bg-warning-subtle text-warning-emphasis border border-warning', icon: 'bi-tools' },
  RESOLVED: { cls: 'bg-success text-white', icon: 'bi-camera-fill' },
  VERIFIED: { cls: 'bg-teal text-white', style: { backgroundColor: '#0f766e' }, icon: 'bi-patch-check-fill' },
  REJECTED: { cls: 'bg-danger text-white', icon: 'bi-x-octagon-fill' },
  DUPLICATE: { cls: 'bg-purple text-white', style: { backgroundColor: '#7c3aed' }, icon: 'bi-intersect' },
};

const PRIORITY_META = {
  LOW: { cls: 'bg-secondary-subtle text-secondary-emphasis border', icon: 'bi-arrow-down-circle' },
  MEDIUM: { cls: 'bg-info-subtle text-info-emphasis border', icon: 'bi-dash-circle' },
  HIGH: { cls: 'bg-warning text-dark', icon: 'bi-exclamation-circle-fill' },
  CRITICAL: { cls: 'bg-danger text-white', icon: 'bi-lightning-fill' },
};

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { cls: 'bg-secondary text-white', icon: 'bi-circle' };
  return (
    <span className={`badge d-inline-flex align-items-center gap-1 ${meta.cls}`} style={meta.style}>
      <i className={`bi ${meta.icon}`} />
      {status?.replace('_', ' ')}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const meta = PRIORITY_META[priority] || { cls: 'bg-secondary text-white', icon: 'bi-circle' };
  return (
    <span className={`badge d-inline-flex align-items-center gap-1 ${meta.cls}`}>
      <i className={`bi ${meta.icon}`} />
      {priority}
    </span>
  );
}
