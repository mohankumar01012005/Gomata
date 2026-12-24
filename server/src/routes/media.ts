/**
 * Photos and videos of a farm. Only people on that farm can add or see them.
 *
 * PUT /media/<farm id>/<uuid>.<jpg|png|webp|mp4>   the raw file as body
 * GET /media/<farm id>/<uuid>.<ext>
 *
 * The phone picks the name, so sending the same photo again after a lost answer is harmless.
 */
import { PassThrough, Transform, type Readable } from 'node:stream';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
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

export const mediaRoutes =
  (storage: MediaStorage | null): FastifyPluginAsync =>
  async app => {
    app.addHook('onRequest', app.authenticate);
    // Hand the body over as a stream, so a video never has to fit in memory.
    app.removeAllContentTypeParsers();
    app.addContentTypeParser('*', (_req, body, done) => done(null, body));

    const keyFor = async (req: FastifyRequest) => {
      const p = Params.safeParse(req.params);
      if (!p.success) return { ok: false, status: 400, error: 'invalid_name' } as const;
      if (!storage) return { ok: false, status: 503, error: 'media_not_configured' } as const;
      if (!(await farmIdsOf(app.requireDb(), req.user.sub)).includes(p.data.farm)) {
        return { ok: false, status: 403, error: 'farm_forbidden' } as const;
      }
      return {
        ok: true,
        key: `${p.data.farm}/${p.data.file}`,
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
      const file = await found.storage.get(found.key);
      if (!file) return reply.code(404).send({ error: 'not_found' });
      return reply
        .type(KINDS[found.kind].type)
        .header('content-length', file.size)
        .header('cache-control', 'private, max-age=31536000, immutable')
        .header('x-content-type-options', 'nosniff')
        .send(file.stream);
    });
  };
