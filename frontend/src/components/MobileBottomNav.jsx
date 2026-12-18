import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function MobileBottomNav() {
  const { user } = useAuth();

  return (
    <nav
      className="mobile-bottom-nav d-lg-none fixed-bottom border-top shadow-lg"
      aria-label="Mobile navigation"
    >
      <div className="d-flex justify-content-around align-items-center h-100 px-2">
        {!user && (
          <>
            <NavLink to="/" end className="mobile-nav-item">
              <i className="bi bi-house-door-fill" />
              <span>Home</span>
            </NavLink>
            <NavLink to="/explore" className="mobile-nav-item">
              <i className="bi bi-geo-alt-fill" />
              <span>Map</span>
            </NavLink>
            <NavLink to="/login" className="mobile-nav-item mobile-nav-cta">
              <i className="bi bi-box-arrow-in-right" />
              <span>Sign In</span>
            </NavLink>
          </>
        )}

        {user?.role === 'CITIZEN' && (
          <>
            <NavLink to="/my-complaints" className="mobile-nav-item">
              <i className="bi bi-list-check" />
              <span>My Reports</span>
            </NavLink>
            <NavLink to="/report" className="mobile-nav-item mobile-nav-cta">
              <i className="bi bi-plus-circle-fill" />
              <span>Report</span>
            </NavLink>
            <NavLink to="/explore" className="mobile-nav-item">
              <i className="bi bi-geo-alt-fill" />
              <span>Map</span>
            </NavLink>
          </>
        )}

        {user?.role === 'STAFF' && (
          <>
            <NavLink to="/authority" className="mobile-nav-item">
              <i className="bi bi-kanban-fill" />
              <span>Queue</span>
            </NavLink>
            <NavLink to="/explore" className="mobile-nav-item">
              <i className="bi bi-geo-alt-fill" />
              <span>Map</span>
            </NavLink>
          </>
        )}

        {user?.role === 'ADMIN' && (
          <>
            <NavLink to="/admin" className="mobile-nav-item">
              <i className="bi bi-shield-lock-fill" />
              <span>Admin</span>
            </NavLink>
            <NavLink to="/report" className="mobile-nav-item mobile-nav-cta">
              <i className="bi bi-plus-circle-fill" />
              <span>Report</span>
            </NavLink>
            <NavLink to="/explore" className="mobile-nav-item">
              <i className="bi bi-geo-alt-fill" />
              <span>Map</span>
            </NavLink>
          </>
        )}
      </div>
    </nav>
  );
}
