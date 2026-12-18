import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
      await login(form.email, form.password);
      navigate('/my-complaints');
    } catch (err) {
      const data = err.response?.data;
      if (data && typeof data === 'object') {
        const msg = Object.values(data).flat().join(' ');
        setError(msg || 'Registration failed.');
      } else if (err.response) {
        setError(
          `Registration failed (HTTP ${err.response.status}). Verify the CivicTrack backend is running and migrated.`
        );
      } else {
        setError('Cannot reach the CivicTrack backend API. Make sure Django runserver is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Join CivicTrack as a Citizen"
      subtitle="Create a free account to report neighborhood infrastructure problems, attach evidence photos, and verify completed repairs."
    >
      <h2 className="h4 fw-bold mb-1">Create Citizen Account</h2>
      <p className="text-muted small mb-4">
        All self-registered accounts start with Citizen permissions.
      </p>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 py-2 small">
          <i className="bi bi-exclamation-octagon-fill" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="mb-3">
          <label htmlFor="regName" className="form-label small fw-semibold">
            Full Name
          </label>
          <div className="input-group">
            <span className="input-group-text bg-light">
              <i className="bi bi-person text-muted" />
            </span>
            <input
              id="regName"
              type="text"
              className="form-control"
              placeholder="e.g., Rohan Verma"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              required
            />
          </div>
        </div>

        <div className="mb-3">
          <label htmlFor="regEmail" className="form-label small fw-semibold">
            Email address
          </label>
          <div className="input-group">
            <span className="input-group-text bg-light">
              <i className="bi bi-envelope text-muted" />
            </span>
            <input
              id="regEmail"
              type="email"
              className="form-control"
              placeholder="name@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
        </div>

        <div className="mb-3">
          <label htmlFor="regPhone" className="form-label small fw-semibold">
            Phone (optional)
          </label>
          <div className="input-group">
            <span className="input-group-text bg-light">
              <i className="bi bi-telephone text-muted" />
            </span>
            <input
              id="regPhone"
              type="text"
              className="form-control"
              placeholder="+91 98765 43210"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
        </div>

        <div className="mb-4">
          <label htmlFor="regPassword" className="form-label small fw-semibold">
            Password (min 8 characters)
          </label>
          <div className="input-group">
            <span className="input-group-text bg-light">
              <i className="bi bi-lock text-muted" />
            </span>
            <input
              id="regPassword"
              type={showPassword ? 'text' : 'password'}
              className="form-control"
              placeholder="Create a strong password"
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary w-100 py-2 fw-semibold"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" />
              Creating account...
            </>
          ) : (
            'Create Account'
          )}
        </button>
      </form>

      <div className="mt-4 text-center small text-muted">
        Already registered? <Link to="/login">Sign in</Link>
      </div>
    </AuthLayout>
  );
}
