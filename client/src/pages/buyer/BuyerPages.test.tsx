import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { ConsumerDashboardPage } from './BuyerPages';

vi.mock('../../components/layout/DashboardLayout', () => ({
  DashboardLayout: ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
      <h1>{title}</h1>
      {children}
    </section>
  ),
}));

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <ConsumerDashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Consumer recommendations', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a useful empty state and marketplace link when there are no recommendations', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { success: true, data: [] },
    } as never);

    renderDashboard();

    expect(await screen.findByText('No active produce listings yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse the marketplace' })).toHaveAttribute(
      'href',
      '/consumer/shop',
    );
    expect(get).toHaveBeenCalledWith('/insights/recommendations');
  });

  it('renders products returned by the recommendations API', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        success: true,
        data: [
          {
            id: 'product-1',
            name: 'Fresh Tomato',
            nameTa: null,
            unit: 'KG',
            retailPrice: 42,
            wholesalePrice: 30,
            minOrderQty: 1,
            qualityGrade: 'GRADE_A',
            isOrganic: false,
            inventory: { availableQty: 12 },
            farmer: { id: 'farmer-1', farmName: 'Nearby Farm', locality: 'Red Hills' },
            category: { name: 'Vegetables', slug: 'vegetables' },
          },
        ],
      },
    } as never);

    renderDashboard();

    expect(await screen.findByText('Fresh Tomato')).toBeInTheDocument();
    expect(screen.getByText('Nearby Farm · Red Hills')).toBeInTheDocument();
  });

  it('shows an error and retry action when recommendations cannot load', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('Request failed'));

    renderDashboard();

    expect(
      await screen.findByText('Could not load recommendations right now.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
