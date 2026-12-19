// Reads and validates configuration from environment variables.
// Secrets only ever come from the environment; nothing here is sent to the browser.
import { randomBytes } from 'node:crypto';

const bool = (v) => ['1', 'true', 'yes', 'on'].includes(String(v || '').trim().toLowerCase());
const int = (v, fallback, min, max) => {
  const n = Number.parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const warnings = [];

  let siteOrigin = '';
  if (env.SITE_URL) {
    try {
      siteOrigin = new URL(env.SITE_URL).origin;
    } catch {
      throw new Error('SITE_URL is not a valid URL');
    }
  }

  let formSecret = env.FORM_SECRET || '';
  if (formSecret && formSecret.length < 32) {
    throw new Error('FORM_SECRET must be at least 32 characters');
  }
  if (!formSecret) {
    if (production) warnings.push('FORM_SECRET is not set: form tokens will be invalidated on every restart.');
    formSecret = randomBytes(32).toString('hex');
  }

  const delivery = (env.ENQUIRY_DELIVERY || '').trim().toLowerCase();
  const enquiry = { mode: 'none' };

  if (delivery === 'resend') {
    const missing = ['RESEND_API_KEY', 'ENQUIRY_TO_EMAIL', 'ENQUIRY_FROM_EMAIL'].filter((k) => !env[k]);
    if (missing.length) warnings.push(`ENQUIRY_DELIVERY=resend but ${missing.join(', ')} not set: form disabled.`);
    else
      Object.assign(enquiry, {
        mode: 'resend',
        apiKey: env.RESEND_API_KEY,
        to: env.ENQUIRY_TO_EMAIL,
        from: env.ENQUIRY_FROM_EMAIL,
      });
  } else if (delivery === 'webhook') {
    let ok = false;
    try {
      const u = new URL(env.ENQUIRY_WEBHOOK_URL || '');
      ok = u.protocol === 'https:' || (!production && u.protocol === 'http:');
    } catch {
      ok = false;
    }
    if (!ok) warnings.push('ENQUIRY_DELIVERY=webhook but ENQUIRY_WEBHOOK_URL is missing or not https: form disabled.');
    else Object.assign(enquiry, { mode: 'webhook', url: env.ENQUIRY_WEBHOOK_URL, secret: env.ENQUIRY_WEBHOOK_SECRET || '' });
  } else if (delivery === 'log') {
    if (production) warnings.push('ENQUIRY_DELIVERY=log is ignored in production: form disabled.');
    else enquiry.mode = 'log';
  } else if (delivery) {
    warnings.push(`Unknown ENQUIRY_DELIVERY "${delivery}": form disabled.`);
  }

  return {
    production,
    port: int(env.PORT, 3000, 1, 65535),
    host: env.HOST || (production ? '0.0.0.0' : '127.0.0.1'),
    siteOrigin,
    trustProxy: bool(env.TRUST_PROXY),
    forceHttps: bool(env.FORCE_HTTPS),
    formSecret,
    enquiry,
    rateLimit: {
      max: int(env.RATE_LIMIT_MAX, 5, 1, 1000),
      windowMs: int(env.RATE_LIMIT_WINDOW_MINUTES, 15, 1, 1440) * 60_000,
    },
    warnings,
  };
}
