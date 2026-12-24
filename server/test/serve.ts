/**
 * Starts the real server on a throwaway database, for the app's own sync tests.
 *   tsx test/serve.ts         any free port; stops together with the test run that started it
 *   tsx test/serve.ts 4100    for the end-to-end tests (mobile/.maestro); stop it with Ctrl+C
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { diskStorage } from '../src/media/storage.js';
import { testServer } from './testServer.js';

const port = Number(process.argv[2] ?? 0);
const dir = mkdtempSync(join(tmpdir(), 'gomata-serve-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const app = await testServer().start({ media: diskStorage(dir) });
const url = await app.listen({ port, host: '127.0.0.1' });
console.log(`READY ${url}`);
if (port) process.on('SIGINT', () => process.exit(0));
else process.stdin.resume().on('end', () => process.exit(0));
