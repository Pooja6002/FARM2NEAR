import { apiClient, ApiClientError } from './client';

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface HealthData {
  status: string;
  uptimeSeconds?: number;
  timestamp?: string;
  environment?: string;
}

export interface ReadinessData {
  ready: boolean;
  status: string;
  database: string;
  message?: string;
}

export interface CapabilitiesData {
  razorpayConfigured: boolean;
  razorpayMode: string;
  cloudinaryConfigured: boolean;
  smtpConfigured: boolean;
  geocodingEnabled: boolean;
  languages: string[];
  defaultCenter: {
    lat: number;
    lng: number;
  };
}

export async function fetchHealth(): Promise<HealthData> {
  const { data } = await apiClient.get<ApiSuccess<HealthData> | HealthData>('/health');
  return 'data' in data && 'success' in data ? data.data : (data as HealthData);
}

export async function fetchReadiness(): Promise<ReadinessData> {
  try {
    const { data } = await apiClient.get<ApiSuccess<{ status?: string; database?: string }> | { status?: string; database?: string }>(
      '/health/ready'
    );
    const payload = 'data' in data && 'success' in data ? data.data : data;
    return {
      ready: true,
      status: payload?.status ?? 'ready',
      database: payload?.database ?? 'connected',
    };
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 503) {
      return {
        ready: false,
        status: 'not_ready',
        database: 'unavailable',
        message: err.message,
      };
    }
    throw err;
  }
}

export async function fetchCapabilities(): Promise<CapabilitiesData> {
  const { data } = await apiClient.get<ApiSuccess<CapabilitiesData> | CapabilitiesData>('/health/capabilities');
  return 'data' in data && 'success' in data ? data.data : (data as CapabilitiesData);
}
