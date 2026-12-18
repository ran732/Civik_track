import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import ComplaintCard from '../components/ComplaintCard';
import SegmentedTabs from '../components/SegmentedTabs';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function AuthorityDashboardPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('department');
  const [complaints, setComplaints] = useState([]);
  const [myQueue, setMyQueue] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadQueues = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    Promise.all([api.get('/complaints/'), api.get('/assignments/my-queue/')])
      .then(([deptRes, queueRes]) => {
        setComplaints(deptRes.data.results || deptRes.data);
        setMyQueue(queueRes.data.results || queueRes.data);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadQueues(false);
    const timer = setInterval(() => loadQueues(true), 20000);
    return () => clearInterval(timer);
  }, [loadQueues]);

  const now = new Date();
  const closedSet = new Set(['RESOLVED', 'VERIFIED', 'REJECTED', 'DUPLICATE']);
  const openCount = complaints.filter((c) => !closedSet.has(c.status)).length;
  const overdueCount = complaints.filter(
    (c) => c.due_at && !closedSet.has(c.status) && new Date(c.due_at) < now
  ).length;

  const baseRows = tab === 'mine' ? myQueue.map((item) => item.complaint) : complaints;
  const rows = baseRows.filter((c) => {
    if (statusFilter && c.status !== statusFilter) return false;
    if (overdueOnly && !(c.due_at && !closedSet.has(c.status) && new Date(c.due_at) < now)) {
      return false;
    }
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

  const queueTabs = [
    { key: 'department', label: 'Department', count: complaints.length },
    { key: 'mine', label: 'My Tasks', count: myQueue.length },
  ];

  return (
    <div className="container py-3 py-lg-4">
      <div className="d-flex justify-content-between align-items-center mb-3 gap-2">
        <div>
          <h1 className="h5 fw-bold mb-0">Authority Queue</h1>
          <div className="small text-muted">{user.department_name || 'Division'}</div>
        </div>
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm"
          onClick={() => loadQueues(false)}
          aria-label="Refresh queue"
        >
          <i className="bi bi-arrow-clockwise" />
        </button>
      </div>

      <div className="row g-2 mb-3">
        <div className="col-4">
          <button
            type="button"
            onClick={() => {
              setTab('department');
              setOverdueOnly(false);
              setStatusFilter('');
            }}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              tab === 'department' && !overdueOnly ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold mb-0">{openCount}</div>
            <div className="small text-muted">Open</div>
          </button>
        </div>
        <div className="col-4">
          <button
            type="button"
            onClick={() => {
              setTab('department');
              setOverdueOnly((p) => !p);
            }}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              overdueOnly ? 'civic-kpi-active' : ''
            }`}
          >
            <div className={`h5 fw-bold mb-0 ${overdueCount > 0 ? 'text-danger' : ''}`}>
              {overdueCount}
            </div>
            <div className="small text-muted">Overdue</div>
          </button>
        </div>
        <div className="col-4">
          <button
            type="button"
            onClick={() => {
              setTab('mine');
              setOverdueOnly(false);
            }}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              tab === 'mine' ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold text-primary mb-0">{myQueue.length}</div>
            <div className="small text-muted">Mine</div>
          </button>
        </div>
      </div>

      <div className="d-flex gap-2 mb-2">
        <input
          type="search"
          className="form-control form-control-sm"
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="form-select form-select-sm w-auto"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="TRIAGED">Triaged</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
          <option value="VERIFIED">Verified</option>
        </select>
      </div>

      <SegmentedTabs tabs={queueTabs} activeKey={tab} onChange={setTab} className="mb-3" />

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status" />
        </div>
      ) : (
        <>
          <div className="d-md-none d-flex flex-column gap-2">
            {rows.length === 0 ? (
              <div className="card civic-card p-4 text-center text-muted small">
                No complaints in this queue.
              </div>
            ) : (
              rows.map((c) => <ComplaintCard key={c.id} complaint={c} />)
            )}
          </div>

          <div className="card civic-card overflow-hidden d-none d-md-block">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Issue</th>
                    <th>Category</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>SLA Due</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-4">
                        No complaints in this queue.
                      </td>
                    </tr>
                  ) : (
                    rows.map((c) => {
                      const isOverdue =
                        c.due_at && !closedSet.has(c.status) && new Date(c.due_at) < now;
                      return (
                        <tr key={c.id}>
                          <td className="fw-semibold small">{c.tracking_code}</td>
                          <td>
                            <div className="fw-semibold small">{c.title}</div>
                            <div className="text-muted small">{c.address_text}</div>
                          </td>
                          <td className="small">{c.category_name}</td>
                          <td>
                            <PriorityBadge priority={c.priority} />
                          </td>
                          <td>
                            <StatusBadge status={c.status} />
                          </td>
                          <td className={`small ${isOverdue ? 'text-danger fw-bold' : ''}`}>
                            {c.due_at ? new Date(c.due_at).toLocaleDateString() : '-'}
                            {isOverdue && ' (Overdue)'}
                          </td>
                          <td className="text-end">
                            <Link to={`/complaints/${c.id}`} className="btn btn-outline-primary btn-sm">
                              Manage
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
