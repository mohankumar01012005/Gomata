import type { SessionFarm, SessionUser } from '@/store/appStore';
import type { LanguageCode } from '@/i18n';
import { api } from './client';

export interface RequestOtpResponse {
  ok: true;
  phone: string;
  expires_in: number;
}

export interface VerifyOtpResponse {
  token: string;
  user: SessionUser;
  farm: SessionFarm | null;
}

export async function requestOtp(phone: string): Promise<RequestOtpResponse> {
  const { data } = await api.post<RequestOtpResponse>('/auth/request-otp', { phone });
  return data;
}

export async function verifyOtp(input: {
  phone: string;
  otp: string;
  language?: LanguageCode;
}): Promise<VerifyOtpResponse> {
  const { data } = await api.post<VerifyOtpResponse>('/auth/verify-otp', input);
  return data;
}
