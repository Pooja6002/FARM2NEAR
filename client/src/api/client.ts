import axios, { type AxiosError } from 'axios';

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

export class ApiClientError extends Error {
  status?: number;
  code: string;
  details?: unknown;
  requestId?: string;

  constructor(message: string, opts?: { status?: number; code?: string; details?: unknown; requestId?: string }) {
    super(message);
    this.name = 'ApiClientError';
    this.status = opts?.status;
    this.code = opts?.code ?? 'UNKNOWN_ERROR';
    this.details = opts?.details;
    this.requestId = opts?.requestId;
  }
}

const API_PREFIX = '/api/v1';

export function normalizeApiBaseUrl(value?: string): string {
  const rawBaseUrl = value?.trim().replace(/\/+$/, '');
  if (!rawBaseUrl) return API_PREFIX;
  return rawBaseUrl.endsWith(API_PREFIX) ? rawBaseUrl : `${rawBaseUrl}${API_PREFIX}`;
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL);
const baseURL = API_BASE_URL;

// In-memory access JWT holder (never persisted to localStorage).
let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 10000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

export function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export async function downloadAuthenticatedFile(path: string, filename: string): Promise<void> {
  const response = await apiClient.get<Blob>(path, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorBody>) => {
    const body = error.response?.data;
    const message =
      body?.error?.message ||
      (error.code === 'ECONNABORTED' ? 'Request timed out' : error.message) ||
      'Network request failed';
    return Promise.reject(
      new ApiClientError(message, {
        status: error.response?.status,
        code: body?.error?.code ?? error.code ?? 'NETWORK_ERROR',
        details: body?.error?.details,
        requestId: body?.requestId,
      })
    );
  }
);
