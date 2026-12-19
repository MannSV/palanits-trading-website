# Palanits Trading website: manual test sheet

**Tester:** ____________  **Date:** ____________  **Site URL tested:** ____________
**Build / commit:** ____________

Mark each **Result** as `PASS`, `FAIL` or `N/A`, and add notes, screenshots or device details.

## 0. Setup

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| S1 | Locally: `npm install`, `cp .env.example .env`, set `ENQUIRY_DELIVERY=log`, `npm run dev`. On a deployed site: confirm the environment variables in DEPLOYMENT.md §2 are set. | Terminal shows "Palanits Trading site on http://127.0.0.1:3000 (enquiry delivery: log)" or the live URL loads | | |
| S2 | Test devices/browsers: desktop Chrome, Firefox, Safari or Edge; an Android phone (Chrome); an iPhone (Safari) | Record what you used in Notes | | |

## 0b. GitHub Pages preview (optional)

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| G1 | Open https://mannsv.github.io/palanits-trading-website/ | Home page loads with fonts, colours and the logo. No unstyled page. | | |
| G2 | Click through the header and footer links, then the logo | Every link stays inside `/palanits-trading-website/…` and opens the right page. The logo returns home. | | |
| G3 | Open https://mannsv.github.io/palanits-trading-website/nope | Custom "We couldn't find that page" page | | |
| G4 | Open the Contact page | "Online enquiries are not active yet" notice. The form is disabled (expected on the preview). | | |
| G5 | View page source | Contains `<meta name="robots" content="noindex">` | | |

## 1. Every page loads (desktop, about 1280px wide)

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| P1 | Open `/` (Home) | Hero, "What we do", 11 categories, "How an enquiry works", "Compliance first", call to action, footer. No broken images. | | |
| P2 | Open `/about` | Company-at-a-glance panel, principles, business activities | | |
| P3 | Open `/products` | Three groups (Health & medical 01–06, Personal care & beauty 07–10, Consumer goods 11), future expansion card, label legend | | |
| P4 | Open `/services` | Four service cards, "Who we work with", four steps | | |
| P5 | Open `/compliance` | Three levels, commitments, "What we may ask you for", DGFT reference link | | |
| P6 | Open `/contact` | Enquiry form, contact information card, "What happens next" | | |
| P7 | Open `/privacy` | Privacy notice with a "Last updated" date | | |
| P8 | Check the browser tab on each page | Each page has a distinct title ending "| Palanits Trading" (Home has its own) and the green "P" favicon | | |
| P9 | Read every page carefully | No "Lorem ipsum", "TODO", fake phone numbers, fake emails or placeholder text. No claims of licences, certifications or awards. | | |
| P10 | Check the footer on any page | Shows © and the **current year** | | |

## 2. Navigation and links

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| N1 | Click the logo on each page | Goes to the home page | | |
| N2 | Click each header link: About, Products, Services, Compliance, Contact us | Each opens the right page. The current page is underlined in brass in the header. | | |
| N3 | Click every footer link: About, Compliance, Privacy notice, Product categories, Services, Send an enquiry | Each opens the right page | | |
| N4 | Click every in-page button and link: "Send a trade enquiry", "View product categories", "Category details", "How our services work", "Read our compliance approach", the CTA buttons, the breadcrumb "Home" | Each opens the intended page. None does nothing. | | |
| N5 | Compliance page: click "Directorate General of Foreign Trade (DGFT)" | Opens https://www.dgft.gov.in/ in a new tab. *This link could not be verified from the build environment. Please confirm it loads.* | | |
| N6 | Open `/about.html` and `/products/` | Redirects to `/about` and `/products` | | |
| N7 | If email or phone were added to `site.config.json`: click them | Email opens the mail app (`mailto:`), phone offers to call (`tel:`) on mobile | | |

## 3. Mobile (phone, or browser dev tools at 375px and 320px wide)

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| M1 | Open each page and try to scroll sideways | No horizontal scrolling. Nothing cut off at the right edge. | | |
| M2 | Read text on each page | Readable without zooming. No overlapping text. | | |
| M3 | Tap "Menu" | Menu opens below the header. Button reads "Close". Links are large enough to tap easily. | | |
| M4 | Tap a menu link | Navigates, and the menu is closed on the new page | | |
| M5 | Open the menu, then tap outside it on the page | Menu closes | | |
| M6 | Open the menu, rotate the phone or widen the window past about 860px | Menu resets to the normal desktop bar | | |
| M7 | Contact form on a phone: tap each field | Keyboard type suits the field (email keyboard for email, phone keypad for phone). The page does not zoom in. | | |
| M8 | Tablet width (768px) and a large screen (1920px) | Layout adapts sensibly. No stretched or cramped sections. | | |

## 4. Enquiry form

