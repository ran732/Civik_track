import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import ComplaintCard from '../components/ComplaintCard';
import ComplaintMap from '../components/ComplaintMap';
import SegmentedTabs from '../components/SegmentedTabs';

const ACTIVE_STATUSES = new Set(['SUBMITTED', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS']);
const FIXED_STATUSES = new Set(['RESOLVED', 'VERIFIED']);

export default function LandingPage() {
  const [summary, setSummary] = useState(null);
  const [categories, setCategories] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [statusBucket, setStatusBucket] = useState('all');
  const [mobileView, setMobileView] = useState('list');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMeta = () => {
      Promise.all([api.get('/public/summary/'), api.get('/categories/')])
        .then(([sumRes, catRes]) => {
          setSummary(sumRes.data);
          setCategories(catRes.data.results || catRes.data);
        })
        .catch(() => {});
    };
    fetchMeta();
    const timer = setInterval(fetchMeta, 20000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const fetchComplaints = (silent = false) => {
      if (!silent) setLoading(true);
      api
        .get('/complaints/', {
          params: {
            scope: 'public',
            ...(selectedCategory ? { category: selectedCategory } : {}),
            ...(search.trim() ? { search: search.trim() } : {}),
          },
        })
        .then((res) => setComplaints(res.data.results || res.data))
        .catch(() => setComplaints([]))
        .finally(() => {
          if (!silent) setLoading(false);
        });
    };
    fetchComplaints(false);
    const timer = setInterval(() => fetchComplaints(true), 20000);
    return () => clearInterval(timer);
  }, [selectedCategory, search]);

  const visibleComplaints = complaints.filter((c) => {
    if (statusBucket === 'active') return ACTIVE_STATUSES.has(c.status);
    if (statusBucket === 'fixed') return FIXED_STATUSES.has(c.status);
    return true;
  });

  const mapCenter =
    visibleComplaints.length > 0
      ? [Number(visibleComplaints[0].latitude), Number(visibleComplaints[0].longitude)]
      : [28.613939, 77.209021];

  const categoryTabs = [
    { key: '', label: 'All' },
    ...categories.map((c) => ({ key: c.id, label: c.name })),
  ];

  return (
    <div>
      {/* Compact mobile summary header */}
      <section className="mobile-compact-hero py-3 d-lg-none">
        <div className="container">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fw-bold small">
              <i className="bi bi-broadcast text-info me-1" />
              Live City Issues
            </span>
            <Link to="/login" className="btn btn-info btn-sm text-dark fw-semibold py-0 px-2">
              Sign In
            </Link>
          </div>
          <div className="row g-2">
            <div className="col-4">
              <button
                type="button"
                onClick={() => setStatusBucket('all')}
                className={`civic-step-card p-2 w-100 text-center text-white ${
                  statusBucket === 'all' ? 'border-info' : ''
                }`}
              >
                <div className="fw-bold">{summary ? summary.total_reports : '—'}</div>
                <div style={{ fontSize: '0.7rem' }} className="opacity-75">
                  Reports
                </div>
              </button>
            </div>
            <div className="col-4">
              <button
                type="button"
                onClick={() => setStatusBucket('active')}
                className={`civic-step-card p-2 w-100 text-center text-white ${
                  statusBucket === 'active' ? 'border-warning' : ''
                }`}
              >
                <div className="fw-bold text-warning">
                  {summary ? summary.active_reports : '—'}
                </div>
                <div style={{ fontSize: '0.7rem' }} className="opacity-75">
                  Active
                </div>
              </button>
            </div>
            <div className="col-4">
              <button
                type="button"
                onClick={() => setStatusBucket('fixed')}
                className={`civic-step-card p-2 w-100 text-center text-white ${
                  statusBucket === 'fixed' ? 'border-success' : ''
                }`}
              >
                <div className="fw-bold text-success">
                  {summary ? summary.resolved_reports : '—'}
                </div>
                <div style={{ fontSize: '0.7rem' }} className="opacity-75">
                  Fixed
                </div>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Desktop hero */}
      <section className="civic-hero py-5 d-none d-lg-block">
        <div className="container">
          <div className="row align-items-center g-4">
            <div className="col-lg-7">
              <span className="badge civic-hero-badge rounded-pill px-3 py-1 mb-2 small">
                <i className="bi bi-broadcast me-1" />
                Live City Issues
              </span>
              <h1 className="display-5 fw-bold mb-2">Report Issues. Track Repairs.</h1>
              <p className="text-light opacity-75 mb-4">
                Browse live neighborhood reports without signing in, or authenticate to submit
                photos and verify repairs.
              </p>
              <div className="d-flex gap-2">
                <Link to="/explore" className="btn btn-info text-dark fw-semibold px-3">
                  <i className="bi bi-geo-alt-fill me-1" />
                  City Map
                </Link>
                <Link to="/login" className="btn btn-outline-light px-3">
                  Sign In
                </Link>
                <Link to="/register" className="btn btn-outline-info px-3">
                  Register
                </Link>
              </div>
            </div>

            <div className="col-lg-5">
              <div className="row g-2">
                <div className="col-4">
                  <button
                    type="button"
                    onClick={() => setStatusBucket('all')}
                    className={`civic-step-card civic-interactive p-3 w-100 text-center text-white ${
                      statusBucket === 'all' ? 'border-info' : ''
                    }`}
                  >
                    <div className="h4 fw-bold mb-0">{summary ? summary.total_reports : '—'}</div>
                    <div className="small text-light opacity-75">Reports</div>
                  </button>
                </div>
                <div className="col-4">
                  <button
                    type="button"
                    onClick={() => setStatusBucket('active')}
                    className={`civic-step-card civic-interactive p-3 w-100 text-center text-white ${
                      statusBucket === 'active' ? 'border-warning' : ''
                    }`}
                  >
                    <div className="h4 fw-bold text-warning mb-0">
                      {summary ? summary.active_reports : '—'}
                    </div>
                    <div className="small text-light opacity-75">Active</div>
                  </button>
                </div>
                <div className="col-4">
                  <button
                    type="button"
                    onClick={() => setStatusBucket('fixed')}
                    className={`civic-step-card civic-interactive p-3 w-100 text-center text-white ${
                      statusBucket === 'fixed' ? 'border-success' : ''
                    }`}
                  >
                    <div className="h4 fw-bold text-success mb-0">
                      {summary ? summary.resolved_reports : '—'}
                    </div>
                    <div className="small text-light opacity-75">Fixed</div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container py-3 py-lg-4">
        <div className="d-flex gap-2 align-items-center mb-2">
          <input
            type="search"
            className="form-control form-control-sm flex-grow-1"
            placeholder="Search code or street..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="btn-group btn-group-sm d-lg-none flex-shrink-0" role="group">
            <button
              type="button"
              className={`btn ${mobileView === 'list' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setMobileView('list')}
            >
              List
            </button>
            <button
              type="button"
              className={`btn ${mobileView === 'map' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setMobileView('map')}
            >
              Map
            </button>
          </div>
        </div>

        <SegmentedTabs
          tabs={categoryTabs}
          activeKey={selectedCategory}
          onChange={setSelectedCategory}
          className="mb-3"
        />

        <div className="row g-3">
          <div className={`col-lg-6 ${mobileView === 'map' ? 'd-block' : 'd-none d-lg-block'}`}>
            <div className="card civic-card p-2">
              <ComplaintMap center={mapCenter} complaints={visibleComplaints} height="360px" zoom={13} />
            </div>
          </div>

          <div className={`col-lg-6 ${mobileView === 'list' ? 'd-block' : 'd-none d-lg-block'}`}>
            <div className="d-flex flex-column gap-2">
              {loading ? (
                <div className="text-center py-4">
                  <div className="spinner-border text-primary" role="status" />
                </div>
              ) : visibleComplaints.length === 0 ? (
                <div className="card civic-card p-4 text-center text-muted small">
                  No matching reports.
                </div>
              ) : (
                visibleComplaints.map((c) => <ComplaintCard key={c.id} complaint={c} />)
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
