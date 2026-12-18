import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import ComplaintCard from '../components/ComplaintCard';
import ComplaintMap from '../components/ComplaintMap';
import SegmentedTabs from '../components/SegmentedTabs';
import { useAuth } from '../context/AuthContext';

export default function ExploreMapPage() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [center, setCenter] = useState([28.613939, 77.209021]);
  const [hasPickedCenter, setHasPickedCenter] = useState(false);
  const [radiusMeters, setRadiusMeters] = useState(2000);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [mobileTab, setMobileTab] = useState('map');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/categories/').then((res) => setCategories(res.data.results || res.data));
  }, []);

  const fetchMapComplaints = useCallback(
    (silent = false) => {
      if (!silent) setLoading(true);
      setError('');
      const load = nearbyOnly
        ? api.get('/complaints/nearby/', {
            params: {
              lat: center[0],
              lng: center[1],
              radius_m: radiusMeters,
              ...(categoryFilter ? { category: categoryFilter } : {}),
            },
          })
        : api.get('/complaints/', {
            params: {
              scope: 'public',
              ...(categoryFilter ? { category: categoryFilter } : {}),
              ...(search.trim() ? { search: search.trim() } : {}),
            },
          });

      load
        .then((res) => {
          const items = res.data.results || res.data;
          setComplaints(items);
          if (!nearbyOnly && !hasPickedCenter && items.length > 0) {
            setCenter([Number(items[0].latitude), Number(items[0].longitude)]);
          }
        })
        .catch(() => setError('Failed to load map complaints.'))
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [nearbyOnly, center, radiusMeters, categoryFilter, search, hasPickedCenter]
  );

  useEffect(() => {
    fetchMapComplaints(false);
    const timer = setInterval(() => fetchMapComplaints(true), 20000);
    return () => clearInterval(timer);
  }, [fetchMapComplaints]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCenter([
        Number(pos.coords.latitude.toFixed(6)),
        Number(pos.coords.longitude.toFixed(6)),
      ]);
      setHasPickedCenter(true);
      setNearbyOnly(true);
    });
  };

  const categoryTabs = [
    { key: '', label: 'All' },
    ...categories.map((c) => ({ key: c.id, label: c.name })),
  ];

  return (
    <div className="container py-3 py-lg-4">
      <div className="d-flex justify-content-between align-items-center mb-2 gap-2">
        <h1 className="h5 fw-bold mb-0">City Map</h1>
        <div className="d-flex gap-2">
          <button className="btn btn-outline-primary btn-sm" onClick={handleUseMyLocation}>
            <i className="bi bi-crosshair me-1" />
            Near Me
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showFilters ? 'btn-primary' : 'btn-outline-secondary'}`}
            onClick={() => setShowFilters((p) => !p)}
          >
            <i className="bi bi-sliders" />
          </button>
          <Link to={user ? '/report' : '/login'} className="btn btn-primary btn-sm d-none d-lg-inline-block">
            {user ? 'Report' : 'Sign In'}
          </Link>
        </div>
      </div>

      <div className="d-flex gap-2 mb-2">
        <input
          type="search"
          className="form-control form-control-sm"
          placeholder="Search street or code..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setNearbyOnly(false);
          }}
        />
        <div className="btn-group btn-group-sm d-lg-none flex-shrink-0">
          <button
            type="button"
            className={`btn ${mobileTab === 'map' ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setMobileTab('map')}
          >
            Map
          </button>
          <button
            type="button"
            className={`btn ${mobileTab === 'list' ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setMobileTab('list')}
          >
            List ({complaints.length})
          </button>
        </div>
      </div>

      {showFilters && (
        <div className="card civic-card p-3 mb-3">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="small fw-semibold">Radius: {radiusMeters} m</span>
            <div className="form-check form-switch mb-0">
              <input
                id="nearbyToggle"
                type="checkbox"
                className="form-check-input"
                checked={nearbyOnly}
                onChange={(e) => setNearbyOnly(e.target.checked)}
              />
              <label htmlFor="nearbyToggle" className="form-check-label small">
                Active
              </label>
            </div>
          </div>
          <input
            type="range"
            className="form-range mb-2"
            min="250"
            max="5000"
            step="250"
            value={radiusMeters}
            onChange={(e) => {
              setRadiusMeters(Number(e.target.value));
              setNearbyOnly(true);
            }}
          />
          <SegmentedTabs tabs={categoryTabs} activeKey={categoryFilter} onChange={setCategoryFilter} />
        </div>
      )}

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="row g-3">
        <div className={`col-lg-7 ${mobileTab === 'map' ? 'd-block' : 'd-none d-lg-block'}`}>
          <div className="card civic-card p-2">
            <ComplaintMap
              center={center}
              complaints={complaints}
              radiusMeters={nearbyOnly ? radiusMeters : null}
              onPick={(lat, lng) => {
                setCenter([lat, lng]);
                setHasPickedCenter(true);
                setNearbyOnly(true);
              }}
              height="380px"
            />
          </div>
        </div>

        <div className={`col-lg-5 ${mobileTab === 'list' ? 'd-block' : 'd-none d-lg-block'}`}>
          <div className="d-flex flex-column gap-2" style={{ maxHeight: '420px', overflowY: 'auto' }}>
            {!loading && complaints.length === 0 && (
              <div className="card civic-card p-3 text-muted small">
                No complaints match the current filter.
              </div>
            )}
            {complaints.map((c) => (
              <ComplaintCard key={c.id} complaint={c} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
