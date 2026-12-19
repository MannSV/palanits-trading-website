# Palanits Trading website: progress report

Last updated: 2026-12-19

## 1. What was found

### Existing project
- `/home/user` was **empty**: no code, no assets, no git repository. Everything is new.
- Tooling available: Node 22, npm 10, Python 3.13, Playwright + Chromium (preinstalled).

### Project brief (ChatGPT shared conversation "PALANITS")
At first the link was blocked by the environment's network policy. The owner approved access, and the conversation was read through ChatGPT's public share-data endpoint.

**Confirmed facts used on the site** (all stated or confirmed by the owner in the brief):

| Fact | Value |
|---|---|
| Business name | PALANITS TRADING |
| Structure | Partnership firm, 2 partners |
| Location | Gujarat, India (state only; no city or address given) |
| Business nature | General trading; wholesale trading and distribution |
| Operations | Domestic buying and selling in India, import and export |
| Activities | General trading, wholesale trading, domestic distribution, import and export, B2B trading, sourcing and procurement, international commercial trading |
| Markets | India and multiple international markets (no specific countries) |
| Core categories (11) | Pharmaceutical and Medicinal Products; Healthcare Products; OTC Healthcare Products; Medical Devices; Dental Care Products; Personal Care Products; Haircare Products; Cosmetics and Beauty Products; Fragrances and Perfumes; Nutrition and Nutritional Products; FMCG Products |
| Optional expansion (2) | Food and Beverage Products; Household and General Merchandise |
| Status | New business. Setup roadmap ran from 6 Dec 2026 to a target of 5 Jan 2027. GST, IEC and product licences were still to be obtained and are **not** confirmed. |

**Important constraint from the brief:** the brief says repeatedly that GST and IEC registration do not authorise trade in regulated goods (medicines, medical devices, nutrition, and so on). The site therefore states a compliance-first policy and **does not claim any licence, registration or certification**.

### Reference sites (inspiration only; nothing copied)
- **sbmtrading.pl**: Polish B2B wholesaler and exporter of cosmetics, fragrances, haircare and FMCG. It uses long single-page sections, unverifiable superlatives ("one of the largest"), and lists courier names as trust signals.
- **vekadepharma.com**: UK wholesaler of medicines, health and beauty products. It has a category grid, a single testimonial, and contact details with business hours.
- **What Palanits can do better:** clear multi-page structure, honest and verifiable copy, a visible compliance stance (credibility matters most for pharma/healthcare trade), an enquiry form that captures structured B2B requirements, and strong accessibility and performance.

## 2. Missing business information
See `CONTENT_CHECKLIST.md` for the full, actionable list. Key gaps:
- Email, phone, registered address and city. The site shows **no** contact details until they are provided; the enquiry form is the contact route.
- Website domain (needed for canonical URLs, social previews and the sitemap).
- GST number, IEC, and any product licences. These are not shown until obtained and verified.
- Logo. A draft wordmark and mark were designed and are easy to replace.
- Partner names and roles, if they should be shown.
- Business email service for receiving enquiries (needed before the form can send).

None of these blocks the build. They are tracked as owner actions.

## 3. Build plan
1. **Foundation**: zero-runtime-dependency Node project; a small build script that assembles pages from shared partials into `dist/`; a site config file for contact details (rendered only when filled in).
2. **Identity**: palette, self-hosted fonts, draft logo, favicon set, social preview image.
3. **Pages**: Home, About, Products, Services, Compliance, Contact (enquiry form), Privacy notice, custom 404.
4. **Server**: Node `http` server for static files with security headers, optional HTTPS enforcement, and an enquiry API with server-side validation, honeypot, signed timing token, same-origin check, rate limit, and size limits. Delivery goes through an email API or a webhook configured by environment variables. When neither is configured, the form honestly reports that it is not active.
5. **Quality**: unit tests (validation, server), a Playwright audit (overflow at common viewports, console errors, broken links/assets, mobile navigation keyboard behaviour, axe accessibility scan, form behaviour).
6. **Docs**: README, DEPLOYMENT (security and hosting), CONTENT_CHECKLIST, WEBSITE_TEST_SHEET.

## 4. Status

### Completed
- [x] Inspected the project folder (empty) and read the brief and both reference sites
- [x] **Stage 1, foundation:** `package.json` (zero runtime dependencies), build script with partials and page metadata, `site.config.json`, `.env.example`, `.gitignore`
- [x] **Stage 2, identity:** palette (deep pine green, warm paper, brass accent), self-hosted Fraunces and Public Sans fonts, draft "P" monogram logo, favicon (ICO, SVG, Apple touch icon, manifest icons), 1200×630 social image, original route-line artwork
- [x] **Stage 3, pages:** Home, About, Products, Services, Compliance, Contact, Privacy, custom 404, plus no-JavaScript enquiry result pages (noindex)
- [x] **Stage 4, server:** static serving with clean URLs, security headers, HTTPS redirect and HSTS (opt-in), enquiry API (validation, honeypot, signed single-use token, same-origin check, rate limit, size limit), delivery via email API (Resend) or signed webhook, honest "not active" state when unconfigured
- [x] **Stage 5, tests:** 27 unit and server tests; Playwright and axe browser audit (470 checks)
- [x] **Stage 6, docs:** README, AGENTS.md/CLAUDE.md, DEPLOYMENT.md, CONTENT_CHECKLIST.md, WEBSITE_TEST_SHEET.md

