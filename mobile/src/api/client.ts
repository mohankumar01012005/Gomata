import axios, { AxiosError } from 'axios';
import { config } from '@/config';
import { getAppState } from '@/store/appStore';

export const api = axios.create({
  baseURL: config.apiBaseUrl,
  timeout: config.apiTimeoutMs,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(req => {
  const token = getAppState().token;
  if (token) req.headers.Authorization = `Bearer ${token}`;
  return req;
});

api.interceptors.response.use(
  res => res,
  (err: AxiosError) => {
    // Session expired or revoked: send the user back to login.
    if (err.response?.status === 401 && getAppState().token) getAppState().logout();
    return Promise.reject(err);
  },
);

/** Server error code from `{ error: "otp_invalid" }` style responses, or 'network'. */
export function apiErrorCode(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) return 'network';
    const data = err.response.data as { error?: string } | undefined;
    return data?.error ?? `http_${err.response.status}`;
  }
  return 'unknown';
}
