import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import i18n from './i18n';
import { apiClient } from './api/client';

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe('FARM2NEAR Application Routing & Localization', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');

    vi.spyOn(apiClient, 'post').mockRejectedValue(new Error('No session'));
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url.includes('/categories')) {
        return {
          data: {
            success: true,
            data: [
              { id: 'c1', slug: 'vegetables', name: 'Vegetables', nameTa: 'காய்கறிகள்', nameHi: 'सब्जियां', activeProductCount: 2 },
            ],
          },
        };
      }
      if (url.includes('/discovery/nearby')) {
        return {
          data: {
            success: true,
            data: [
              {
                id: 'p1',
                name: 'Country Tomato',
                nameTa: 'நாட்டு தக்காளி',
                unit: 'KG',
                retailPrice: 38,
                wholesalePrice: 28,
                minOrderQty: 20,
                qualityGrade: 'GRADE_A',
                isOrganic: true,
                distanceKm: 12.4,
                inventory: { availableQty: 100 },
                farmer: { id: 'f1', farmName: 'Kaveri Farm', locality: 'Red Hills', ratingAvg: 4.8 },
                category: { name: 'Vegetables', slug: 'vegetables' },
              },
            ],
          },
        };
      }
      return { data: { success: true, data: [] } };
    });
  });

  it('renders homepage hero, categories, nearby produce, and role CTAs', async () => {
    renderApp();

    expect(screen.getAllByText(/Fresh From Nearby Farms/i).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Join as Farmer/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Join as Wholesaler/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Shop Fresh Produce/i }).length).toBeGreaterThan(0);

    await waitFor(() => {
      expect(screen.getByText('Country Tomato')).toBeInTheDocument();
      expect(screen.getByText('12.4 km')).toBeInTheDocument();
    });
  });

  it('routes homepage search to the product listing API with the search term', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.type(screen.getByPlaceholderText(/Search tomato/i), 'tomato');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith(
        '/products',
        expect.objectContaining({
          params: expect.objectContaining({ q: 'tomato', radiusKm: 50 }),
        }),
      );
    });
    expect(await screen.findByText('No matching produce found')).toBeInTheDocument();
  });

  it('switches UI language across English, Tamil, and Hindi', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Tamil' }));
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('ta');
    });

    await user.click(screen.getByRole('button', { name: 'Hindi' }));
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('hi');
    });
  });
});