### Checks actually run (2026-12-19)
| Check | Result |
|---|---|
| `npm test`: validation, sanitisation, header injection, tokens (too fast, expiry, forgery, replay), rate limit, CSP hash, config rules, every page served with headers, path traversal returns 404, redirects, method restrictions, cross-origin rejection, honeypot, content type, oversized body, 429, no-JS redirect | 27/27 pass |
| `npm run test:e2e`: 10 URLs × 7 viewports (320–1920px) with no horizontal overflow, no console or network errors; axe scan at 375 and 1366px with 0 violations; touch targets ≥ 40px on mobile; unique titles and descriptions; favicon, `lang`, single h1, logo links to `/`, current year; no placeholder text; all internal links and assets return 200; mobile menu keyboard behaviour (Tab, Enter, Escape, focus return, aria-expanded, close on navigate and resize); skip link; full form flow (errors, focus, success, delivery, reset); no-JS navigation | 470/470 pass |
| Production mode with `curl`: HTTP→HTTPS 308 redirect, HSTS and CSP over HTTPS, immutable caching of versioned assets, sitemap and canonical URLs with `SITE_URL` | Pass |
| Visual review of screenshots (Home, Products, Contact, About at 1366px; Home, Contact, Services, Compliance at 375px; open mobile menu; 404) | Reviewed; issues found were fixed (see below) |

Issues found and fixed during checks: the `hidden` attribute was overridden by `.notice` display; a token was consumed on validation failure (users could not resubmit after fixing a field); a double-submit race; client-supplied `X-Forwarded-For` could bypass rate limiting; logo accessible-name mismatch (axe); meta descriptions over 170 characters; misaligned category headings.

### Not verified
- The external link to https://www.dgft.gov.in/: the host is not reachable from the build environment (test sheet N5).
- Real email or webhook delivery: no provider is configured yet. The code paths are tested with a mocked HTTP client.
- Real iOS/Android devices and screen readers: Chromium emulation only (test sheet sections 3 and 5).

### Decisions
- **No framework.** Plain HTML, CSS and JS with a ~200-line build script. Codex, Claude Code or any developer can read and maintain it without learning a toolchain.
- **No runtime npm dependencies** for the server (Node built-ins only). `axe-core` is dev-only.
- **Self-hosted fonts** (SIL OFL), so there are no third-party requests and a strict CSP is possible.
- **No stock photography.** None was supplied, and generic pharma stock photos weaken credibility. Lightweight SVG artwork is used instead. Raster images exist only where formats are mandated: social image as JPEG (best crawler support, 62 KB), icons as PNG/ICO.
- **No cookies, analytics or third-party scripts.**
- **Compliance-first copy:** the site makes no licence or registration claims. Regulated categories are labelled. Registration numbers appear automatically once entered in `site.config.json`.
- **Contact details are config-driven:** nothing is shown until real details exist. The enquiry form is the contact route. It is disabled, with an honest notice, until a delivery service is configured.
- Food & beverage and household categories are shown as "under consideration", matching the brief's "optional expansion" status.
- HSTS without `includeSubDomains` by default (subdomain HTTPS status unknown).
- Source is kept in the GitHub repository `MannSV/palanits-trading-website` (default branch `main`).
- **Online preview:** GitHub Pages via `.github/workflows/pages.yml` at https://mannsv.github.io/palanits-trading-website/ . The build gained optional `BASE_PATH` (sub-folder hosting) and `NOINDEX` (preview) settings. The preview is static: the form is disabled and the server's security headers do not apply. A local simulation of Pages hosting (sub-folder paths, extensionless URLs, 404 fallback) loaded all pages, fonts, CSS and links without errors.

### Blockers / questions for the owner
None block the build. Before launch, the owner must supply or confirm the items in `CONTENT_CHECKLIST.md`: email, phone, address, domain, an email delivery service, privacy notice review, and confirmation of the draft process and commitment statements.

## 5. Next steps
1. Owner completes `CONTENT_CHECKLIST.md` section A and confirms section B.
2. Add the details to `site.config.json`. Choose a host and domain, and set the environment variables in `DEPLOYMENT.md` §2.
3. Configure email delivery (DEPLOYMENT.md §3) and send a real test enquiry.
4. Run `WEBSITE_TEST_SHEET.md` on staging, on real phones, with a screen reader.
5. Optional: final logo, team section, real photography, GSTIN and IEC once issued.
