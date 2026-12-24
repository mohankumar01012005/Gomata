/**
 * Sends the login code by SMS. No provider is chosen yet: they cost money per message and, in
 * India, need a registered sender name and text (DLT). To add one, return a sender here that
 * calls its API with the key from the environment, and nothing else in the server changes.
 */
import type { Env } from './env.js';

export interface SmsSender {
  /** Throws when the provider did not accept the message. */
  sendCode(phone: string, code: string): Promise<void>;
}

export function smsSender(_env: Env): SmsSender | null {
  return null;
}
