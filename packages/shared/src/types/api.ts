import type { SupportedLanguage } from '../constants.js';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
  requestId?: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiError {
  success: false;
  error: ApiErrorBody;
  requestId?: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface HealthStatusResponse {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
}

export interface ReadinessResponse {
  status: 'ready' | 'not_ready';
  database: 'connected' | 'unreachable' | 'not_configured';
  message?: string;
  timestamp: string;
}

export interface CapabilitiesResponse {
  razorpayConfigured: boolean;
  razorpayMode: 'test' | 'live' | 'unconfigured';
  cloudinaryConfigured: boolean;
  smtpConfigured: boolean;
  geocodingEnabled: boolean;
  languages: readonly SupportedLanguage[];
  defaultCenter: {
    lat: number;
    lng: number;
    city: string;
    state: string;
  };
  radiusPresetsKm: readonly number[];
}
