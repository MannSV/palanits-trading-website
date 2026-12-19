// Integration tests against the real request handler and the built dist/ folder.
// Run `npm run build` first (npm test does not build).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { access } from 'node:fs/promises';
import { createApp } from '../../server/server.mjs';
import { loadConfig } from '../../server/config.mjs';

const quiet = { log() {}, warn() {}, error() {} };
let base;
let server;
let unconfiguredBase;
let unconfigured;
const delivered = [];

async function start(env, opts) {
  const s = createServer(createApp(loadConfig(env), opts));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return [s, `http://127.0.0.1:${s.address().port}`];
}

before(async () => {
  await access(new URL('../../dist/index.html', import.meta.url)).catch(() => {
    throw new Error('dist/ missing: run `npm run build` before tests');
  });
  [server, base] = await start(
    { ENQUIRY_DELIVERY: 'log', FORM_SECRET: 'z'.repeat(40), RATE_LIMIT_MAX: '20' },
    { logger: { ...quiet, log: (m) => delivered.push(m) } },
  );
  [unconfigured, unconfiguredBase] = await start({ FORM_SECRET: 'z'.repeat(40) }, { logger: quiet });
});
after(() => {
  server.close();
  unconfigured.close();
});

const valid = {
  name: 'Asha Patel',
  company: 'Example Distributors',
  email: 'asha@example.com',
  country: 'India',
  enquiryType: 'buy',
  category: '',
  message: 'We need 500 cartons delivered to Mumbai next month.',
  consent: 'yes',
};

// Tokens must be at least 3 seconds old; issue one by loading the page, then age it.
async function getToken(b = base) {
  const html = await (await fetch(`${b}/contact`)).text();
  return html.match(/name="token" value="([^"]+)"/)[1];
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function post(b, body, headers = {}) {
  return fetch(`${b}/api/enquiry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Origin: b, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
    redirect: 'manual',
  });
}

test('pages are served on clean URLs with security headers', async () => {
  for (const p of ['/', '/about', '/products', '/services', '/compliance', '/contact', '/privacy']) {
    const res = await fetch(base + p);
    assert.equal(res.status, 200, p);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
  }
});

test('unknown paths and traversal attempts return the custom 404 page', async () => {
  for (const p of ['/nope', '/../package.json', '/%2e%2e/server/config.mjs', '/assets/../../.env', '/%00', '/server/server.mjs']) {
    const res = await fetch(base + p);
    assert.equal(res.status, 404, p);
    assert.match(await res.text(), /We couldn't find that page/);
  }
});

test('.html and trailing-slash URLs redirect to the clean URL', async () => {
  const a = await fetch(`${base}/about.html`, { redirect: 'manual' });
  assert.equal(a.status, 301);
  assert.equal(a.headers.get('location'), '/about');
  const b = await fetch(`${base}/products/`, { redirect: 'manual' });
  assert.equal(b.headers.get('location'), '/products');
});

test('only GET/HEAD for pages; only POST for the API', async () => {
  assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
  assert.equal((await fetch(`${base}/api/enquiry`)).status, 405);
  assert.equal((await fetch(`${base}/`, { method: 'HEAD' })).status, 200);
});

test('contact page gets a fresh token and ready status, and is not cached', async () => {
  const res = await fetch(`${base}/contact`);
  const html = await res.text();
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(html, /data-form-status="ready"/);
  assert.match(html, /id="form-unavailable" hidden/);
});

test('unconfigured server shows the notice and refuses with not_configured', async () => {
  const html = await (await fetch(`${unconfiguredBase}/contact`)).text();
  assert.match(html, /data-form-status="unavailable"/);
  assert.doesNotMatch(html, /id="form-unavailable" hidden/);
  const token = await getToken(unconfiguredBase);
  await wait(3100);
  const res = await post(unconfiguredBase, { ...valid, token });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'not_configured');
});

test('enquiry flow: cross-origin, bad token, too fast, validation, success, replay', async () => {
  const token = await getToken();

  const cross = await post(base, { ...valid, token }, { Origin: 'https://evil.example' });
  assert.equal(cross.status, 403);

  const fast = await post(base, { ...valid, token });
  assert.equal((await fast.json()).error, 'too_fast');

  await wait(3100);
  const forged = await post(base, { ...valid, token: token.slice(0, -3) + 'abc' });
  assert.equal((await forged.json()).error, 'forbidden');

  const invalid = await post(base, { ...valid, email: 'bad', token });
  assert.equal(invalid.status, 422);
  assert.ok((await invalid.json()).fields.email);

  const ok = await post(base, { ...valid, token });
  const body = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(body.ok, true);
  assert.ok(body.token, 'fresh token returned');
  assert.ok(delivered.some((m) => m.includes('Example Distributors')));

  const replay = await post(base, { ...valid, token });
  assert.equal((await replay.json()).error, 'expired');
});

test('honeypot submissions get a fake success and are not delivered', async () => {
  const before = delivered.length;
  const token = await getToken();
  const res = await post(base, { ...valid, token, website: 'http://spam.example' });
  assert.equal(res.status, 200);
  assert.equal(delivered.length, before);
});

test('rejects wrong content type, malformed JSON and oversized bodies', async () => {
  assert.equal((await post(base, 'x', { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post(base, '{bad json')).status, 400);
  assert.equal((await post(base, JSON.stringify({ message: 'x'.repeat(20_000) }))).status, 413);
});

test('rate limit returns 429 with Retry-After', async () => {
  let last;
  for (let i = 0; i < 25; i++) last = await post(base, '{}');
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get('retry-after')) > 0);
});

test('no-JS form posts redirect to result pages', async () => {
  const res = await fetch(`${unconfiguredBase}/api/enquiry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: unconfiguredBase },
    body: new URLSearchParams({ ...valid, token: 'bad' }),
    redirect: 'manual',
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/enquiry-error');
});
