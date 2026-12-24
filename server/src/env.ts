import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().default(''),
  JWT_SECRET: z.string().default(''),
  /** Folder for photos and videos. In production it must be a disk that is kept. */
  MEDIA_DIR: z.string().default(''),
  /** Shown on the privacy page and the page about deleting an account. */
  CONTACT_EMAIL: z.string().default(''),
  /** "true" when the server runs behind a load balancer, so limits count people and not the balancer. */
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const env = EnvSchema.parse(source);
  if (env.NODE_ENV === 'production') {
    if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
    if (env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  }
  return env;
}

export const isDev = (env: Env) => env.NODE_ENV !== 'production';
