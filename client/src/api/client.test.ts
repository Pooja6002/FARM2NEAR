import axios from 'axios';
import { describe, expect, it } from 'vitest';
import { normalizeApiBaseUrl } from './client';

describe('API base URL configuration', () => {
  const apiOrigin = 'https://farm2near-api.onrender.com';

  it.each([
    [apiOrigin, `${apiOrigin}/api/v1`],
    [`${apiOrigin}/api/v1`, `${apiOrigin}/api/v1`],
    [`${apiOrigin}/api/v1/`, `${apiOrigin}/api/v1`],
    ['/api/v1', '/api/v1'],
    ['', '/api/v1'],
  ])('normalizes %s to %s', (configuredUrl, expectedBaseUrl) => {
    expect(normalizeApiBaseUrl(configuredUrl)).toBe(expectedBaseUrl);
  });

  it('builds the login URL under the API prefix and includes cookies', () => {
    const client = axios.create({
      baseURL: normalizeApiBaseUrl(apiOrigin),
      withCredentials: true,
    });

    expect(client.getUri({ url: '/auth/login' })).toBe(`${apiOrigin}/api/v1/auth/login`);
    expect(client.defaults.withCredentials).toBe(true);
  });
});
