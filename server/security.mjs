// Security helpers: response headers, form tokens and rate limiting.
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

// SHA-256 of the one inline script in src/partials/layout.html
// (document.documentElement.classList.add("js")). Update both together; a unit test checks they match.
export const INLINE_SCRIPT_HASHES = ["'sha256-qOhFsq0QMV2REqNwk5hGH5bZE9SkX6gt6yeyKdYPv+U='"];

export function securityHeaders({ https }) {
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${INLINE_SCRIPT_HASHES.join(' ')}`,
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "manifest-src 'self'",
  ];
  if (https) csp.push('upgrade-insecure-requests');

  const headers = {
    'Content-Security-Policy': csp.join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Permitted-Cross-Domain-Policies': 'none',
  };
  if (https) headers['Strict-Transport-Security'] = 'max-age=31536000';
  return headers;
}

// --- Form tokens -----------------------------------------------------------
// A token is "<issuedAtMs>.<nonce>.<hmac>". It proves the form was loaded from this site,
// lets us reject submissions made too quickly (bots) or too late, and is single use.
const MIN_FILL_MS = 3_000;
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

const sign = (secret, payload) => createHmac('sha256', secret).update(payload).digest('base64url');

export function issueToken(secret, now = Date.now()) {
  const payload = `${now}.${randomBytes(12).toString('base64url')}`;
  return `${payload}.${sign(secret, payload)}`;
}

export function createTokenVerifier(secret) {
  const used = new Map(); // token -> expiry

  /** Returns 'ok' | 'forbidden' | 'expired' | 'too_fast'. Does not consume the token. */
  function verify(token, now = Date.now()) {
    if (typeof token !== 'string' || token.length > 200) return 'forbidden';
    const parts = token.split('.');
    if (parts.length !== 3) return 'forbidden';
    const [issued, nonce, mac] = parts;
    const expected = Buffer.from(sign(secret, `${issued}.${nonce}`));
    const given = Buffer.from(mac);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return 'forbidden';

    const age = now - Number(issued);
    if (!Number.isFinite(age) || age < 0) return 'forbidden';
    if (age > MAX_AGE_MS) return 'expired';
    if (age < MIN_FILL_MS) return 'too_fast';
    if (used.has(token)) return 'expired';
    return 'ok';
  }

  /** Reserves a token for a submission, so it cannot be replayed or used twice at once. */
  function consume(token, now = Date.now()) {
    for (const [t, exp] of used) if (exp < now) used.delete(t);
    used.set(token, now + MAX_AGE_MS);
  }

  /** Releases a token reserved with consume() when delivery failed, so the visitor can retry. */
  function release(token) {
    used.delete(token);
  }

  return { verify, consume, release };
}

// --- Rate limiting (in memory, per process) ---------------------------------
export function createRateLimiter({ max, windowMs }) {
  const hits = new Map(); // ip -> timestamps

  return function check(ip, now = Date.now()) {
    if (hits.size > 10_000) {
      for (const [key, list] of hits) if (!list.some((t) => now - t < windowMs)) hits.delete(key);
    }
    const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      hits.set(ip, recent);
      const retryAfter = Math.ceil((windowMs - (now - recent[0])) / 1000);
      return { allowed: false, retryAfter };
    }
    recent.push(now);
    hits.set(ip, recent);
    return { allowed: true };
  };
}
