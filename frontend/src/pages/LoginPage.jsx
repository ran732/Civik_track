import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.role === 'CITIZEN') navigate('/my-complaints');
      else if (user.role === 'ADMIN') navigate('/admin');
      else navigate('/authority');
    } catch (err) {
      const data = err.response?.data;
      if (data && typeof data === 'object' && data.detail) {
        setError(data.detail);
      } else if (err.response) {
        setError(
          `Sign-in failed (HTTP ${err.response.status}). Verify the CivicTrack backend is running.`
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
      title="Welcome back to CivicTrack"
      subtitle="Sign in with your Citizen, Municipal Staff, or Administrator credentials to access live queues and interactive maps."
    >
      <h2 className="h4 fw-bold mb-1">Sign in to your account</h2>
      <p className="text-muted small mb-4">
        Enter your registered email and password below.
      </p>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 py-2 small">
          <i className="bi bi-exclamation-octagon-fill" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="mb-3">
          <label htmlFor="loginEmail" className="form-label small fw-semibold">
            Email address
          </label>
          <div className="input-group">
            <span className="input-group-text bg-light">
              <i className="bi bi-envelope text-muted" />
            </span>
            <input
              id="loginEmail"
              type="email"
              className="form-control"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="mb-4">
          <label htmlFor="loginPassword" className="form-label small fw-semibold">
            Password
          </label>
          <div className="input-group">
            <span className="input-group-text bg-light">
              <i className="bi bi-lock text-muted" />
            </span>
            <input
              id="loginPassword"
              type={showPassword ? 'text' : 'password'}
              className="form-control"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
              Signing in...
            </>
          ) : (
            'Sign in'
          )}
        </button>
      </form>

      <div className="mt-4 text-center small text-muted">
        New citizen? <Link to="/register">Create an account</Link>
      </div>
    </AuthLayout>
  );
}
