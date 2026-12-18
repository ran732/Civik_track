import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from './api/client';
import App from './App';

vi.mock('./api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('CivicTrack App', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-bs-theme');
    vi.clearAllMocks();
  });

  it('renders dynamic public complaints and summary without authentication', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/public/summary/') {
        return Promise.resolve({
          data: {
            total_reports: 5,
            active_reports: 3,
            resolved_reports: 2,
            departments_count: 4,
            categories_count: 4,
          },
        });
      }
      if (url === '/categories/') {
        return Promise.resolve({ data: { results: [] } });
      }
      if (url === '/complaints/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'c1',
                tracking_code: 'CT-2026-ABC123',
                title: 'Pothole near Central Market',
                status: 'SUBMITTED',
                priority: 'HIGH',
                category_name: 'Pothole / Road Damage',
                department_name: 'Roads & Potholes',
                latitude: '28.613939',
                longitude: '77.209021',
                address_text: 'Central Market Road',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Pothole near Central Market/i)
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Sign In/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /City Map/i }).length).toBeGreaterThan(0);
  });

  it('redirects unauthenticated visitors on protected routes to login', async () => {
    render(
      <MemoryRouter initialEntries={['/my-complaints']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Sign in to your account/i)).toBeInTheDocument();
    expect(screen.queryByText(/Quick fill seeded demo accounts/i)).not.toBeInTheDocument();
  });

  it('submits citizen credentials and hides admin controls', async () => {
    api.post.mockResolvedValueOnce({
      data: {
        access: 'access-123',
        refresh: 'refresh-123',
        user: {
          id: 'u1',
          email: 'citizen@civictrack.local',
          full_name: 'Rohan Verma',
          role: 'CITIZEN',
        },
      },
    });
    api.get.mockResolvedValueOnce({
      data: { results: [] },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'citizen@civictrack.local' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/My Reported Complaints/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Admin Control/i)).not.toBeInTheDocument();
  });

  it('routes ADMIN logins directly to Admin Workspace and toggles theme', async () => {
    api.post.mockResolvedValueOnce({
      data: {
        access: 'admin-access',
        refresh: 'admin-refresh',
        user: {
          id: 'a1',
          email: 'admin@civictrack.local',
          full_name: 'Municipal Admin',
          role: 'ADMIN',
        },
      },
    });
    api.get.mockResolvedValue({ data: { results: [] } });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'admin@civictrack.local' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/Municipal Operations & Governance/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Admin Control/i })).toBeInTheDocument();

    const themeBtn = screen.getAllByRole('button', { name: /Toggle theme/i })[0];
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
    expect(localStorage.getItem('civictrack_theme')).toBe('dark');
  });
});
