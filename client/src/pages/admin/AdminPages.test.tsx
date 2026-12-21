import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { AdminCategoriesPage } from './AdminPages';

vi.mock('../../components/layout/DashboardLayout', () => ({
  DashboardLayout: ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
      <h1>{title}</h1>
      {children}
    </section>
  ),
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <AdminCategoriesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Admin category management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads categories from the admin-only management endpoint and shows the empty state', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { success: true, data: [] },
    } as never);

    renderPage();

    expect(await screen.findByText('No categories yet')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/categories/manage');
  });

  it('creates a category through the protected category API', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { success: true, data: [] },
    } as never);
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { success: true, data: { id: 'category-1' } },
    } as never);

    renderPage();

    await user.type(screen.getByLabelText('URL slug'), 'vegetables');
    await user.type(screen.getByLabelText('Name (English)'), 'Vegetables');
    await user.type(screen.getByLabelText('Name (Tamil)'), 'காய்கறிகள்');
    await user.type(screen.getByLabelText('Name (Hindi)'), 'सब्जियां');
    await user.click(screen.getByRole('button', { name: 'Create Category' }));

    expect(post).toHaveBeenCalledWith(
      '/categories',
      expect.objectContaining({
        slug: 'vegetables',
        name: 'Vegetables',
        nameTa: 'காய்கறிகள்',
        nameHi: 'सब्जियां',
        sortOrder: 0,
      }),
    );
  });

  it('reactivates an inactive category through the protected update API', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        success: true,
        data: [
          {
            id: 'category-1',
            slug: 'vegetables',
            name: 'Vegetables',
            nameTa: 'காய்கறிகள்',
            nameHi: 'सब्जियां',
            description: null,
            sortOrder: 0,
            isActive: false,
          },
        ],
      },
    } as never);
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: { success: true, data: { isActive: true } },
    } as never);

    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Activate' }));

    expect(patch).toHaveBeenCalledWith('/categories/category-1', { isActive: true });
  });

  it('shows a category loading error and retry action', async () => {
    const get = vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('Request failed'));

    renderPage();

    expect(await screen.findByText('Could not load categories.')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(get).toHaveBeenCalledTimes(2);
  });
});
