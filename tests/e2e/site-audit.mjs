// Browser audit of the built site using Playwright + axe-core.
// Run: npm run test:e2e   (builds first). Needs Playwright with Chromium; with a global
// install, set NODE_PATH="$(npm root -g)".
//
// Checks, per page and viewport: horizontal overflow, console errors, failed requests,
// axe accessibility violations; plus internal links, meta tags, the logo link, the mobile
// menu keyboard behaviour, small touch targets, the 404 page and the enquiry form.

import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createApp } from '../../server/server.mjs';
import { loadConfig } from '../../server/config.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axeSource = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');

const PAGES = ['/', '/about', '/products', '/services', '/compliance', '/contact', '/privacy', '/enquiry-sent', '/enquiry-error', '/this-page-does-not-exist'];
const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 414, height: 896 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1366, height: 900 },
  { width: 1920, height: 1080 },
];

const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);
let checks = 0;
const check = (cond, msg) => {
  checks++;
  if (!cond) fail(msg);
};

const delivered = [];
const config = loadConfig({ ENQUIRY_DELIVERY: 'log', FORM_SECRET: 'e'.repeat(40), RATE_LIMIT_MAX: '50' });
const server = createServer(createApp(config, { logger: { log: (m) => delivered.push(m), warn() {}, error: (m) => fail(`server error: ${m}`) } }));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();

