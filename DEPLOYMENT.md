# Deployment and security

## 1. Hosting requirements

The site needs a host that can run a **Node.js 22.9+** process (for example Render, Railway, Fly.io, a VPS behind Nginx/Caddy, or similar). The enquiry form depends on the server. The pages themselves are static (`dist/`), but a static-only host cannot run the form.

Build and start commands:

```bash
npm ci --omit=dev && npm run build
```

```bash
npm start
```

`npm run build` needs no dev dependencies. Run it with `SITE_URL` set so canonical URLs and `sitemap.xml` are generated.

### Preview on GitHub Pages (not the production setup)

`.github/workflows/pages.yml` builds the site with `BASE_PATH=/palanits-trading-website` and `NOINDEX=true`, then
publishes `dist/` to GitHub Pages on every push to `main`. It is a static preview only:

- the enquiry form is disabled and says so (there is no server to receive it);
- the response headers in §4 are **not** applied, because GitHub Pages sets its own headers;
- every page carries `<meta name="robots" content="noindex">`, so the unfinished site stays out of search results.

To turn it on once: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**, then re-run
the workflow from the **Actions** tab (or push to `main`). To turn it off, set Source to "None" or delete the workflow.

## 2. Environment variables

Set these in the hosting provider's dashboard. Never commit real values. `.env.example` lists the names only.

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | Yes | `production` |
| `PORT` | Usually set by host | Listening port (default 3000) |
| `HOST` | Optional | Bind address (default `0.0.0.0` in production) |
| `SITE_URL` | Yes | e.g. `https://www.yourdomain.com`. Used at build time and for the form's origin check. |
| `TRUST_PROXY` | When behind a proxy or platform load balancer | `true` makes the server read `X-Forwarded-Proto` and the last `X-Forwarded-For` entry. Only enable it when exactly one trusted proxy sits in front, otherwise clients can spoof their IP. |
| `FORCE_HTTPS` | Recommended | `true`: redirects HTTP to HTTPS (308) and sends HSTS |
| `FORM_SECRET` | Yes | Random string of at least 32 characters for signing form tokens. Generate one with `openssl rand -hex 32`. |
| `ENQUIRY_DELIVERY` | To enable the form | `resend` or `webhook`. Leave empty to keep the form disabled (it shows "not active yet"). `log` works only outside production. |
| `RESEND_API_KEY`, `ENQUIRY_TO_EMAIL`, `ENQUIRY_FROM_EMAIL` | For `resend` | Email API key, inbox(es) receiving enquiries (comma-separated), and a sender address on a domain verified with the provider |
| `ENQUIRY_WEBHOOK_URL`, `ENQUIRY_WEBHOOK_SECRET` | For `webhook` | HTTPS endpoint receiving JSON. When the secret is set, the body is signed (`X-Palanits-Signature: sha256=<hmac>`). |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MINUTES` | Optional | Default: 5 submissions per IP per 15 minutes |

## 3. Making the enquiry form work

The form is deliberately disabled until a delivery service is configured. It never tells a visitor a message was sent unless delivery succeeded.

**Option A: email via Resend** (or adapt `deliverEnquiry` in `server/enquiry.mjs` for another provider's HTTPS API)
1. Create an account and verify your domain (SPF/DKIM DNS records).
2. Create an API key with sending permission only.
3. Set `ENQUIRY_DELIVERY=resend`, `RESEND_API_KEY`, `ENQUIRY_TO_EMAIL`, and `ENQUIRY_FROM_EMAIL` (e.g. `website@yourdomain.com`).
4. Submit a test enquiry and confirm it arrives, and that "Reply" goes to the visitor's address.

**Option B: webhook** (automation tools, CRM, or your own endpoint)
1. Set `ENQUIRY_DELIVERY=webhook`, `ENQUIRY_WEBHOOK_URL` (https), and `ENQUIRY_WEBHOOK_SECRET`.
2. On the receiving side, verify `X-Palanits-Signature` before trusting the data.

Delivery has not been tested against a live provider from this build environment: the provider's API host was not reachable. Both paths are covered by unit tests with a mocked HTTP client.

## 4. Protections implemented

**Response headers (every response)**
- `Content-Security-Policy`: `default-src 'self'`, no inline scripts except one hashed snippet, no `unsafe-inline` or `unsafe-eval`, `frame-ancestors 'none'`, `form-action 'self'`, `object-src 'none'`, `base-uri 'self'`. Adds `upgrade-insecure-requests` over HTTPS.
- `Strict-Transport-Security: max-age=31536000` (HTTPS only). Add `includeSubDomains` or `preload` only once every subdomain serves HTTPS.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment, usb disabled), `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy: same-origin`.

**Static file serving**
- Only files inside `dist/` with a known extension are served. Path traversal, encoded traversal and null bytes return the 404 page.
- Only `GET` and `HEAD` are allowed for pages. `POST` is allowed only on `/api/enquiry`.
- HTML is served with `no-cache`, the contact page with `no-store`, and versioned CSS/JS and fonts with a one-year immutable cache.

**Enquiry endpoint (`POST /api/enquiry`)**
- Same-origin check (`Origin`, falling back to `Referer`).
- Accepts only `application/json` or `application/x-www-form-urlencoded`. Body limit 16 KB.
- Per-IP rate limit (in memory) with `429` and `Retry-After`.
- Honeypot field: bots that fill it receive a fake success and nothing is delivered.
- Signed, single-use form token (HMAC-SHA256). Rejected if submitted under 3 seconds or over 2 hours after loading, if forged, or if replayed.
- Server-side validation of every field: lengths, email and phone format, allow-listed enquiry types and categories, required consent. Unicode normalisation and removal of control and bidi characters. Line breaks are removed from single-line fields, which prevents email header injection.
- Email body is **plain text only**, so submitted content cannot inject HTML. `Reply-To` is the validated visitor email.
- Webhook requests use a 10-second timeout, refuse redirects, and carry an optional HMAC signature.
- Errors are logged without the enquiry content.

**Client side**
- No cookies, local storage, analytics or third-party requests.
- User-facing messages are built with `textContent`, never `innerHTML`.
- The server never sends secrets to the browser.

## 5. Responsibilities that remain with the host and owner

- **TLS certificate and HTTPS**: provided by the host or reverse proxy. Then enable `FORCE_HTTPS=true`.
- **DDoS protection and network-level rate limiting**: the in-memory rate limiter is per process. It resets on restart and is not shared between multiple instances. For high traffic or several instances, add rate limiting at the proxy or CDN (e.g. a WAF rule on `/api/enquiry`).
- **CAPTCHA**: not included, to avoid third-party scripts. If spam gets through the honeypot, token and rate limit, consider a privacy-friendly challenge and update the CSP accordingly.
- **Secrets management**: rotate `FORM_SECRET` and API keys if exposed. Restrict API keys to sending only.
- **Email authentication**: SPF, DKIM and DMARC for the sending domain.
- **Logs**: the host's access logs contain IP addresses. Set a retention period consistent with the privacy notice.
- **Dependency updates**: the runtime has no npm dependencies. Keep Node.js on a supported LTS version and patch it regularly. `axe-core` is a dev-only test tool.
- **Backups and monitoring**: uptime monitoring of `/` and alerts on repeated `delivery failed` log lines.
- **Legal review**: privacy notice and any regulated-product claims.

This list documents specific measures. It is not a guarantee that the site is free of vulnerabilities.

## 6. Example reverse proxy (Nginx)

```nginx
server {
  listen 443 ssl http2;
  server_name www.yourdomain.com;
  # ssl_certificate ... (managed by certbot or your host)
  client_max_body_size 32k;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;  # set, not append: one trusted value
  }
}
server { listen 80; server_name www.yourdomain.com; return 301 https://$host$request_uri; }
```

With this setup, use `TRUST_PROXY=true` and `FORCE_HTTPS=true`.
