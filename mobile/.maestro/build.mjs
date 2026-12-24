/**
 * Builds the app for the end-to-end tests: node .maestro/build.mjs
 * It is the real release build, but as "com.gomata.qa" and with the test server
 * (server: npx tsx test/serve.ts 4100). Your own Gomata app and its data are not touched.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const config = join(here, '../src/config.ts');
const before = readFileSync(config, 'utf8');
const forTests = before.replace(/(PROD_API_URL = )'[^']*'/, "$1'http://10.0.2.2:4100'");
if (forTests === before) throw new Error('PROD_API_URL not found in src/config.ts');

const restore = () => writeFileSync(config, before);
process.on('SIGINT', () => {
  restore();
  process.exit(1);
});
writeFileSync(config, forTests);
let failed = true;
try {
  const windows = process.platform === 'win32';
  const abi = process.argv[2] ?? 'x86_64'; // arm64-v8a for a real phone
  const { status } = spawnSync(
    windows ? '.\\gradlew.bat' : './gradlew',
    [
      ':app:assembleRelease',
      `-PreactNativeArchitectures=${abi}`,
      '-I',
      '../.maestro/e2e.gradle',
      '-q',
    ],
    { cwd: join(here, '../android'), stdio: 'inherit', shell: windows },
  );
  failed = status !== 0;
} finally {
  restore();
}
if (failed) process.exit(1);
console.log('Ready: android/app/build/outputs/apk/release/app-release.apk');
