import { createHash, timingSafeEqual } from 'crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Timing-safe API key check. Compares fixed-length SHA-256 digests so timing leaks neither the
 * key's length nor its contents. A missing or empty `provided` never matches.
 */
export function matchesApiKey(
  provided: string | undefined,
  expected: string,
): boolean {
  if (!provided) return false;
  return timingSafeEqual(digest(provided), digest(expected));
}
