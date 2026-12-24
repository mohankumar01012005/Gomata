/** Starts the real server on a throwaway database, for the app's own sync tests. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { diskStorage } from '../src/media/storage.js';
import { testServer } from './testServer.js';

const dir = mkdtempSync(join(tmpdir(), 'gomata-serve-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const app = await testServer().start({ media: diskStorage(dir) });
const url = await app.listen({ port: 0, host: '127.0.0.1' });
console.log(`READY ${url}`);
// Stops together with the test run that started it.
process.stdin.resume().on('end', () => process.exit(0));
