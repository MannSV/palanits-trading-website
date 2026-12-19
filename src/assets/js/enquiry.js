// Enquiry form: client-side validation and submission feedback.
// The server re-validates everything (server/enquiry.mjs); these checks only help the user.
// Messages are written with textContent: user input is never inserted as HTML.
(() => {
  'use strict';

  const form = document.getElementById('enquiry-form');
  if (!form) return;

  const statusBox = document.getElementById('form-status');
  const submit = form.querySelector('[type="submit"]');
  const submitLabel = submit ? submit.textContent : '';
  const fieldset = form.querySelector('fieldset');

  const ICONS = {
    success: 'M5 12.5l4.2 4.2L19 7',
    error: 'M12 7v6m0 4h.01M10.3 3.8L2.6 17a2 2 0 001.7 3h15.4a2 2 0 001.7-3L13.7 3.8a2 2 0 00-3.4 0z',
    info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 100-18 9 9 0 000 18z',
  };

  function showStatus(type, title, detail) {
    statusBox.replaceChildren();
    const box = document.createElement('div');
    box.className = `alert alert--${type}`;
    box.setAttribute('role', type === 'error' ? 'alert' : 'status');
    box.tabIndex = -1;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', ICONS[type]);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);

    const text = document.createElement('div');
    const strong = document.createElement('p');
    const b = document.createElement('strong');
    b.textContent = title;
    strong.append(b);
    text.append(strong);
    if (detail) {
      const p = document.createElement('p');
      p.textContent = detail;
      text.append(p);
    }
    box.append(svg, text);
    statusBox.append(box);
    box.focus({ preventScroll: false });
  }

  // Server reports whether delivery is configured (data-form-status is set when the page is served).
  if (form.dataset.formStatus !== 'ready') {
    if (fieldset) fieldset.disabled = true;
    if (submit) submit.disabled = true;
    const unavailable = document.getElementById('form-unavailable');
    if (unavailable) unavailable.hidden = false;
    return;
  }

  // --- Validation (mirrors server rules) ---------------------------------
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE = /^[0-9+()\-.\s]{6,30}$/;

  const rules = {
    name: (v) => (v.length < 2 ? 'Enter your full name.' : v.length > 100 ? 'Use 100 characters or fewer.' : ''),
    company: (v) => (v.length < 2 ? 'Enter your company or organisation name.' : v.length > 150 ? 'Use 150 characters or fewer.' : ''),
    email: (v) => (!v ? 'Enter your business email address.' : v.length > 254 || !EMAIL.test(v) ? 'Enter a valid email address, for example name@company.com.' : ''),
    phone: (v) => (v && !PHONE.test(v) ? 'Use digits and + ( ) - only, 6 to 30 characters, or leave this blank.' : ''),
    country: (v) => (v.length < 2 ? 'Enter your country.' : v.length > 80 ? 'Use 80 characters or fewer.' : ''),
    enquiryType: (v) => (!v ? 'Choose the type of enquiry.' : ''),
    message: (v) => (v.length < 20 ? 'Describe your requirement in at least 20 characters.' : v.length > 3000 ? 'Use 3,000 characters or fewer.' : ''),
    consent: (_, el) => (!el.checked ? 'Please confirm you have read the privacy notice.' : ''),
  };

  function errorEl(name) {
    return document.getElementById(`${name}-error`);
  }

  function setError(name, message) {
    const el = form.elements[name];
    const err = errorEl(name);
    if (!el || !err) return;
    err.textContent = message;
    if (message) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  }

  function validateField(name) {
    const el = form.elements[name];
    if (!el || !rules[name]) return '';
    const value = typeof el.value === 'string' ? el.value.trim() : '';
    const message = rules[name](value, el);
    setError(name, message);
    return message;
  }

  // Validate on blur once touched; clear errors as the user fixes them.
  Object.keys(rules).forEach((name) => {
    const el = form.elements[name];
    if (!el) return;
    el.addEventListener('blur', () => {
      if (el.dataset.touched || el.value) {
        el.dataset.touched = '1';
        validateField(name);
      }
    });
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
      if (el.getAttribute('aria-invalid') === 'true') validateField(name);
    });
  });

  // Character counter for the message.
  const message = form.elements.message;
  const counter = document.getElementById('message-count');
  if (message && counter) {
    const update = () => {
      counter.textContent = `${message.value.length.toLocaleString()} / 3,000`;
    };
    message.addEventListener('input', update);
    update();
  }

  // --- Submission ----------------------------------------------------------
  let sending = false;

  function setSending(on) {
    sending = on;
    if (!submit) return;
    submit.disabled = on;
    submit.setAttribute('aria-busy', String(on));
    submit.replaceChildren();
    if (on) {
      const spin = document.createElement('span');
      spin.className = 'spinner';
      spin.setAttribute('aria-hidden', 'true');
      submit.append(spin, document.createTextNode(' Sending…'));
    } else {
      submit.textContent = submitLabel;
    }
  }

  const SERVER_MESSAGES = {
    not_configured: ['Online enquiries are not active yet.', 'Your message was not sent. Please try again later.'],
    rate_limited: ['Too many enquiries from this connection.', 'Your message was not sent. Please wait a few minutes and try again.'],
    expired: ['This form has expired.', 'Your message was not sent. Reload the page to get a fresh form, then submit again. Copy your message first so you do not lose it.'],
    too_fast: ['That was quicker than expected.', 'Your message was not sent. Please wait a moment and submit again.'],
    forbidden: ['The enquiry could not be verified.', 'Your message was not sent. Reload the page and try again.'],
    delivery_failed: ['We could not deliver your enquiry.', 'Your message was not sent because of a temporary problem. Please try again later.'],
    too_large: ['Your enquiry is too long.', 'Your message was not sent. Shorten it and try again.'],
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;

    const errors = Object.keys(rules).map((name) => [name, validateField(name)]).filter(([, m]) => m);
    if (errors.length) {
      showStatus('error', `Please correct ${errors.length === 1 ? '1 field' : `${errors.length} fields`} before sending.`, 'Each problem is described next to the field.');
      const first = form.elements[errors[0][0]];
      if (first) first.focus();
      return;
    }

    const data = Object.fromEntries(new FormData(form).entries());
    data.consent = form.elements.consent.checked ? 'yes' : '';

    setSending(true);
    statusBox.replaceChildren();
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
        credentials: 'same-origin',
      });
      let body = {};
      try {
        body = await response.json();
      } catch {
        body = {};
      }

      if (response.ok && body.ok) {
        form.reset();
        if (body.token && form.elements.token) form.elements.token.value = body.token;
        if (counter && message) counter.textContent = `0 / 3,000`;
        Object.keys(rules).forEach((name) => setError(name, ''));
        showStatus('success', 'Thank you. Your enquiry has been sent.', 'We will review it and reply to the email address you provided.');
        return;
      }

      if (response.status === 422 && body.fields) {
        Object.entries(body.fields).forEach(([name, msg]) => setError(name, String(msg)));
        const firstName = Object.keys(body.fields)[0];
        showStatus('error', 'Please correct the highlighted fields.', 'Your message was not sent.');
        if (firstName && form.elements[firstName]) form.elements[firstName].focus();
        return;
      }

      const [title, detail] = SERVER_MESSAGES[body.error] || ['Something went wrong.', 'Your message was not sent. Please try again later.'];
      showStatus('error', title, detail);
    } catch {
      showStatus('error', 'We could not reach the server.', 'Your message was not sent. Check your internet connection and try again.');
    } finally {
      setSending(false);
    }
  });
})();
