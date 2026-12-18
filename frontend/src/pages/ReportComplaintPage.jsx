import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import ComplaintMap from '../components/ComplaintMap';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';

export default function ReportComplaintPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: '',
    latitude: 28.613939,
    longitude: 77.209021,
    address_text: '',
    ward_or_zone: '',
  });
  const [files, setFiles] = useState([]);
  const [nearby, setNearby] = useState([]);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const previews = useMemo(
    () =>
      Array.from(files).map((f) => ({
        name: f.name,
        sizeKb: Math.round(f.size / 1024),
        url: URL.createObjectURL(f),
      })),
    [files]
  );

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  useEffect(() => {
    api.get('/categories/').then((res) => {
      const items = res.data.results || res.data;
      setCategories(items);
      if (items.length > 0) {
        setForm((prev) => ({ ...prev, category: items[0].id }));
      }
    });
  }, []);

  useEffect(() => {
    if (!form.latitude || !form.longitude) return;
    api
      .get('/complaints/nearby/', {
        params: {
          lat: form.latitude,
          lng: form.longitude,
          radius_m: 300,
          ...(form.category ? { category: form.category } : {}),
        },
      })
      .then((res) => setNearby(res.data))
      .catch(() => setNearby([]));
  }, [form.latitude, form.longitude, form.category]);

  useEffect(() => {
    const combinedText = `${form.title} ${form.description}`.trim();
    const firstFile = files?.[0];
    if (!combinedText && !firstFile) {
      setAiSuggestion(null);
      return;
    }

    const timer = setTimeout(() => {
      setAiLoading(true);
      const fd = new FormData();
      if (combinedText) fd.append('text', combinedText);
      if (firstFile) fd.append('image', firstFile);
      api
        .post('/ai/recommend/', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((res) => setAiSuggestion(res.data))
        .catch(() => {})
        .finally(() => setAiLoading(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [form.title, form.description, files]);

  const applyAiSuggestion = () => {
    if (!aiSuggestion) return;
    setForm((prev) => ({
      ...prev,
      category: aiSuggestion.recommended_category || prev.category,
      title: prev.title.trim() ? prev.title : aiSuggestion.suggested_title || prev.title,
    }));
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setForm((prev) => ({
        ...prev,
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
      }));
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = new FormData();
      payload.append('title', form.title);
      payload.append('description', form.description);
      payload.append('category', form.category);
      payload.append('latitude', form.latitude);
      payload.append('longitude', form.longitude);
      payload.append('address_text', form.address_text);
      payload.append('ward_or_zone', form.ward_or_zone);
      Array.from(files).forEach((f) => payload.append('images', f));

      const res = await api.post('/complaints/', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      navigate(`/complaints/${res.data.id}`);
    } catch (err) {
      const data = err.response?.data;
      setError(
        typeof data === 'object'
          ? Object.values(data).flat().join(' ')
          : 'Failed to submit complaint.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container py-3 py-lg-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h4 fw-bold mb-0">Quick Report</h1>
        <button type="button" className="btn btn-outline-primary btn-sm" onClick={handleUseGps}>
          <i className="bi bi-crosshair me-1" />
          My GPS
        </button>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <form onSubmit={handleSubmit} className="row g-3">
        <div className="col-lg-6">
          <div className="card civic-card p-3 p-lg-4">
            <div
              className="touch-upload-zone mb-3"
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
            >
              <i className="bi bi-camera-fill fs-3 text-primary d-block mb-1" />
              <div className="fw-semibold small">Tap to Snap or Upload Photos</div>
              <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                AI analyzes photo &amp; text to suggest category
              </div>
              <input
                ref={fileInputRef}
                type="file"
                className="d-none"
                multiple
                accept="image/*"
                onChange={(e) => setFiles(e.target.files)}
              />
            </div>

            {previews.length > 0 && (
              <div className="row g-2 mb-3">
                {previews.map((p) => (
                  <div className="col-4" key={p.url}>
                    <img
                      src={p.url}
                      alt={p.name}
                      className="w-100 rounded border"
                      style={{ height: 72, objectFit: 'cover' }}
                    />
                  </div>
                ))}
              </div>
            )}

            {(aiLoading || aiSuggestion) && (
              <div className="ai-banner p-3 mb-3">
                {aiLoading ? (
                  <div className="small d-flex align-items-center gap-2">
                    <span className="spinner-border spinner-border-sm text-info" />
                    <span>Analyzing issue for smart recommendation...</span>
                  </div>
                ) : (
                  <div className="d-flex justify-content-between align-items-center gap-2">
                    <div className="min-w-0">
                      <div className="small fw-bold text-primary">
                        <i className="bi bi-stars me-1" />
                        AI Suggests: {aiSuggestion.recommended_category_name} (
                        {Math.round(aiSuggestion.confidence * 100)}%)
                      </div>
                      <div className="d-flex align-items-center gap-2 mt-1">
                        <PriorityBadge priority={aiSuggestion.recommended_priority} />
                        <span className="text-muted text-truncate" style={{ fontSize: '0.75rem' }}>
                          {aiSuggestion.reason}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm flex-shrink-0"
                      onClick={applyAiSuggestion}
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>
            )}

            <label className="form-label fw-semibold small mb-1">Category</label>
            <div className="chip-scroll mb-3">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip-btn ${form.category === c.id ? 'active' : ''}`}
                  onClick={() => setForm({ ...form, category: c.id })}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="mb-3">
              <input
                type="text"
                className="form-control"
                placeholder="Short title (e.g., Deep pothole)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
            </div>

            <div className="mb-3">
              <textarea
                className="form-control"
                rows={3}
                placeholder="Describe problem or landmark..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required
              />
            </div>

            <div className="mb-3">
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Street / Area (optional)"
                value={form.address_text}
                onChange={(e) => setForm({ ...form, address_text: e.target.value })}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary w-100 py-2 fw-semibold"
              disabled={submitting}
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card civic-card p-2 mb-3">
            <div className="small text-muted px-2 py-1">
              <i className="bi bi-geo-alt-fill text-danger me-1" />
              Tap map to adjust pin ({form.latitude}, {form.longitude})
            </div>
            <ComplaintMap
              center={[form.latitude, form.longitude]}
              pickedPosition={[form.latitude, form.longitude]}
              complaints={nearby}
              radiusMeters={300}
              onPick={(lat, lng) =>
                setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))
              }
              height="240px"
            />
          </div>

          {nearby.length > 0 && (
            <div className="alert alert-warning py-2 small mb-0">
              <div className="fw-bold mb-1">
                <i className="bi bi-exclamation-triangle me-1" />
                {nearby.length} active report(s) within 300 m
              </div>
              {nearby.slice(0, 3).map((item) => (
                <div key={item.id}>
                  <Link to={`/complaints/${item.id}`} className="fw-semibold me-1">
                    {item.tracking_code}
                  </Link>
                  {item.title} ({item.distance_meters} m) <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
