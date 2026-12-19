// Enquiry form: server-side validation, sanitisation and delivery.
// The browser checks (src/assets/js/enquiry.js) are a convenience only; these rules are authoritative.

export const ENQUIRY_TYPES = {
  buy: 'Wants to buy from Palanits Trading',
  supply: 'Wants to supply to Palanits Trading',
  sourcing: 'Sourcing or procurement request',
  other: 'Other business enquiry',
};

export const CATEGORIES = {
  '': 'Not specified',
  pharmaceutical: 'Pharmaceutical & medicinal products',
  healthcare: 'Healthcare products',
  otc: 'OTC healthcare products',
  'medical-devices': 'Medical devices',
  dental: 'Dental care products',
  nutrition: 'Nutrition & nutritional products',
  'personal-care': 'Personal care products',
  haircare: 'Haircare products',
  cosmetics: 'Cosmetics & beauty products',
  fragrances: 'Fragrances & perfumes',
  fmcg: 'FMCG products',
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[0-9+()\-.\s]{6,30}$/;
// Control characters (keeps \n and \t, which are allowed only in the message), plus bidi overrides.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;

/** Normalises a single-line value: removes control characters and line breaks, collapses spaces. */
function line(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(CONTROL, '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/** Normalises the multi-line message: keeps line breaks, removes other control characters. */
function multiline(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

/**
 * Validates raw form input.
 * @returns {{ ok: true, data: object } | { ok: false, fields: Record<string,string> }}
 */
export function validateEnquiry(input) {
  const raw = input && typeof input === 'object' ? input : {};
  const data = {
    name: line(raw.name),
    company: line(raw.company),
    email: line(raw.email).toLowerCase(),
    phone: line(raw.phone),
    country: line(raw.country),
    enquiryType: line(raw.enquiryType),
    category: line(raw.category),
    message: multiline(raw.message),
  };
  const consent = ['yes', 'on', 'true'].includes(String(raw.consent ?? '').toLowerCase());
  const fields = {};

  if (data.name.length < 2) fields.name = 'Enter your full name.';
  else if (data.name.length > 100) fields.name = 'Use 100 characters or fewer.';

  if (data.company.length < 2) fields.company = 'Enter your company or organisation name.';
  else if (data.company.length > 150) fields.company = 'Use 150 characters or fewer.';

  if (!data.email) fields.email = 'Enter your business email address.';
  else if (data.email.length > 254 || !EMAIL.test(data.email)) fields.email = 'Enter a valid email address.';

  if (data.phone && !PHONE.test(data.phone)) fields.phone = 'Use digits and + ( ) - only, 6 to 30 characters.';

  if (data.country.length < 2) fields.country = 'Enter your country.';
  else if (data.country.length > 80) fields.country = 'Use 80 characters or fewer.';

  if (!Object.hasOwn(ENQUIRY_TYPES, data.enquiryType)) fields.enquiryType = 'Choose the type of enquiry.';
  if (!Object.hasOwn(CATEGORIES, data.category)) fields.category = 'Choose a category from the list.';

  if (data.message.length < 20) fields.message = 'Describe your requirement in at least 20 characters.';
  else if (data.message.length > 3000) fields.message = 'Use 3,000 characters or fewer.';

  if (!consent) fields.consent = 'Please confirm you have read the privacy notice.';

  return Object.keys(fields).length ? { ok: false, fields } : { ok: true, data };
}

/** Plain-text email body. Text only, so submitted content cannot inject HTML into the inbox. */
export function formatEnquiry(data, receivedAt = new Date()) {
  return [
    'New enquiry from the Palanits Trading website',
    '',
    `Received:      ${receivedAt.toISOString()}`,
    `Name:          ${data.name}`,
    `Company:       ${data.company}`,
    `Email:         ${data.email}`,
    `Phone:         ${data.phone || 'Not provided'}`,
    `Country:       ${data.country}`,
    `Enquiry type:  ${ENQUIRY_TYPES[data.enquiryType]}`,
    `Category:      ${CATEGORIES[data.category]}`,
    '',
    'Message:',
    data.message,
    '',
    '--',
    'Reply directly to this email to respond to the sender.',
  ].join('\n');
}

export function subjectFor(data) {
  return `Website enquiry: ${data.company}`.slice(0, 120);
}

/**
 * Delivers a validated enquiry. Throws on failure.
 * @param {object} config  config.enquiry from loadConfig()
 */
export async function deliverEnquiry(config, data, { fetchImpl = fetch, logger = console } = {}) {
  const receivedAt = new Date();

  if (config.mode === 'log') {
    logger.log(`[enquiry:dev-log]\n${formatEnquiry(data, receivedAt)}`);
    return;
  }

  if (config.mode === 'resend') {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.from,
        to: config.to.split(',').map((s) => s.trim()).filter(Boolean),
        reply_to: data.email,
        subject: subjectFor(data),
        text: formatEnquiry(data, receivedAt),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`email API responded ${res.status}`);
    return;
  }

  if (config.mode === 'webhook') {
    const { createHmac } = await import('node:crypto');
    const body = JSON.stringify({
      type: 'website_enquiry',
      receivedAt: receivedAt.toISOString(),
      enquiry: {
        ...data,
        enquiryTypeLabel: ENQUIRY_TYPES[data.enquiryType],
        categoryLabel: CATEGORIES[data.category],
      },
      text: formatEnquiry(data, receivedAt),
    });
    const headers = { 'Content-Type': 'application/json' };
    if (config.secret) {
      headers['X-Palanits-Signature'] = `sha256=${createHmac('sha256', config.secret).update(body).digest('hex')}`;
    }
    const res = await fetchImpl(config.url, {
      method: 'POST',
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`webhook responded ${res.status}`);
    return;
  }

  throw new Error('enquiry delivery is not configured');
}
