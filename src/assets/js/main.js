// Site-wide behaviour: mobile navigation and current copyright year.
// No third-party code. Never inserts untrusted HTML.
(() => {
  'use strict';

  // Keep the copyright year current even if the build is old.
  const year = String(new Date().getFullYear());
  document.querySelectorAll('[data-current-year]').forEach((el) => {
    el.textContent = year;
  });

  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav) return;

  const mobileQuery = window.matchMedia('(max-width: 860px)');
  const label = toggle.querySelector('.nav-toggle__label');

  const setOpen = (open, { returnFocus = false } = {}) => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    if (label) label.textContent = open ? 'Close' : 'Menu';
    if (open) {
      const first = nav.querySelector('a');
      if (first) first.focus();
    } else if (returnFocus) {
      toggle.focus();
    }
  };

  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';

  toggle.addEventListener('click', () => setOpen(!isOpen()));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      setOpen(false, { returnFocus: true });
    }
  });

  // Close when focus or a click moves outside the header.
  const header = toggle.closest('.site-header');
  document.addEventListener('click', (event) => {
    if (isOpen() && header && !header.contains(event.target)) setOpen(false);
  });
  document.addEventListener('focusin', (event) => {
    if (isOpen() && header && !header.contains(event.target)) setOpen(false);
  });

  // Close after choosing a link (same-page links would otherwise leave the menu open).
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a') && isOpen()) setOpen(false);
  });

  // Reset when switching to the desktop layout.
  mobileQuery.addEventListener('change', (event) => {
    if (!event.matches && isOpen()) setOpen(false);
  });
})();