Use a configured environment: `ENQUIRY_DELIVERY=log` locally, or the real email or webhook service on staging.

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| F1 | Click "Send enquiry" with everything empty | Red summary at the top ("Please correct 7 fields…"). Each required field shows its own message. Focus moves to "Full name". Nothing is sent. | | |
| F2 | Enter `abc` as email and leave the field | "Enter a valid email address…" appears | | |
| F3 | Enter letters in Phone, e.g. `call me` | Phone error shown. Clearing the phone removes the error (it is optional). | | |
| F4 | Enter a message under 20 characters | Message error shown. The counter shows characters used out of 3,000. | | |
| F5 | Fill all fields correctly but leave the privacy checkbox unticked | Consent error shown. Not sent. | | |
| F6 | Fill everything correctly, wait 5 seconds, click "Send enquiry" | Button shows "Sending…", then a green "Thank you. Your enquiry has been sent." The form clears. The enquiry arrives (terminal log, inbox or webhook) with all fields. | | |
| F7 | Reply to the received email (email setup only) | Reply goes to the visitor's email address | | |
| F8 | Immediately send a second valid enquiry | Also succeeds (no reload needed) | | |
| F9 | Fill the form and submit within 2 seconds of loading the page | Message: "That was quicker than expected…". Not sent. | | |
| F10 | Make more than 5 submission attempts within 15 minutes from the same connection (every attempt counts, including F6–F9) | Further attempts show "Too many enquiries from this connection" until the window passes (restart the local server to reset) | | |
| F11 | Turn off Wi-Fi/data, then submit | "We could not reach the server… Your message was not sent." Your text stays in the form. | | |
| F12 | Run the site with `ENQUIRY_DELIVERY` empty and open `/contact` | Yellow notice "Online enquiries are not active yet". Fields and button are disabled. No success message is possible. | | |
| F13 | Type `<b>bold</b><script>alert(1)</script>` in Company and Message, then submit | No pop-up. The received enquiry shows the text literally, as plain text. | | |
| F14 | Disable JavaScript in the browser, then submit a valid form | Goes to the "Thank you" page if configured, or the "Your enquiry was not sent" page otherwise. Note: tokens need at least 3 seconds. | | |
| F15 | Click the "privacy notice" link inside the form | Opens `/privacy` | | |

## 5. Accessibility basics

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| A1 | On any page, press **Tab** once | "Skip to main content" appears. Pressing Enter jumps to the main content. | | |
| A2 | Keep pressing Tab through a whole page | Every link, button and field is reachable in a logical order, with a clearly visible brass focus outline | | |
| A3 | Phone width: Tab to "Menu", press **Enter** | Menu opens and focus moves to the first link. **Escape** closes it and returns focus to "Menu". | | |
| A4 | Fill and submit the contact form using only the keyboard | Possible end to end, including the checkbox (Space) and the dropdowns (arrow keys) | | |
| A5 | Screen reader (VoiceOver, NVDA or TalkBack) on Home and Contact | Headings are announced in order. The logo reads "Palanits Trading home page". Form labels and error messages are read. The success or error message is announced after sending. | | |
| A6 | Zoom the browser to 200% | Content reflows. Nothing overlaps or gets cut off. | | |
| A7 | Turn on "reduce motion" in the OS | No animations beyond instant state changes | | |
| A8 | Optional: run Lighthouse (Chrome dev tools) → Accessibility | Score and issues recorded in Notes | | |

## 6. Errors and edge cases

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| E1 | Open `/this-does-not-exist` | Custom "We couldn't find that page" page with links home and to Contact. Status 404 (Network tab). | | |
| E2 | Open `/assets/../package.json`, `/server/server.mjs`, `/.env` | 404 page. No file contents are shown. | | |
| E3 | Hard-refresh each page with the dev tools Console open | No red errors in the Console. No failed (red) requests in the Network tab. | | |
| E4 | Print preview of a page | Header, footer and banners are hidden. The content is readable. | | |

## 7. Security-related behaviour (needs browser dev tools or a terminal)

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| X1 | Network tab → a page request → Response headers | Present: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` | | |
| X2 | Live site: open `http://` (not https) | Redirects to `https://`. The `Strict-Transport-Security` header is present on HTTPS responses. | | |
| X3 | Application tab → Cookies and Local Storage | No cookies and no stored data set by the site | | |
| X4 | Network tab while browsing | All requests go to the site's own domain (no Google Fonts, analytics or CDNs) | | |
| X5 | View page source of `/contact`, and search the JS files for "key" or "secret" | No API keys or secrets. The hidden `token` field holds only a signed timestamp. | | |
| X6 | Terminal: `curl -i -X POST https://SITE/api/enquiry -H "Content-Type: application/json" -H "Origin: https://evil.example" -d "{}"` | `403` with `"error":"forbidden"` | | |
| X7 | Terminal: `curl -i https://SITE/api/enquiry` | `405 Method Not Allowed` | | |
| X8 | Try to embed the site in an `<iframe>` on another page | Browser refuses to display it | | |
| X9 | Check the repository | `.env` is not committed. `.env.example` contains names only. | | |

## 8. Content sign-off (owner)

| ID | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| C1 | Review every item in `CONTENT_CHECKLIST.md` sections A and B | Each confirmed, corrected or removed | | |
| C2 | Social share preview: paste the live URL into a messaging app or LinkedIn post composer (needs `SITE_URL`) | Shows the Palanits preview image, title and description | | |

## Summary

| Section | Pass | Fail | N/A |
|---|---|---|---|
| 1 Pages | | | |
| 2 Navigation | | | |
| 3 Mobile | | | |
| 4 Form | | | |
| 5 Accessibility | | | |
| 6 Errors | | | |
| 7 Security | | | |
| 8 Content | | | |

Issues found (ID, description, severity):

1.
2.
3.
