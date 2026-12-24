import { Platform } from 'react-native';

/**
 * Backend base URL. The app only ever talks to our API, never to Postgres directly.
 * - Android emulator: 10.0.2.2 is the host machine's localhost.
 * - iOS simulator: localhost.
 * - Physical phone: set this to your computer's LAN IP, e.g. http://192.168.1.20:4000
 */
const DEV_API_URL = Platform.select({
  android: 'http://10.0.2.2:4000',
  default: 'http://localhost:4000',
});

const PROD_API_URL = 'https://api.gomata.app'; // placeholder until we deploy

export const config = {
  apiBaseUrl: __DEV__ ? DEV_API_URL : PROD_API_URL,
  apiTimeoutMs: 15000,
  /** Shown under Help as "Call us", like '+919876543210'. Empty: the buttons are not shown. */
  supportPhone: '',
  /** Google Play asks for a public page. Our server shows it. */
  privacyUrl: `${__DEV__ ? DEV_API_URL : PROD_API_URL}/privacy`,
} as const;
