import { login, register, requestOtp, verifyOtp, type SessionResponse } from '@/api/auth';
import { apiErrorCode } from '@/api/client';
import type { LanguageCode } from '@/i18n';
import { useAppStore } from '@/store/appStore';
import { normalizeEmail } from '@/utils/email';

/** Matches the server's development stub. */
export const DEV_OTP = '123456';

/**
 * In development builds the app can be opened without the server running, so the screens can
 * be checked on their own. Release builds always need a real answer from the server.
 */
const serverIsOff = (err: unknown) => __DEV__ && apiErrorCode(err) === 'network';

const devOfflineSession = (
  language: LanguageCode,
  user: { email?: string; phone?: string; name?: string },
): SessionResponse => ({
  token: 'dev-offline',
  user: {
    id: 'dev-user',
    email: user.email ?? null,
    phone: user.phone ?? null,
    name: user.name ?? null,
    language,
    farm_id: null,
  },
  farm: null,
});

/** Saving the session swaps the navigator to the farm setup screens (or the app). */
async function startSession(
  call: () => Promise<SessionResponse>,
  offline: () => SessionResponse,
): Promise<void> {
  const { setSession } = useAppStore.getState();
  try {
    setSession(await call());
  } catch (err) {
    if (!serverIsOff(err)) throw err;
    setSession(offline());
  }
}

export function logIn(email: string, password: string, language: LanguageCode) {
  const clean = normalizeEmail(email);
  return startSession(
    () => login({ email: clean, password }),
    () => devOfflineSession(language, { email: clean }),
  );
}

export function signUp(input: {
  name: string;
  email: string;
  password: string;
  language: LanguageCode;
}) {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  return startSession(
    () => register({ name, email, password: input.password, language: input.language }),
    () => devOfflineSession(input.language, { email, name }),
  );
}

// ---- Phone + OTP: kept for later, not used by the app right now ----------------------

export async function sendOtp(phone: string): Promise<string> {
  try {
    return (await requestOtp(phone)).phone;
  } catch (err) {
    if (serverIsOff(err)) return phone;
    throw err;
  }
}

export function signIn(phone: string, otp: string, language: LanguageCode) {
  return startSession(
    () => verifyOtp({ phone, otp, language }),
    () => {
      if (otp !== DEV_OTP) throw new Error('otp_invalid');
      return devOfflineSession(language, { phone });
    },
  );
}