// 1. Every page at every viewport ------------------------------------------------
const titles = new Map();
const descriptions = new Map();
const internalLinks = new Set();
const externalLinks = new Set();

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({ viewport: vp });
  const page = await context.newPage();
  for (const path of PAGES) {
    const errors = [];
    const expectedStatus = path === '/this-page-does-not-exist' ? 404 : 200;
    page.removeAllListeners('console');
    page.removeAllListeners('pageerror');
    page.removeAllListeners('response');
    page.on('console', (m) => {
      // The browser logs the intentional 404 status of the not-found page itself.
      if (m.type() === 'error' && !(expectedStatus === 404 && m.text().includes('status of 404'))) errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url() !== `${BASE}${path}`) errors.push(`${r.status()} ${r.url()}`);
    });

    const res = await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const expected = path === '/this-page-does-not-exist' ? 404 : 200;
    check(res.status() === expected, `${path}: status ${res.status()} (expected ${expected})`);
    check(errors.length === 0, `${path} @${vp.width}: console/network errors: ${errors.join(' | ')}`);

    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      const offenders = [...document.querySelectorAll('body *')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.right > doc.clientWidth + 1 || r.left < -1) && getComputedStyle(el).position !== 'fixed' && !el.closest('.hp-field, .skip-link, .visually-hidden, .hero__routes');
        })
        .slice(0, 3)
        .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`);
      return { scroll: doc.scrollWidth, client: doc.clientWidth, offenders };
    });
    check(overflow.scroll <= overflow.client, `${path} @${vp.width}: horizontal scroll (${overflow.scroll} > ${overflow.client})`);
    check(overflow.offenders.length === 0, `${path} @${vp.width}: elements beyond viewport: ${overflow.offenders.join(', ')}`);

    if (vp.width === 375 || vp.width === 1366) {
      await page.evaluate(axeSource);
      const axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, { resultTypes: ['violations'] });
        return r.violations.map((v) => `${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
      });
      check(axe.length === 0, `${path} @${vp.width}: axe violations:\n    ${axe.join('\n    ')}`);
    }

    // Touch targets on phones: buttons, form controls and nav/footer links should be >= 40px tall.
    if (vp.width === 375) {
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('button, .button, input:not([type=hidden]):not([type=checkbox]), select, textarea, .site-nav a, .site-footer li a, .brand')]
          .filter((el) => el.offsetParent !== null && !el.closest('.hp-field'))
          .filter((el) => el.getBoundingClientRect().height < 40)
          .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.name || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().height)}px`),
      );
      check(small.length === 0, `${path} @375: small touch targets: ${small.join('; ')}`);
    }

    if (vp.width === 1366) {
      const meta = await page.evaluate(() => ({
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content || '',
        favicon: !!document.querySelector('link[rel="icon"]'),
        lang: document.documentElement.lang,
        h1: document.querySelectorAll('h1').length,
        logoHref: document.querySelector('.site-header .brand')?.getAttribute('href'),
        year: document.querySelector('[data-current-year]')?.textContent,
        links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
        emptyLinks: [...document.querySelectorAll('a')].filter((a) => !a.getAttribute('href') || a.getAttribute('href') === '#').length,
        blankNoOpener: [...document.querySelectorAll('a[target=_blank]')].filter((a) => !/noopener/.test(a.rel)).length,
        placeholder: /lorem ipsum|TODO|TBD|\[placeholder|example\.com|xxx-xxx/i.test(document.body.innerText),
        unrenderedTokens: /\{\{|\}\}/.test(document.documentElement.outerHTML),
      }));
      check(meta.title && meta.description.length >= 70 && meta.description.length <= 170, `${path}: title/description missing or description length ${meta.description.length}`);
      if (!path.startsWith('/this-page')) {
        check(!titles.has(meta.title), `${path}: duplicate title with ${titles.get(meta.title)}`);
        check(!descriptions.has(meta.description), `${path}: duplicate description with ${descriptions.get(meta.description)}`);
        titles.set(meta.title, path);
        descriptions.set(meta.description, path);
      }
      check(meta.favicon, `${path}: no favicon link`);
      check(meta.lang === 'en-IN', `${path}: html lang is "${meta.lang}"`);
      check(meta.h1 === 1, `${path}: ${meta.h1} h1 elements`);
      check(meta.logoHref === '/', `${path}: logo does not link to /`);
      check(meta.year === String(new Date().getFullYear()), `${path}: copyright year is ${meta.year}`);
      check(meta.emptyLinks === 0, `${path}: ${meta.emptyLinks} empty or "#" links`);
      check(meta.blankNoOpener === 0, `${path}: target=_blank link without rel=noopener`);
      check(!meta.placeholder, `${path}: placeholder-like text found`);
      check(!meta.unrenderedTokens, `${path}: unrendered template token`);
      for (const href of meta.links) {
        if (href.startsWith('/')) internalLinks.add(href.split('#')[0]);
        else if (/^https?:/.test(href)) externalLinks.add(href);
        else if (!/^(mailto:|tel:|#[\w-]+$)/.test(href)) fail(`${path}: unexpected link format ${href}`);
      }
    }
  }
  await context.close();
}

// 2. Internal links all resolve --------------------------------------------------
for (const href of internalLinks) {
  const res = await fetch(BASE + href);
  check(res.status === 200, `internal link ${href} returned ${res.status}`);
}
for (const asset of ['/favicon.ico', '/apple-touch-icon.png', '/site.webmanifest', '/robots.txt', '/assets/img/og-image.jpg', '/assets/img/icon-192.png', '/assets/img/icon-512.png', '/assets/img/favicon.svg']) {
  const res = await fetch(BASE + asset);
  check(res.status === 200, `asset ${asset} returned ${res.status}`);
}
for (const href of externalLinks) {
  try {
    const res = await fetch(href, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(10_000) });
    notes.push(`external ${href} -> ${res.status}`);
  } catch (err) {
    notes.push(`external ${href} -> not reachable from this environment (${err.cause?.code || err.message})`);
  }
}

// 3. Mobile navigation keyboard behaviour ----------------------------------------
{
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.goto(`${BASE}/`);
  const toggle = page.locator('.nav-toggle');
  const nav = page.locator('#site-nav');
  check(await toggle.isVisible(), 'mobile: menu button not visible');
  check((await toggle.getAttribute('aria-expanded')) === 'false', 'mobile: aria-expanded not false initially');
  check(!(await nav.isVisible()), 'mobile: nav visible before opening');

  await page.keyboard.press('Tab'); // skip link
  await page.keyboard.press('Tab'); // logo
  await page.keyboard.press('Tab'); // menu button
  check(await toggle.evaluate((el) => el === document.activeElement), 'mobile: menu button not reachable by Tab');
  await page.keyboard.press('Enter');
  check((await toggle.getAttribute('aria-expanded')) === 'true', 'mobile: Enter did not open menu');
  check(await nav.isVisible(), 'mobile: nav not visible after opening');
  check(await page.evaluate(() => document.activeElement?.closest('#site-nav') !== null), 'mobile: focus not moved into menu');
  await page.keyboard.press('Escape');
  check((await toggle.getAttribute('aria-expanded')) === 'false', 'mobile: Escape did not close menu');
  check(await toggle.evaluate((el) => el === document.activeElement), 'mobile: focus not returned to menu button');

  await toggle.click();
  await page.locator('#site-nav a', { hasText: 'Products' }).click();
  await page.waitForURL(`${BASE}/products`);
  check((await page.locator('.nav-toggle').getAttribute('aria-expanded')) === 'false', 'mobile: menu stays open after navigation');
  check((await page.locator('#site-nav a[aria-current="page"]').textContent()).trim() === 'Products', 'mobile: aria-current not on Products');

  await page.locator('.nav-toggle').click();
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.waitForTimeout(100);
  check((await page.locator('.nav-toggle').getAttribute('aria-expanded')) === 'false', 'resize: menu not reset on desktop');
  check(await page.locator('#site-nav').isVisible(), 'desktop: nav hidden');
  await page.close();
}

// 4. Skip link ---------------------------------------------------------------------
{
  const page = await browser.newPage();
  await page.goto(`${BASE}/about`);
  await page.keyboard.press('Tab');
  check(await page.locator('.skip-link').evaluate((el) => el === document.activeElement), 'skip link is not first focusable');
  await page.keyboard.press('Enter');
  check(await page.evaluate(() => location.hash === '#main'), 'skip link did not move to #main');
  await page.close();
}

// 5. Enquiry form ------------------------------------------------------------------
{
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/contact`);
  check(!(await page.locator('#form-unavailable').isVisible()), 'form: unavailable notice shown although delivery configured');

  await page.locator('button[type=submit]').click();
  check(await page.locator('#form-status .alert--error').isVisible(), 'form: no error summary on empty submit');
  check((await page.locator('#name').getAttribute('aria-invalid')) === 'true', 'form: name not marked invalid');
  check(await page.locator('#name').evaluate((el) => el === document.activeElement), 'form: focus not moved to first invalid field');
  check((await page.locator('#email-error').textContent()).length > 0, 'form: email error text missing');

  await page.fill('#name', 'Test Buyer');
  await page.fill('#company', 'Audit Test Co');
  await page.fill('#email', 'not-an-email');
  await page.locator('#email').blur();
  check((await page.locator('#email-error').textContent()).includes('valid email'), 'form: invalid email message missing');
  await page.fill('#email', 'buyer@audit-test.co');
  await page.fill('#country', 'India');
  await page.selectOption('#enquiryType', 'buy');
  await page.fill('#message', 'Automated audit message: 100 cartons, delivery to Ahmedabad.');
  await page.check('#consent');
  await page.waitForTimeout(3200); // tokens must be at least 3 s old
  await page.locator('button[type=submit]').click();
  await page.locator('#form-status .alert--success').waitFor({ timeout: 5000 }).catch(() => {});
  check(await page.locator('#form-status .alert--success').isVisible(), 'form: success message not shown');
  check(delivered.some((m) => m.includes('Audit Test Co')), 'form: enquiry not delivered');
  check((await page.inputValue('#name')) === '', 'form: not reset after success');
  check(errors.length === 0, `form: page errors ${errors.join(' | ')}`);
  await page.close();
}

// 6. JavaScript disabled -----------------------------------------------------------
{
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/`);
  check(await page.locator('#site-nav a', { hasText: 'Products' }).isVisible(), 'no-JS: navigation not visible');
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  check(scroll <= client, 'no-JS: horizontal overflow');
  await context.close();
}

await browser.close();
server.close();

console.log(`\nSite audit: ${checks} checks, ${failures.length} failed`);
for (const n of notes) console.log(`  note: ${n}`);
if (failures.length) {
  for (const f of failures) console.log(`  FAIL: ${f}`);
  process.exit(1);
}
console.log('  All checks passed.');
