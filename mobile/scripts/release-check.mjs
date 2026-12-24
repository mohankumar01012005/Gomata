/** npm run release:check: what would go wrong after uploading to Google Play. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(join(root, file), 'utf8');
const problems = [];
const need = (ok, text) => {
  console.log(`${ok ? 'ok  ' : 'NO  '} ${text}`);
  if (!ok) problems.push(text);
};

const config = read('src/config.ts');
const url = /PROD_API_URL = '([^']*)'/.exec(config)?.[1] ?? '';
const real = url.startsWith('https://') && !url.includes('api.gomata.app');
need(real, `PROD_API_URL is your own server with https (now ${url})`);
need(
  /supportPhone: '\+91\d{10}'/.test(config),
  'supportPhone is set, so farmers can call for help',
);

const keyFile = join(root, 'android/keystore.properties');
need(existsSync(keyFile), 'android/keystore.properties exists, so the app is signed with your key');
if (existsSync(keyFile)) {
  const store = /^storeFile=(.+)$/m.exec(readFileSync(keyFile, 'utf8'))?.[1]?.trim();
  need(!!store && existsSync(join(root, 'android', store)), 'the key file named there exists');
}

if (real) {
  const get = path =>
    fetch(url + path, { signal: AbortSignal.timeout(10_000) }).then(
      async r => (r.ok ? r.text() : ''),
      () => '',
    );
  const [health, privacy, remove] = await Promise.all(
    ['/health', '/privacy', '/delete-account'].map(get),
  );
  need(health.includes('"connected"'), 'the server answers and reaches its database');
  need(privacy.includes('mailto:'), '/privacy shows a contact address (CONTACT_EMAIL)');
  need(remove.includes('mailto:'), '/delete-account shows a contact address');
}
if (problems.length) {
  console.log(`\n${problems.length} left to do. See docs/RELEASE.md.`);
  process.exitCode = 1;
}
