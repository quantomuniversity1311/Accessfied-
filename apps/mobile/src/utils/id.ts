import * as Crypto from 'expo-crypto';

/** A random UUID v4 for an Idempotency-Key. */
export function newRequestId(): string {
  return Crypto.randomUUID();
}
