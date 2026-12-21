import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { FarmerAddProductPage } from './FarmerPages';

vi.mock('../../components/layout/DashboardLayout', () => ({
  DashboardLayout: ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
      <h1>{title}</h1>
      {children}
    </section>
  ),
}));

describe('Farmer product category loading', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads categories from the API and provides them to the product form', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        success: true,
        data: [{ id: 'category-1', name: 'Vegetables', nameTa: 'காய்கறிகள்' }],
      },
    } as never);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <FarmerAddProductPage />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('option', { name: 'Vegetables (காய்கறிகள்)' }),
    ).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/categories');
  });
});
