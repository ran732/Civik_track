import { useState } from 'react';

export default function CollapsibleSection({
  title,
  icon,
  badge = null,
  defaultOpen = false,
  children,
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="card civic-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="btn w-100 d-flex justify-content-between align-items-center p-3 text-start border-0 bg-transparent"
        aria-expanded={open}
      >
        <span className="fw-bold small d-flex align-items-center gap-2">
          {icon && <i className={`bi ${icon} text-primary`} />}
          <span>{title}</span>
          {badge !== null && (
            <span className="badge bg-secondary-subtle text-body border">{badge}</span>
          )}
        </span>
        <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'} text-muted`} />
      </button>
      {open && <div className="px-3 pb-3 pt-1 border-top">{children}</div>}
    </div>
  );
}
