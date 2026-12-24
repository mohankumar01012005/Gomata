/**
 * Where photos and videos are kept. Everything else only knows this small interface, so moving
 * to a cloud store later means adding one more implementation here.
 */
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface MediaStorage {
  /** Saves everything or nothing. Throws when the stream fails. */
  put(key: string, data: Readable): Promise<void>;
  /** The file, or only the bytes from `start` to `end` (both included). */
  get(key: string, range?: { start: number; end: number }): Promise<Readable>;
  /** Size in bytes, or null when there is no such file. */
  size(key: string): Promise<number | null>;
  /** Deletes every file of a farm. */
  removeFarm(farmId: string): Promise<void>;
}

/** A folder on the server itself. Fine for development; most cloud hosts wipe such a folder. */
export function diskStorage(root: string): MediaStorage {
  const path = (key: string) => join(root, ...key.split('/'));
  let n = 0;
  return {
    async put(key, data) {
      const file = path(key);
      await mkdir(dirname(file), { recursive: true });
      const part = `${file}.${process.pid}-${++n}.part`;
      try {
        await pipeline(data, createWriteStream(part));
        await rename(part, file);
      } catch (err) {
        await rm(part, { force: true });
        throw err;
      }
    },
    async get(key, range) {
      return createReadStream(path(key), range);
    },
    async size(key) {
      const info = await stat(path(key)).catch(() => null);
      return info?.isFile() ? info.size : null;
    },
    async removeFarm(farmId) {
      if (!/^[0-9a-f-]{36}$/.test(farmId)) throw new Error('not a farm id');
      await rm(path(farmId), { recursive: true, force: true });
    },
  };
}
