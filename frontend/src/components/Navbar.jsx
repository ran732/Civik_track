import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <nav className="navbar navbar-expand-lg navbar-dark navbar-civic sticky-top shadow-sm">
      <div className="container py-1">
        <Link className="navbar-brand fw-bold d-flex align-items-center gap-2" to="/">
          <span
            className="d-inline-flex align-items-center justify-content-center rounded-2 bg-info text-dark"
            style={{ width: 30, height: 30 }}
          >
            <i className="bi bi-building-check" />
          </span>
          <span>CivicTrack</span>
        </Link>

        <div className="d-flex d-lg-none align-items-center gap-2 ms-auto">
          <button
            type="button"
            className="btn btn-outline-light btn-sm"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            <i className={`bi ${theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} />
          </button>
          {user && (
            <button className="btn btn-outline-light btn-sm" onClick={handleLogout}>
              Sign out
            </button>
          )}
        </div>

        <div className="collapse navbar-collapse" id="civicNav">
          {user ? (
            <>
              <ul className="navbar-nav me-auto mb-2 mb-lg-0 gap-lg-1">
                {user.role === 'ADMIN' && (
                  <li className="nav-item">
                    <NavLink className="nav-link px-3" to="/admin">
                      <i className="bi bi-shield-lock me-1" />
                      Admin Control
                    </NavLink>
                  </li>
                )}

                {user.role === 'STAFF' && (
                  <li className="nav-item">
                    <NavLink className="nav-link px-3" to="/authority">
                      <i className="bi bi-kanban me-1" />
                      Department Queue
                    </NavLink>
                  </li>
                )}

                {user.role === 'CITIZEN' && (
                  <>
                    <li className="nav-item">
                      <NavLink className="nav-link px-3" to="/my-complaints">
                        <i className="bi bi-list-check me-1" />
                        My Complaints
                      </NavLink>
                    </li>
                    <li className="nav-item">
                      <NavLink className="nav-link px-3" to="/report">
                        <i className="bi bi-plus-circle me-1" />
                        Report Issue
                      </NavLink>
                    </li>
                  </>
                )}

                <li className="nav-item">
                  <NavLink className="nav-link px-3" to="/explore">
                    <i className="bi bi-geo-alt me-1" />
                    City Map
                  </NavLink>
                </li>
              </ul>

              <div className="d-flex align-items-center gap-2 text-light">
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm"
                  onClick={toggleTheme}
                  title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                  aria-label="Toggle theme"
                >
                  <i className={`bi ${theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'} me-1`} />
                  {theme === 'dark' ? 'Light' : 'Dark'}
                </button>
                <span className="small px-2 border-start border-light border-opacity-25">
                  <span className="fw-semibold">{user.full_name}</span>{' '}
                  <span className="badge bg-info text-dark ms-1">{user.role}</span>
                </span>
                <button className="btn btn-outline-light btn-sm px-3" onClick={handleLogout}>
                  Sign out
                </button>
              </div>
            </>
          ) : (
            <>
              <ul className="navbar-nav me-auto mb-2 mb-lg-0 gap-lg-1">
                <li className="nav-item">
                  <NavLink className="nav-link px-3" to="/" end>
                    Overview
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink className="nav-link px-3" to="/explore">
                    <i className="bi bi-geo-alt me-1" />
                    City Map
                  </NavLink>
                </li>
              </ul>
              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm"
                  onClick={toggleTheme}
                  title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                  aria-label="Toggle theme"
                >
                  <i className={`bi ${theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} />
                </button>
                <Link className="btn btn-outline-light btn-sm px-3" to="/login">
                  Sign in
                </Link>
                <Link className="btn btn-info btn-sm text-dark fw-semibold px-3" to="/register">
                  Create Account
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
