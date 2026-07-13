export async function stripeRequest(
  path: string,
  secretKey: string,
  body?: URLSearchParams,
  method = 'POST',
) {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body,
  });
  const payload = await response.json();
  if (!response.ok) {
    const message = payload?.error?.message || 'Stripe request failed';
    throw new Error(message);
  }
  return payload;
}

export function resolvePrice(plan: string, interval: string) {
  const key = `STRIPE_PRICE_${plan.toUpperCase()}_${interval === 'year' ? 'ANNUAL' : 'MONTHLY'}`;
  const price = Deno.env.get(key);
  if (!price) throw new Error(`Stripe price is not configured for ${plan} ${interval}`);
  return price;
}

export function resolvePlanFromPrice(priceId: string) {
  const candidates = [
    ['starter', 'month', Deno.env.get('STRIPE_PRICE_STARTER_MONTHLY')],
    ['starter', 'year', Deno.env.get('STRIPE_PRICE_STARTER_ANNUAL')],
    ['growth', 'month', Deno.env.get('STRIPE_PRICE_GROWTH_MONTHLY')],
    ['growth', 'year', Deno.env.get('STRIPE_PRICE_GROWTH_ANNUAL')],
    ['enterprise', 'month', Deno.env.get('STRIPE_PRICE_ENTERPRISE_MONTHLY')],
    ['enterprise', 'year', Deno.env.get('STRIPE_PRICE_ENTERPRISE_ANNUAL')],
  ] as const;
  const match = candidates.find((candidate) => candidate[2] === priceId);
  return match ? { plan: match[0], interval: match[1] } : null;
}

function hex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

export async function verifyStripeSignature(
  payload: string,
  signatureHeader: string,
  secret: string,
  toleranceSeconds = 300,
) {
  const parts = signatureHeader.split(',').map((part) => part.trim());
  const timestamp = parts.find((part) => part.startsWith('t='))?.slice(2);
  const signatures = parts
    .filter((part) => part.startsWith('v1='))
    .map((part) => part.slice(3));
  if (!timestamp || signatures.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > toleranceSeconds) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${payload}`),
  );
  const expected = hex(digest);
  return signatures.some((signature) => timingSafeEqual(signature, expected));
}
