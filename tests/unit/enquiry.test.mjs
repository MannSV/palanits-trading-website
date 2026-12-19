import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEnquiry, formatEnquiry, subjectFor, deliverEnquiry } from '../../server/enquiry.mjs';

const valid = {
  name: 'Asha Patel',
  company: 'Example Distributors',
  email: 'Asha@Example.com',
  phone: '+91 98765 43210',
  country: 'India',
  enquiryType: 'buy',
  category: 'fmcg',
  message: 'We need 500 cartons of an FMCG product delivered to Mumbai.',
  consent: 'yes',
};

test('accepts a valid enquiry and normalises the email', () => {
  const r = validateEnquiry(valid);
  assert.equal(r.ok, true);
  assert.equal(r.data.email, 'asha@example.com');
});

test('rejects missing required fields with field messages', () => {
  const r = validateEnquiry({});
  assert.equal(r.ok, false);
  for (const f of ['name', 'company', 'email', 'country', 'enquiryType', 'message', 'consent']) {
    assert.ok(r.fields[f], `expected error for ${f}`);
  }
  assert.equal(r.fields.phone, undefined, 'phone is optional');
});

test('rejects invalid email, phone, enum values and over-long input', () => {
  const r = validateEnquiry({
    ...valid,
    email: 'not-an-email',
    phone: 'call me<script>',
    enquiryType: 'hack',
    category: '__proto__',
    message: 'x'.repeat(3001),
    name: 'n'.repeat(101),
  });
  assert.equal(r.ok, false);
  assert.ok(r.fields.email && r.fields.phone && r.fields.enquiryType && r.fields.category && r.fields.message && r.fields.name);
});

test('strips header-injection line breaks and control characters from single-line fields', () => {
  const r = validateEnquiry({ ...valid, company: 'Acme\r\nBcc: victim@example.com\u0000', name: 'A\u202Eb c' });
  assert.equal(r.ok, true);
  assert.equal(r.data.company, 'Acme Bcc: victim@example.com');
  assert.ok(!/[\r\n\u0000]/.test(subjectFor(r.data)));
  assert.equal(r.data.name, 'Ab c');
});

test('keeps line breaks in the message but removes control characters', () => {
  const r = validateEnquiry({ ...valid, message: 'Line one is long enough\r\nLine two\u0007' });
  assert.equal(r.data.message, 'Line one is long enough\nLine two');
});

test('ignores non-string values and requires explicit consent', () => {
  const r = validateEnquiry({ ...valid, name: ['array'], consent: 'no' });
  assert.equal(r.ok, false);
  assert.ok(r.fields.name && r.fields.consent);
});

test('formats a plain-text email body that includes the labels', () => {
  const r = validateEnquiry(valid);
  const text = formatEnquiry(r.data, new Date('2026-12-19T00:00:00Z'));
  assert.match(text, /Enquiry type: {2}Wants to buy from Palanits Trading/);
  assert.match(text, /Category: {6}FMCG products/);
});

test('resend delivery sends text-only email with reply-to; throws on API error', async () => {
  const data = validateEnquiry(valid).data;
  let call;
  const ok = async (url, opts) => {
    call = { url, opts };
    return { ok: true, status: 200 };
  };
  await deliverEnquiry({ mode: 'resend', apiKey: 'k', to: 'a@x.com, b@x.com', from: 'site@x.com' }, data, { fetchImpl: ok });
  const body = JSON.parse(call.opts.body);
  assert.equal(call.url, 'https://api.resend.com/emails');
  assert.deepEqual(body.to, ['a@x.com', 'b@x.com']);
  assert.equal(body.reply_to, 'asha@example.com');
  assert.equal(body.html, undefined);
  await assert.rejects(
    deliverEnquiry({ mode: 'resend', apiKey: 'k', to: 'a@x.com', from: 's@x.com' }, data, {
      fetchImpl: async () => ({ ok: false, status: 500 }),
    }),
  );
});

test('webhook delivery signs the body when a secret is set', async () => {
  const { createHmac } = await import('node:crypto');
  const data = validateEnquiry(valid).data;
  let call;
  await deliverEnquiry({ mode: 'webhook', url: 'https://hooks.example.com/x', secret: 's3cret' }, data, {
    fetchImpl: async (url, opts) => {
      call = opts;
      return { ok: true, status: 200 };
    },
  });
  const expected = 'sha256=' + createHmac('sha256', 's3cret').update(call.body).digest('hex');
  assert.equal(call.headers['X-Palanits-Signature'], expected);
});

test('unconfigured delivery throws', async () => {
  await assert.rejects(deliverEnquiry({ mode: 'none' }, validateEnquiry(valid).data));
});
