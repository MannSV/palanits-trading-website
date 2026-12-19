import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { issueToken, createTokenVerifier, createRateLimiter, securityHeaders, INLINE_SCRIPT_HASHES } from '../../server/security.mjs';
import { loadConfig } from '../../server/config.mjs';

const SECRET = 'x'.repeat(40);

test('tokens: valid after 3 s, too fast before, expired after 2 h, forged rejected', () => {
  const t0 = 1_000_000;
  const token = issueToken(SECRET, t0);
  const { verify } = createTokenVerifier(SECRET);
  assert.equal(verify(token, t0 + 1000), 'too_fast');
  assert.equal(verify(token, t0 + 5000), 'ok');
  assert.equal(verify(token, t0 + 3 * 60 * 60 * 1000), 'expired');
  assert.equal(verify(token.slice(0, -2) + 'AA', t0 + 5000), 'forbidden');
  assert.equal(verify(issueToken('y'.repeat(40), t0), t0 + 5000), 'forbidden');
  assert.equal(verify(undefined), 'forbidden');
  assert.equal(verify('a.b'), 'forbidden');
});

test('tokens: consumed token cannot be replayed; released token can be retried', () => {
  const t0 = 1_000_000;
  const token = issueToken(SECRET, t0);
  const v = createTokenVerifier(SECRET);
  v.consume(token, t0 + 5000);
  assert.equal(v.verify(token, t0 + 6000), 'expired');
  v.release(token);
  assert.equal(v.verify(token, t0 + 6000), 'ok');
});

test('rate limiter blocks after max hits within the window and recovers', () => {
  const check = createRateLimiter({ max: 2, windowMs: 1000 });
  assert.equal(check('1.1.1.1', 0).allowed, true);
  assert.equal(check('1.1.1.1', 10).allowed, true);
  const blocked = check('1.1.1.1', 20);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfter >= 1);
  assert.equal(check('2.2.2.2', 20).allowed, true, 'other IPs unaffected');
  assert.equal(check('1.1.1.1', 1500).allowed, true);
});

test('security headers: strict CSP, HSTS only over HTTPS', () => {
  const h = securityHeaders({ https: false });
  assert.match(h['Content-Security-Policy'], /default-src 'self'/);
  assert.match(h['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.doesNotMatch(h['Content-Security-Policy'], /unsafe-inline|unsafe-eval/);
  assert.equal(h['Strict-Transport-Security'], undefined);
  assert.ok(securityHeaders({ https: true })['Strict-Transport-Security']);
});

test('CSP hash matches the inline script in the layout', async () => {
  const layout = await readFile(new URL('../../src/partials/layout.html', import.meta.url), 'utf8');
  const scripts = [...layout.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const hash = `'sha256-${createHash('sha256').update(scripts[0]).digest('base64')}'`;
  assert.deepEqual(INLINE_SCRIPT_HASHES, [hash]);
});

test('config: form disabled unless delivery fully configured; log mode refused in production', () => {
  assert.equal(loadConfig({}).enquiry.mode, 'none');
  assert.equal(loadConfig({ ENQUIRY_DELIVERY: 'resend', RESEND_API_KEY: 'k' }).enquiry.mode, 'none');
  assert.equal(
    loadConfig({ ENQUIRY_DELIVERY: 'resend', RESEND_API_KEY: 'k', ENQUIRY_TO_EMAIL: 'a@b.co', ENQUIRY_FROM_EMAIL: 'c@b.co' }).enquiry.mode,
    'resend',
  );
  assert.equal(loadConfig({ ENQUIRY_DELIVERY: 'log', NODE_ENV: 'production' }).enquiry.mode, 'none');
  assert.equal(loadConfig({ ENQUIRY_DELIVERY: 'webhook', ENQUIRY_WEBHOOK_URL: 'http://x.com', NODE_ENV: 'production' }).enquiry.mode, 'none');
  assert.throws(() => loadConfig({ FORM_SECRET: 'short' }));
});
