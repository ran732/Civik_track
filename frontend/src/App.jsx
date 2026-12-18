import { Navigate, Route, Routes } from 'react-router-dom';
import MobileBottomNav from './components/MobileBottomNav';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import AdminConsolePage from './pages/AdminConsolePage';
import AuthorityDashboardPage from './pages/AuthorityDashboardPage';
import ComplaintDetailPage from './pages/ComplaintDetailPage';
import ExploreMapPage from './pages/ExploreMapPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MyComplaintsPage from './pages/MyComplaintsPage';
import RegisterPage from './pages/RegisterPage';
import ReportComplaintPage from './pages/ReportComplaintPage';

function getRoleHome(role) {
  if (role === 'CITIZEN') return '/my-complaints';
  if (role === 'ADMIN') return '/admin';
  return '/authority';
}

function HomeRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <LandingPage />;
  return <Navigate to={getRoleHome(user.role)} replace />;
}

function GuestOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Navbar />
        <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route
          path="/login"
          element={
            <GuestOnlyRoute>
              <LoginPage />
            </GuestOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <GuestOnlyRoute>
              <RegisterPage />
            </GuestOnlyRoute>
          }
        />

        <Route path="/explore" element={<ExploreMapPage />} />
        <Route
          path="/my-complaints"
          element={
            <ProtectedRoute roles={['CITIZEN']}>
              <MyComplaintsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/report"
          element={
            <ProtectedRoute roles={['CITIZEN', 'ADMIN']}>
              <ReportComplaintPage />
            </ProtectedRoute>
          }
        />
        <Route path="/complaints/:id" element={<ComplaintDetailPage />} />
        <Route
          path="/authority"
          element={
            <ProtectedRoute roles={['STAFF']}>
              <AuthorityDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminConsolePage />
            </ProtectedRoute>
          }
        />
      </Routes>
      <MobileBottomNav />
    </AuthProvider>
    </ThemeProvider>
  );
}
