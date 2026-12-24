/**
 * Photos and videos of a farm. Only people on that farm can add them. They can also see them, and
 * so can everybody who is logged in once a file is part of a listing in Mandi.
 *
 * PUT /media/<farm id>/<uuid>.<jpg|png|webp|mp4>   the raw file as body
 * GET /media/<farm id>/<uuid>.<ext>
 *
 * The phone picks the name, so sending the same photo again after a lost answer is harmless.
 */
import { PassThrough, Transform, type Readable } from 'node:stream';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { listingMedia, listings } from '../db/schema.js';
import { farmIdsOf } from '../farm.js';
import type { MediaStorage } from '../media/storage.js';

const MB = 1024 * 1024;
const KINDS = {
  jpg: { type: 'image/jpeg', max: 8 * MB },
  png: { type: 'image/png', max: 8 * MB },
  webp: { type: 'image/webp', max: 8 * MB },
  mp4: { type: 'video/mp4', max: 60 * MB },
} as const;
type Kind = keyof typeof KINDS;

const Params = z.object({
  farm: z.uuid(),
  file: z.string().regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp|mp4)$/),
});

/** Reads what the file really is, whatever its name says. */
export function sniff(b: Buffer): Kind | null {
  const ascii = (from: number, to: number) => b.toString('latin1', from, to);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (ascii(1, 4) === 'PNG' && b[0] === 0x89) return 'png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(4, 8) === 'ftyp') return 'mp4';
  return null;
}

const fail = (error: string) => Object.assign(new Error(error), { media: error });

/** Checks the first bytes and the size while the file streams through. */
function guard(kind: Kind): Transform {
  let size = 0;
  let head: Buffer | null = Buffer.alloc(0);
  return new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      if (size > KINDS[kind].max) return done(fail('too_large'));
      if (!head) return done(null, chunk);
      head = Buffer.concat([head, chunk]);
      if (head.length < 12) return done();
      if (sniff(head) !== kind) return done(fail('wrong_type'));
      const all = head;
      head = null;
      done(null, all);
    },
    flush(done) {
      done(head ? fail('wrong_type') : null); // shorter than any real photo
    },
  });
}

/** "bytes=100-" or "bytes=100-199". Video players ask for parts of a file. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

export const mediaRoutes =
  (storage: MediaStorage | null): FastifyPluginAsync =>
  async app => {
    app.addHook('onRequest', app.authenticate);
    // Hand the body over as a stream, so a video never has to fit in memory.
    app.removeAllContentTypeParsers();
    app.addContentTypeParser('*', (_req, body, done) => done(null, body));

    const inListing = async (url: string) =>
      (
        await app
          .requireDb()
          .select({ id: listingMedia.id })
          .from(listingMedia)
          .innerJoin(listings, eq(listings.id, listingMedia.listing_id))
          .where(
            and(
              eq(listingMedia.url, url),
              isNull(listingMedia.deleted_at),
              isNull(listings.deleted_at),
              ne(listings.status, 'removed'),
            ),
          )
          .limit(1)
      ).length > 0;

    const keyFor = async (req: FastifyRequest) => {
      const p = Params.safeParse(req.params);
      if (!p.success) return { ok: false, status: 400, error: 'invalid_name' } as const;
      if (!storage) return { ok: false, status: 503, error: 'media_not_configured' } as const;
      const key = `${p.data.farm}/${p.data.file}`;
      const member = (await farmIdsOf(app.requireDb(), req.user.sub)).includes(p.data.farm);
      if (!member && !(req.method !== 'PUT' && (await inListing(`media:${key}`)))) {
        return { ok: false, status: 403, error: 'farm_forbidden' } as const;
      }
      return {
        ok: true,
        key,
        kind: p.data.file.split('.')[1] as Kind,
        storage,
      } as const;
    };

    app.put('/:farm/:file', { bodyLimit: 60 * MB }, async (req, reply) => {
      const found = await keyFor(req);
      if (!found.ok) return reply.code(found.status).send({ error: found.error });
      const body = (req.body as Readable | undefined) ?? new PassThrough().end();
      const checked = guard(found.kind);
      // Listen from the start: a bad file can fail before the storage is ready to read it, and
      // an error without a listener stops the whole server.
      let failed: Error | undefined;
      checked.on('error', err => (failed = err));
      body.on('error', err => checked.destroy(err));
      try {
        await found.storage.put(found.key, body.pipe(checked));
      } catch (err) {
        body.unpipe();
        body.resume(); // read the rest, so the phone gets the answer
        const error = ((failed ?? err) as { media?: string }).media;
        if (!error) throw err;
        return reply.code(error === 'too_large' ? 413 : 415).send({ error });
      }
      return reply.code(201).send({ key: found.key });
    });

    app.get('/:farm/:file', async (req, reply) => {
      const found = await keyFor(req);
      if (!found.ok) return reply.code(found.status).send({ error: found.error });
      const size = await found.storage.size(found.key);
      if (size === null) return reply.code(404).send({ error: 'not_found' });
      const range = parseRange(req.headers.range, size);
      if (range) reply.code(206).header('content-range', `bytes ${range.start}-${range.end}/${size}`);
      return reply
        .header('accept-ranges', 'bytes')
        .type(KINDS[found.kind].type)
        .header('content-length', range ? range.end - range.start + 1 : size)
        .header('cache-control', 'private, max-age=31536000, immutable')
        .header('x-content-type-options', 'nosniff')
        .send(await found.storage.get(found.key, range ?? undefined));
    });
  };
