# Content checklist: information needed from Palanits Trading

The site uses only facts confirmed in the project brief. The items below were missing or need owner confirmation. Nothing on the live pages is a placeholder: missing details are simply not shown until you supply them.

## A. Needed before launch

| # | Item | Where it goes | How to add | Status |
|---|---|---|---|---|
| A1 | Business email address | Contact page, footer (`mailto:` link) | `site.config.json` → `contact.email` | Missing |
| A2 | Business phone number, with country code | Contact page, footer (`tel:` link) | `contact.phone` (e.g. `+919800000000`) and `contact.phoneDisplay` (how it should look) | Missing |
| A3 | Registered business address (or at least the city) | Contact page | `contact.addressLines` (one array entry per line) | Missing; currently shows "Gujarat, India" |
| A4 | Website domain | Canonical URLs, sitemap, social previews | `SITE_URL` environment variable at build and run time | Missing |
| A5 | Email service for enquiries (see `DEPLOYMENT.md` §3) | Enquiry form | Environment variables | Not set up; form shows "not active yet" |
| A6 | Confirm the privacy notice. Have it reviewed against India's Digital Personal Data Protection Act, 2023 and the markets you serve | `/privacy` | `src/pages/privacy.html` | Draft; needs review |

## B. Owner confirmation of draft statements

These statements describe how the business intends to work. They are reasonable for a compliance-first trading firm, but you must confirm they are true before launch. Edit or remove any that are not.

| # | Statement (page) | File |
|---|---|---|
| B1 | "Regulated products are supplied only where the required licences and approvals are in place" (footer, Products, Compliance) | `src/partials/footer.html`, pages |
| B2 | Four-step enquiry process: requirement → review → written quotation → supply and shipment (Home, Services) | `index.html`, `services.html` |
| B3 | Compliance commitments list: classification review, accurate documents, legitimate suppliers, declining unlawful orders (Compliance) | `compliance.html` |
| B4 | Documents prepared per consignment: commercial invoice, packing list and other shipping documents (Services) | `services.html` |
| B5 | Customer types: distributors, wholesalers, retailers, importers, suppliers; "we do not sell to individual consumers or run an online shop" (Services) | `services.html` |
| B6 | Three principles: straight answers, compliance before shipment, long-term relationships (About) | `about.html` |
| B7 | Food & beverage and household & general merchandise are shown as "under consideration", not current categories (Products, Home) | `products.html`, `index.html` |
| B8 | Short category descriptions (e.g. haircare: "cleansing, conditioning, colouring and styling") | `products.html` |

## C. Optional, when available

| # | Item | Notes |
|---|---|---|
| C1 | GSTIN | `site.config.json` → `registrations.gstin`. A "Registrations" block appears on About and Compliance automatically. |
| C2 | Import Export Code (IEC) | `registrations.iec` |
| C3 | Product licences or approvals held | Add only once issued and verified; list the authority and licence type. |
| C4 | Final logo | The current mark (a "P" monogram with a brass dot) and wordmark are a draft. Replace `src/partials/logo.html` and `src/assets/img/favicon.svg`, then run `node scripts/generate-images.mjs`. |
| C5 | Partner names, roles and photos | An About page "Our team" section can be added. |
| C6 | Business hours | `contact.businessHours` |
| C7 | Real photography (warehouse, team, products you actually trade) | Avoid generic stock images of medicines. |
| C8 | Specific countries or regions served | The site currently says "India and international markets". |
| C9 | Year established / registration date | Not shown until confirmed. |
| C10 | Social media or LinkedIn profiles | Footer links can be added once the URLs exist. |
