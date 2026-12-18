import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import api from '../api/client';

export default function AuthLayout({ title, subtitle, children }) {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    api
      .get('/public/summary/')
      .then((res) => setSummary(res.data))
      .catch(() => {});
  }, []);

  return (
    <div className="container py-4 py-lg-5">
      <div className="row justify-content-center">
        <div className="col-xl-10">
          <div className="civic-auth-shell row g-0">
            <div className="col-lg-5 civic-auth-aside p-4 p-lg-5 d-flex flex-column justify-content-between">
              <div>
                <Link
                  to="/"
                  className="text-decoration-none text-white d-inline-flex align-items-center gap-2 mb-4"
                >
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-2 bg-info text-dark"
                    style={{ width: 32, height: 32 }}
                  >
                    <i className="bi bi-building-check" />
                  </span>
                  <span className="fw-bold fs-5">CivicTrack</span>
                </Link>

                <h1 className="h3 fw-bold mb-2">{title}</h1>
                <p className="text-light opacity-75 small mb-4">{subtitle}</p>

                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <Link
                      to="/"
                      className="civic-step-card civic-interactive p-3 d-block text-decoration-none text-white"
                    >
                      <div className="h4 fw-bold mb-0">{summary ? summary.total_reports : '—'}</div>
                      <div className="small text-light opacity-75">Total Reports</div>
                    </Link>
                  </div>
                  <div className="col-6">
                    <Link
                      to="/explore"
                      className="civic-step-card civic-interactive p-3 d-block text-decoration-none text-white"
                    >
                      <div className="h4 fw-bold text-warning mb-0">
                        {summary ? summary.active_reports : '—'}
                      </div>
                      <div className="small text-light opacity-75">Active</div>
                    </Link>
                  </div>
                  <div className="col-6">
                    <Link
                      to="/"
                      className="civic-step-card civic-interactive p-3 d-block text-decoration-none text-white"
                    >
                      <div className="h4 fw-bold text-success mb-0">
                        {summary ? summary.resolved_reports : '—'}
                      </div>
                      <div className="small text-light opacity-75">Resolved</div>
                    </Link>
                  </div>
                  <div className="col-6">
                    <Link
                      to="/explore"
                      className="civic-step-card civic-interactive p-3 d-block text-decoration-none text-white"
                    >
                      <div className="h4 fw-bold text-info mb-0">
                        {summary ? summary.departments_count : '—'}
                      </div>
                      <div className="small text-light opacity-75">Departments</div>
                    </Link>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-top border-light border-opacity-10 small text-light opacity-75">
                <i className="bi bi-broadcast text-info me-1" />
                Connected to live municipal queue
              </div>
            </div>

            <div
              className="col-lg-7 p-4 p-lg-5 d-flex flex-column justify-content-center"
              style={{ backgroundColor: 'var(--civic-card-bg)' }}
            >
              <ul className="nav nav-pills civic-auth-tabs gap-2 mb-4">
                <li className="nav-item">
                  <NavLink className="nav-link" to="/login">
                    Sign In
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink className="nav-link" to="/register">
                    Citizen Register
                  </NavLink>
                </li>
              </ul>

              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
