# Palanits Trading website

Company website for **Palanits Trading**, a B2B wholesale trading, distribution, import and export firm based in Gujarat, India.

- Plain HTML, CSS and JavaScript pages assembled by a small build script (no framework).
- A dependency-free Node.js server that serves the site with security headers and handles the enquiry form.
- No cookies, analytics or third-party scripts. Fonts are self-hosted.

## Quick start

Requirements: Node.js 22.9 or newer.

```bash
npm install
```

```bash
cp .env.example .env
```

For local testing of the form, set `ENQUIRY_DELIVERY=log` in `.env` (enquiries are printed to the terminal).

```bash
npm run dev
```

Open http://127.0.0.1:3000.

| Command | What it does |
|---|---|
| `npm run build` | Builds `src/` into `dist/` (set `SITE_URL` to add canonical URLs and `sitemap.xml`; `BASE_PATH` to serve from a sub-folder; `NOINDEX=true` for previews) |
| `npm start` | Serves `dist/` (production entry point; run `npm run build` first) |
| `npm run dev` | Build, then start with variables from `.env` |
| `npm test` | Unit and server tests (needs a built `dist/`) |
| `npm run test:e2e` | Build, then the Playwright browser audit (overflow, links, accessibility, menu, form) |
| `node scripts/generate-images.mjs` | Regenerate favicon, app icons and the social image after a logo change |

The browser audit and image script need Playwright with Chromium. With a global install, prefix the command with `NODE_PATH="$(npm root -g)"`.

## Online preview (GitHub Pages)

Every push to `main` publishes a static preview through `.github/workflows/pages.yml` to
https://mannsv.github.io/palanits-trading-website/ . The preview has no server: the enquiry form shows
"not active yet", security headers are not sent, and pages are marked `noindex`. One-time setup:
repository **Settings → Pages → Source: GitHub Actions**. The real launch uses the Node server (`DEPLOYMENT.md`).

## Project layout

```
site.config.json        Business details (contact, registrations). Empty values are hidden.
src/pages/              One HTML file per page, starting with a <!-- page {JSON} --> block
src/partials/           layout.html, header.html, footer.html, logo.html
src/assets/css/site.css All styles (design tokens at the top)
src/assets/js/          main.js (menu, year) and enquiry.js (form)
src/assets/img|fonts/   Images and self-hosted fonts
src/static/             Files copied to the site root (favicon.ico, manifest)
scripts/build.mjs       Build script
server/                 server.mjs (HTTP), security.mjs (headers, tokens, rate limit),
                        enquiry.mjs (validation, delivery), config.mjs (environment)
tests/unit/             node:test tests
tests/e2e/              Browser audit
```

## Common changes

- **Add contact details or registration numbers:** edit `site.config.json` and rebuild. Email becomes a `mailto:` link and phone a `tel:` link automatically.
- **Edit page text:** edit the file in `src/pages/`. The JSON block at the top sets the title, meta description and URL.
- **Add a page:** create `src/pages/new-page.html` with a page block, add the clean URL to `PAGES` in `server/server.mjs`, and add navigation links in `src/partials/`.
- **Change the inline script in `layout.html`:** update its hash in `server/security.mjs`. A unit test fails if they differ.

## Related documents

- `PROGRESS.md`: build progress, decisions and next steps
- `CONTENT_CHECKLIST.md`: business information still needed from the owner
- `DEPLOYMENT.md`: hosting, environment variables and security settings
- `WEBSITE_TEST_SHEET.md`: manual test cases
