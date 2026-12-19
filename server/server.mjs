// Palanits Trading web server.
// Serves the built site from dist/ with security headers and handles POST /api/enquiry.
// Uses only Node.js built-ins. Start with `npm start` after `npm run build`.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.mjs';
import { securityHeaders, issueToken, createTokenVerifier, createRateLimiter } from './security.mjs';
import { validateEnquiry, deliverEnquiry } from './enquiry.mjs';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const MAX_BODY_BYTES = 16 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

// Clean URL -> file. Anything not listed falls through to files under dist/ or the 404 page.
const PAGES = {
  '/': 'index.html',
  '/about': 'about.html',
  '/products': 'products.html',
  '/services': 'services.html',
  '/compliance': 'compliance.html',
  '/contact': 'contact.html',
  '/privacy': 'privacy.html',
  '/enquiry-sent': 'enquiry-sent.html',
  '/enquiry-error': 'enquiry-error.html',
};

export function createApp(config, { fetchImpl = fetch, logger = console } = {}) {
  const tokens = createTokenVerifier(config.formSecret);
  const rateLimit = createRateLimiter(config.rateLimit);
  const formReady = config.enquiry.mode !== 'none';
  const fileCache = new Map();

  async function loadFile(rel) {
    if (config.production && fileCache.has(rel)) return fileCache.get(rel);
    const data = await readFile(path.join(DIST, rel));
    if (config.production) fileCache.set(rel, data);
    return data;
  }

  const isHttps = (req) =>
    config.trustProxy ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' : Boolean(req.socket.encrypted);

  const clientIp = (req) => {
    if (config.trustProxy) {
      // Use the entry appended by the (single) trusted proxy: the rightmost one.
      // Earlier entries can be set by the client and must not be trusted for rate limiting.
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
      if (forwarded) return forwarded;
    }
    return req.socket.remoteAddress || 'unknown';
  };

  function send(res, status, body, headers = {}) {
    res.writeHead(status, headers);
    res.end(body);
  }

  function sendJson(res, status, payload, extra = {}) {
    send(res, status, JSON.stringify(payload), {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extra,
    });
  }

  async function sendPage(req, res, rel, status = 200) {
    let html = (await loadFile(rel)).toString('utf8');
    let cache = 'no-cache';
    if (rel === 'contact.html') {
      // Inject a fresh signed token and the form status at request time.
      html = html
        .replace('name="token" value=""', `name="token" value="${issueToken(config.formSecret)}"`)
        .replace('data-form-status="unavailable"', `data-form-status="${formReady ? 'ready' : 'unavailable'}"`);
      if (!formReady) html = html.replace('id="form-unavailable" hidden', 'id="form-unavailable"');
      cache = 'no-store';
    }
    const body = Buffer.from(html);
    send(res, status, req.method === 'HEAD' ? undefined : body, {
      'Content-Type': MIME['.html'],
      'Content-Length': body.length,
      'Cache-Control': cache,
    });
  }

  async function serveStatic(req, res, url) {
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return sendPage(req, res, '404.html', 404);
    }
    if (pathname.includes('\0')) return sendPage(req, res, '404.html', 404);

    // Canonical URLs: /about.html and /about/ redirect to /about.
    if (pathname.endsWith('.html')) {
      const clean = pathname === '/index.html' ? '/' : pathname.slice(0, -5);
      if (PAGES[clean]) return send(res, 301, undefined, { Location: clean + url.search });
    }
    if (pathname.length > 1 && pathname.endsWith('/')) {
      const clean = pathname.replace(/\/+$/, '');
      if (PAGES[clean]) return send(res, 301, undefined, { Location: clean + url.search });
    }

    if (PAGES[pathname]) return sendPage(req, res, PAGES[pathname]);

    // Static files: resolve inside dist/ only.
    const filePath = path.resolve(DIST, '.' + path.posix.normalize(pathname));
    if (!filePath.startsWith(DIST + path.sep)) return sendPage(req, res, '404.html', 404);
    const ext = path.extname(filePath).toLowerCase();
    if (!MIME[ext] || ext === '.html') return sendPage(req, res, '404.html', 404);

    try {
      const info = await stat(filePath);
      if (!info.isFile()) return sendPage(req, res, '404.html', 404);
    } catch {
      return sendPage(req, res, '404.html', 404);
    }

    const rel = path.relative(DIST, filePath);
    const body = await loadFile(rel);
    const versioned = url.searchParams.has('v') || rel.startsWith(`assets${path.sep}fonts`);
    send(res, 200, req.method === 'HEAD' ? undefined : body, {
      'Content-Type': MIME[ext],
      'Content-Length': body.length,
      'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    });
  }

  function sameOrigin(req) {
    const host = req.headers.host;
    const allowed = new Set();
    if (config.siteOrigin) allowed.add(config.siteOrigin);
    if (host) {
      allowed.add(`https://${host}`);
      if (!config.production) allowed.add(`http://${host}`);
      if (config.production && !config.forceHttps && !isHttps(req)) allowed.add(`http://${host}`);
    }
    const origin = req.headers.origin;
    if (origin) return allowed.has(origin);
    const referer = req.headers.referer;
    if (referer) {
      try {
        return allowed.has(new URL(referer).origin);
      } catch {
        return false;
      }
    }
    return false;
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          reject(Object.assign(new Error('too large'), { code: 'too_large' }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  async function handleEnquiry(req, res) {
    const wantsJson = String(req.headers.accept || '').includes('application/json');
    const fail = (status, error, extra = {}, headers = {}) =>
      wantsJson
        ? sendJson(res, status, { ok: false, error, ...extra }, headers)
        : send(res, 303, undefined, { Location: '/enquiry-error', 'Cache-Control': 'no-store' });

    if (!sameOrigin(req)) return fail(403, 'forbidden');

    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json' && type !== 'application/x-www-form-urlencoded') {
      return fail(415, 'unsupported_media_type');
    }
    if (Number(req.headers['content-length'] || 0) > MAX_BODY_BYTES) return fail(413, 'too_large');

    const limit = rateLimit(clientIp(req));
    if (!limit.allowed) return fail(429, 'rate_limited', {}, { 'Retry-After': String(limit.retryAfter) });

    let raw;
    try {
      const text = await readBody(req);
      raw = type === 'application/json' ? JSON.parse(text) : Object.fromEntries(new URLSearchParams(text));
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('bad body');
    } catch (err) {
      return err.code === 'too_large' ? fail(413, 'too_large') : fail(400, 'bad_request');
    }

    // Honeypot: real visitors never see or fill this field. Pretend success so bots learn nothing.
    if (typeof raw.website === 'string' && raw.website.trim() !== '') {
      logger.warn('[enquiry] honeypot triggered; submission discarded');
      return wantsJson ? sendJson(res, 200, { ok: true }) : send(res, 303, undefined, { Location: '/enquiry-sent' });
    }

    const tokenResult = tokens.verify(raw.token);
    if (tokenResult !== 'ok') return fail(400, tokenResult);

    if (!formReady) return fail(503, 'not_configured');

    const result = validateEnquiry(raw);
    if (!result.ok) return fail(422, 'validation', { fields: result.fields });

    tokens.consume(raw.token);
    try {
      await deliverEnquiry(config.enquiry, result.data, { fetchImpl, logger });
    } catch (err) {
      tokens.release(raw.token);
      logger.error(`[enquiry] delivery failed: ${err.message}`);
      return fail(502, 'delivery_failed');
    }

    // A fresh token lets the visitor send a follow-up enquiry without reloading.
    return wantsJson
      ? sendJson(res, 200, { ok: true, token: issueToken(config.formSecret) })
      : send(res, 303, undefined, { Location: '/enquiry-sent' });
  }

  return async function handler(req, res) {
    const https = isHttps(req);
    for (const [key, value] of Object.entries(securityHeaders({ https: https || config.forceHttps }))) {
      res.setHeader(key, value);
    }

    try {
      const url = new URL(req.url || '/', 'http://localhost');

      if (config.forceHttps && !https) {
        const host = config.siteOrigin ? new URL(config.siteOrigin).host : req.headers.host;
        return send(res, 308, undefined, { Location: `https://${host}${url.pathname}${url.search}` });
      }

      if (url.pathname === '/api/enquiry') {
        if (req.method !== 'POST') {
          return sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, { Allow: 'POST' });
        }
        return await handleEnquiry(req, res);
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return send(res, 405, undefined, { Allow: 'GET, HEAD' });
      }
      return await serveStatic(req, res, url);
    } catch (err) {
      logger.error(`[server] ${err.stack || err.message}`);
      if (!res.headersSent) send(res, 500, 'Internal Server Error', { 'Content-Type': 'text/plain; charset=utf-8' });
      else res.end();
    }
  };
}

// Start the server when run directly (not when imported by tests).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = loadConfig();
  for (const warning of config.warnings) console.warn(`warning: ${warning}`);
  try {
    await stat(path.join(DIST, 'index.html'));
  } catch {
    console.error('dist/ is missing. Run `npm run build` first.');
    process.exit(1);
  }
  const server = createServer(createApp(config));
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.listen(config.port, config.host, () => {
    console.log(`Palanits Trading site on http://${config.host}:${config.port} (enquiry delivery: ${config.enquiry.mode})`);
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
