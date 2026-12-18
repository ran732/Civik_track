import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import ComplaintCard from '../components/ComplaintCard';
import SegmentedTabs from '../components/SegmentedTabs';

const STATUS_CHIPS = [
  { key: '', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'RESOLVED', label: 'Verify' },
  { key: 'VERIFIED', label: 'Closed' },
];

const ACTIVE_SET = new Set(['SUBMITTED', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS']);

export default function MyComplaintsPage() {
  const [complaints, setComplaints] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadComplaints = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    api
      .get('/complaints/')
      .then((res) => setComplaints(res.data.results || res.data))
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadComplaints(false);
    const timer = setInterval(() => loadComplaints(true), 20000);
    return () => clearInterval(timer);
  }, [loadComplaints]);

  const activeCount = complaints.filter((c) => ACTIVE_SET.has(c.status)).length;
  const needsVerificationCount = complaints.filter((c) => c.status === 'RESOLVED').length;
  const verifiedCount = complaints.filter((c) => c.status === 'VERIFIED').length;

  const visibleComplaints = complaints.filter((c) => {
    if (statusFilter === 'ACTIVE' && !ACTIVE_SET.has(c.status)) return false;
    if (statusFilter && statusFilter !== 'ACTIVE' && c.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.tracking_code.toLowerCase().includes(q) ||
        (c.address_text || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="container py-3 py-lg-4">
      <div className="d-flex justify-content-between align-items-center mb-3 gap-2">
        <h1 className="h5 fw-bold mb-0">My Reported Complaints</h1>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={() => loadComplaints(false)}
            aria-label="Refresh complaints"
          >
            <i className="bi bi-arrow-clockwise" />
          </button>
          <Link to="/report" className="btn btn-primary btn-sm px-3 d-none d-lg-inline-block">
            <i className="bi bi-plus-lg me-1" />
            Report
          </Link>
        </div>
      </div>

      <div className="row g-2 mb-3">
        <div className="col-4">
          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'ACTIVE' ? '' : 'ACTIVE'))}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              statusFilter === 'ACTIVE' ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold mb-0">{activeCount}</div>
            <div className="small text-muted">Active</div>
          </button>
        </div>
        <div className="col-4">
          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'RESOLVED' ? '' : 'RESOLVED'))}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              statusFilter === 'RESOLVED' ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold text-success mb-0">{needsVerificationCount}</div>
            <div className="small text-muted">Verify</div>
          </button>
        </div>
        <div className="col-4">
          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'VERIFIED' ? '' : 'VERIFIED'))}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              statusFilter === 'VERIFIED' ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold mb-0">{verifiedCount}</div>
            <div className="small text-muted">Closed</div>
          </button>
        </div>
      </div>

      <input
        type="search"
        className="form-control form-control-sm mb-2"
        placeholder="Search code or title..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <SegmentedTabs
        tabs={STATUS_CHIPS}
        activeKey={statusFilter}
        onChange={setStatusFilter}
        className="mb-3"
      />

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status" />
        </div>
      ) : visibleComplaints.length === 0 ? (
        <div className="card civic-card p-4 text-center">
          <p className="text-muted small mb-2">No complaints here.</p>
          <div>
            <Link to="/report" className="btn btn-primary btn-sm">
              Submit Report
            </Link>
          </div>
        </div>
      ) : (
        <div className="row g-2 g-md-3">
          {visibleComplaints.map((c) => (
            <div className="col-md-6" key={c.id}>
              <ComplaintCard complaint={c} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
