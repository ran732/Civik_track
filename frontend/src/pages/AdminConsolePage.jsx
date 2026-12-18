import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import CollapsibleSection from '../components/CollapsibleSection';
import ComplaintCard from '../components/ComplaintCard';
import SegmentedTabs from '../components/SegmentedTabs';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function AdminConsolePage() {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('complaints');
  const [complaints, setComplaints] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [users, setUsers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [deptForm, setDeptForm] = useState({ name: '', description: '', default_sla_hours: 48 });
  const [catForm, setCatForm] = useState({
    name: '',
    default_department: '',
    default_priority: 'MEDIUM',
    sla_hours: 48,
  });
  const [staffForm, setStaffForm] = useState({
    full_name: '',
    email: '',
    role: 'STAFF',
    department: '',
    password: '',
  });
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [compRes, dRes, cRes, uRes] = await Promise.all([
        api.get('/complaints/'),
        api.get('/departments/'),
        api.get('/categories/'),
        api.get('/users/'),
      ]);
      const depts = dRes.data.results || dRes.data;
      setComplaints(compRes.data.results || compRes.data);
      setDepartments(depts);
      setCategories(cRes.data.results || cRes.data);
      setUsers(uRes.data.results || uRes.data);
      if (depts.length > 0) {
        setCatForm((p) => ({ ...p, default_department: p.default_department || depts[0].id }));
        setStaffForm((p) => ({ ...p, department: p.department || depts[0].id }));
      }
    } catch {
      if (!silent) setError('Failed to load administration data.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
    const timer = setInterval(() => loadAll(true), 20000);
    return () => clearInterval(timer);
  }, [loadAll]);

  const handleAction = async (fn, successMsg) => {
    setError('');
    setFeedback('');
    try {
      await fn();
      setFeedback(successMsg);
      await loadAll(true);
    } catch (err) {
      const data = err.response?.data;
      setError(
        data && typeof data === 'object'
          ? Object.values(data).flat().join(' ')
          : 'Operation failed.'
      );
    }
  };

  const createDepartment = (e) => {
    e.preventDefault();
    handleAction(async () => {
      await api.post('/departments/', deptForm);
      setDeptForm({ name: '', description: '', default_sla_hours: 48 });
    }, 'Department created.');
  };

  const createCategory = (e) => {
    e.preventDefault();
    handleAction(async () => {
      await api.post('/categories/', catForm);
      setCatForm((p) => ({ ...p, name: '' }));
    }, 'Issue category created.');
  };

  const createUser = (e) => {
    e.preventDefault();
    handleAction(async () => {
      await api.post('/users/', {
        ...staffForm,
        department: staffForm.role === 'STAFF' ? staffForm.department : null,
      });
      setStaffForm((p) => ({ ...p, full_name: '', email: '', password: '' }));
    }, 'User account provisioned.');
  };

  const now = new Date();
  const closedStatuses = ['RESOLVED', 'VERIFIED', 'REJECTED', 'DUPLICATE'];
  const overdueCount = complaints.filter(
    (c) => c.due_at && !closedStatuses.includes(c.status) && new Date(c.due_at) < now
  ).length;
  const resolvedCount = complaints.filter((c) => ['RESOLVED', 'VERIFIED'].includes(c.status)).length;

  const filteredComplaints = complaints.filter((c) => {
    if (statusFilter === 'FIXED' && !['RESOLVED', 'VERIFIED'].includes(c.status)) return false;
    if (statusFilter && statusFilter !== 'FIXED' && c.status !== statusFilter) return false;
    if (overdueOnly && !(c.due_at && !closedStatuses.includes(c.status) && new Date(c.due_at) < now)) {
      return false;
    }
    if (deptFilter && c.department !== deptFilter) return false;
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

  const filteredUsers = users.filter((u) => (!roleFilter ? true : u.role === roleFilter));

  const adminTabs = [
    { key: 'complaints', label: 'Complaints', icon: 'bi-inboxes', count: complaints.length },
    { key: 'departments', label: 'Departments', icon: 'bi-building', count: departments.length },
    { key: 'categories', label: 'Categories', icon: 'bi-tags', count: categories.length },
    { key: 'users', label: 'Users', icon: 'bi-people', count: users.length },
  ];

  return (
    <div className="container py-3 py-lg-4">
      <div className="d-flex justify-content-between align-items-center mb-3 gap-2">
        <div>
          <h1 className="h4 fw-bold mb-0">Municipal Operations &amp; Governance</h1>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={() => loadAll(false)}
            aria-label="Refresh admin data"
          >
            <i className="bi bi-arrow-clockwise" />
          </button>
          <Link to="/report" className="btn btn-primary btn-sm d-none d-md-inline-block">
            <i className="bi bi-plus-lg me-1" />
            Log Report
          </Link>
        </div>
      </div>

      {feedback && <div className="alert alert-success py-2 small">{feedback}</div>}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="row g-2 mb-3">
        <div className="col-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('complaints');
              setStatusFilter('');
              setOverdueOnly(false);
            }}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              activeTab === 'complaints' && !statusFilter && !overdueOnly ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold mb-0">{complaints.length}</div>
            <div style={{ fontSize: '0.72rem' }} className="text-muted">Total</div>
          </button>
        </div>
        <div className="col-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('complaints');
              setStatusFilter('');
              setOverdueOnly(true);
            }}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              activeTab === 'complaints' && overdueOnly ? 'civic-kpi-active' : ''
            }`}
          >
            <div className={`h5 fw-bold mb-0 ${overdueCount > 0 ? 'text-danger' : ''}`}>
              {overdueCount}
            </div>
            <div style={{ fontSize: '0.72rem' }} className="text-muted">Overdue</div>
          </button>
        </div>
        <div className="col-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('complaints');
              setOverdueOnly(false);
              setStatusFilter('FIXED');
            }}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              activeTab === 'complaints' && statusFilter === 'FIXED' ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold text-success mb-0">{resolvedCount}</div>
            <div style={{ fontSize: '0.72rem' }} className="text-muted">Fixed</div>
          </button>
        </div>
        <div className="col-3">
          <button
            type="button"
            onClick={() => setActiveTab('departments')}
            className={`civic-kpi-card civic-interactive w-100 text-center ${
              activeTab === 'departments' ? 'civic-kpi-active' : ''
            }`}
          >
            <div className="h5 fw-bold mb-0">{departments.length}</div>
            <div style={{ fontSize: '0.72rem' }} className="text-muted">Depts</div>
          </button>
        </div>
      </div>

      <SegmentedTabs
        tabs={adminTabs}
        activeKey={activeTab}
        onChange={setActiveTab}
        className="mb-3"
      />

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status" />
        </div>
      ) : activeTab === 'complaints' ? (
        <>
          <div className="row g-2 mb-3">
            <div className="col-md-4">
              <input
                type="search"
                className="form-control form-control-sm"
                placeholder="Search tracking code, title, street..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="col-6 col-md-4">
              <select
                className="form-select form-select-sm"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
              >
                <option value="">All depts</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-4">
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="FIXED">Resolved / Verified</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="TRIAGED">Triaged</option>
                <option value="ASSIGNED">Assigned</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="VERIFIED">Verified</option>
              </select>
            </div>
          </div>

          <div className="d-md-none d-flex flex-column gap-2">
            {filteredComplaints.length === 0 ? (
              <div className="card civic-card p-4 text-center text-muted small">
                No matching complaints.
              </div>
            ) : (
              filteredComplaints.map((c) => <ComplaintCard key={c.id} complaint={c} />)
            )}
          </div>

          <div className="card civic-card p-3 d-none d-md-block">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Tracking</th>
                    <th>Issue</th>
                    <th>Department</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>SLA Due</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredComplaints.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-4 small">
                        No complaints match your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredComplaints.map((c) => {
                      const isOverdue =
                        c.due_at && !closedStatuses.includes(c.status) && new Date(c.due_at) < now;
                      return (
                        <tr key={c.id}>
                          <td className="fw-semibold small">{c.tracking_code}</td>
                          <td>
                            <div className="fw-semibold small">{c.title}</div>
                            <div className="text-muted small">{c.address_text || c.category_name}</div>
                          </td>
                          <td className="small">{c.department_name}</td>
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
      ) : activeTab === 'departments' ? (
        <div className="d-flex flex-column gap-3">
          <CollapsibleSection title="Add Department" icon="bi-plus-circle">
            <form onSubmit={createDepartment} className="row g-2 pt-2">
              <div className="col-md-5">
                <input
                  className="form-control form-control-sm"
                  placeholder="Department name"
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-4">
                <input
                  className="form-control form-control-sm"
                  placeholder="Description"
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                />
              </div>
              <div className="col-6 col-md-2">
                <input
                  type="number"
                  min={1}
                  className="form-control form-control-sm"
                  value={deptForm.default_sla_hours}
                  onChange={(e) =>
                    setDeptForm({ ...deptForm, default_sla_hours: Number(e.target.value) })
                  }
                  required
                />
              </div>
              <div className="col-6 col-md-1">
                <button className="btn btn-primary btn-sm w-100">Add</button>
              </div>
            </form>
          </CollapsibleSection>

          <div className="d-flex flex-column gap-2">
            {departments.map((d) => (
              <div key={d.id} className="card civic-card p-3 d-flex flex-row justify-content-between align-items-center gap-2">
                <div className="min-w-0">
                  <div className="fw-bold small">{d.name}</div>
                  <div className="small text-muted">
                    {d.default_sla_hours}h SLA · {d.staff_count} staff
                  </div>
                </div>
                <button
                  className={`btn btn-sm ${d.is_active ? 'btn-outline-secondary' : 'btn-success'}`}
                  onClick={() =>
                    handleAction(
                      () => api.patch(`/departments/${d.id}/`, { is_active: !d.is_active }),
                      `Department ${d.is_active ? 'deactivated' : 'activated'}.`
                    )
                  }
                >
                  {d.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'categories' ? (
        <div className="d-flex flex-column gap-3">
          <CollapsibleSection title="Add Category" icon="bi-plus-circle">
            <form onSubmit={createCategory} className="row g-2 pt-2">
              <div className="col-md-4">
                <input
                  className="form-control form-control-sm"
                  placeholder="Category name"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-3">
                <select
                  className="form-select form-select-sm"
                  value={catForm.default_department}
                  onChange={(e) => setCatForm({ ...catForm, default_department: e.target.value })}
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 col-md-2">
                <select
                  className="form-select form-select-sm"
                  value={catForm.default_priority}
                  onChange={(e) => setCatForm({ ...catForm, default_priority: e.target.value })}
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <div className="col-6 col-md-3">
                <button className="btn btn-primary btn-sm w-100">Add Category</button>
              </div>
            </form>
          </CollapsibleSection>

          <div className="d-flex flex-column gap-2">
            {categories.map((c) => (
              <div key={c.id} className="card civic-card p-3 d-flex flex-row justify-content-between align-items-center gap-2">
                <div className="min-w-0">
                  <div className="fw-bold small">{c.name}</div>
                  <div className="small text-muted">
                    {c.default_department_name} · {c.sla_hours}h ·{' '}
                    <PriorityBadge priority={c.default_priority} />
                  </div>
                </div>
                <button
                  className={`btn btn-sm ${c.is_active ? 'btn-outline-secondary' : 'btn-success'}`}
                  onClick={() =>
                    handleAction(
                      () => api.patch(`/categories/${c.id}/`, { is_active: !c.is_active }),
                      `Category ${c.is_active ? 'disabled' : 'enabled'}.`
                    )
                  }
                >
                  {c.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          <CollapsibleSection title="Provision Staff / Admin" icon="bi-person-plus">
            <form onSubmit={createUser} className="row g-2 pt-2">
              <div className="col-md-3">
                <input
                  className="form-control form-control-sm"
                  placeholder="Full name"
                  value={staffForm.full_name}
                  onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-3">
                <input
                  type="email"
                  className="form-control form-control-sm"
                  placeholder="Email"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  required
                />
              </div>
              <div className="col-6 col-md-2">
                <select
                  className="form-select form-select-sm"
                  value={staffForm.role}
                  onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                >
                  <option value="STAFF">STAFF</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
              {staffForm.role === 'STAFF' && (
                <div className="col-6 col-md-2">
                  <select
                    className="form-select form-select-sm"
                    value={staffForm.department}
                    onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="col-8 col-md-2">
                <input
                  type="password"
                  minLength={8}
                  className="form-control form-control-sm"
                  placeholder="Password"
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  required
                />
              </div>
              <div className="col-4 col-md-12">
                <button className="btn btn-primary btn-sm">Create Account</button>
              </div>
            </form>
          </CollapsibleSection>

          <div className="d-flex justify-content-end">
            <select
              className="form-select form-select-sm w-auto"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="">All roles</option>
              <option value="CITIZEN">CITIZEN</option>
              <option value="STAFF">STAFF</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </div>

          <div className="d-flex flex-column gap-2">
            {filteredUsers.map((u) => (
              <div key={u.id} className="card civic-card p-3 d-flex flex-row justify-content-between align-items-center gap-2">
                <div className="min-w-0">
                  <div className="fw-bold small text-truncate">
                    {u.full_name} <span className="badge bg-info text-dark ms-1">{u.role}</span>
                  </div>
                  <div className="small text-muted text-truncate">
                    {u.email}
                    {u.department_name ? ` · ${u.department_name}` : ''}
                  </div>
                </div>
                <div className="d-flex gap-1 flex-shrink-0">
                  <button
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() =>
                      handleAction(
                        () => api.patch(`/users/${u.id}/`, { is_active: !u.is_active }),
                        `User ${u.is_active ? 'disabled' : 'enabled'}.`
                      )
                    }
                  >
                    {u.is_active ? 'Disable' : 'Enable'}
                  </button>
                  {currentUser?.id !== u.id && (
                    <button
                      className="btn btn-outline-danger btn-sm"
                      onClick={() =>
                        handleAction(() => api.delete(`/users/${u.id}/`), `User ${u.email} deleted.`)
                      }
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
