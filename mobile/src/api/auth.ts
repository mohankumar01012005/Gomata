import type { SessionFarm, SessionUser } from '@/store/appStore';
import type { LanguageCode } from '@/i18n';
import { api } from './client';

/** Same rule as the server (server/src/routes/auth.ts). */
export const PASSWORD_MIN = 8;

export interface SessionResponse {
  token: string;
  user: SessionUser;
  farm: SessionFarm | null;
}

export async function register(input: {
  name: string;
  email: string;
  password: string;
  language?: LanguageCode;
}): Promise<SessionResponse> {
  const { data } = await api.post<SessionResponse>('/auth/register', input);
  return data;
}

/** Who am I and which farm am I on. `token` comes along when the login pass was renewed. */
export async function fetchMe(): Promise<Omit<SessionResponse, 'token'> & { token?: string }> {
  return (await api.get('/auth/me')).data;
}

export async function saveMe(me: { name: string; language: LanguageCode }): Promise<void> {
  await api.patch('/auth/me', me);
}

/** For good, with the farm of this user. The password is asked again. */
export async function deleteAccount(password: string): Promise<void> {
  await api.post('/auth/delete-account', { password });
}

export async function login(input: { email: string; password: string }): Promise<SessionResponse> {
  const { data } = await api.post<SessionResponse>('/auth/login', input);
  return data;
}

// ---- Phone + OTP: kept for later, not used by the app right now ----------------------

export interface RequestOtpResponse {
  ok: true;
  phone: string;
  expires_in: number;
}

export async function requestOtp(phone: string): Promise<RequestOtpResponse> {
  const { data } = await api.post<RequestOtpResponse>('/auth/request-otp', { phone });
  return data;
}

export async function verifyOtp(input: {
  phone: string;
  otp: string;
  language?: LanguageCode;
}): Promise<SessionResponse> {
  const { data } = await api.post<SessionResponse>('/auth/verify-otp', input);
  return data;
}
