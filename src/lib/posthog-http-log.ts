import type { NextRequest } from 'next/server';
import { docsRoute, isProductionSite } from '@/lib/shared';

/**
 * Server-side `$http_log` events for PostHog: one event per document a client asks for.
 * Counts bots, crawlers and AI agents that never run the in-page analytics.
 *
 * Privacy: the client IP is never sent in full. `$ip` is truncated, and `distinct_id` is a
 * keyed hash with a random in-memory key that changes each UTC day. Query strings are removed
 * from `$current_url` and `$referrer`. No person profiles are created.
 *
 * Sends only on the production site, when `POSTHOG_API_KEY` is set (read at runtime).
 * `POSTHOG_HOST` defaults to PostHog EU.
 */

const CAPTURE_TIMEOUT_MS = 3000;
const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';

/** Text files that crawlers and agents fetch. */
const LOGGED_FILES = /^(llms\.txt|llms-full\.txt|robots\.txt|sitemap\.xml)$/;

function firstValue(header: string | null) {
  return header?.split(',')[0]?.trim() || null;
}

/**
 * True for a `GET` of a document: a page, a `.md` file or a text file in `LOGGED_FILES`.
 * False for requests a browser makes from a script or in advance (`Sec-Fetch-Dest` other
 * than `document`, or `Sec-Purpose: prefetch`), such as Next.js link prefetches and in-app
 * navigation. Clients without `Sec-Fetch-*` headers (bots, curl) are logged.
 */
export function shouldLogRequest(request: NextRequest) {
  if (request.method !== 'GET') return false;

  const { headers } = request;
  const dest = headers.get('sec-fetch-dest');
  if (dest && dest !== 'document') return false;
  if (/prefetch/i.test(headers.get('sec-purpose') ?? headers.get('purpose') ?? '')) return false;

  const { pathname } = request.nextUrl;
  if (pathname !== docsRoute && !pathname.startsWith(`${docsRoute}/`)) return false;

  const name = pathname.slice(pathname.lastIndexOf('/') + 1);
  return !name.includes('.') || name.endsWith('.md') || LOGGED_FILES.test(name);
}

function getClientIp(headers: Headers) {
  return (
    firstValue(headers.get('x-forwarded-for')) ??
    firstValue(headers.get('x-real-ip')) ??
    firstValue(headers.get('cf-connecting-ip'))
  );
}

/**
 * Truncates an IP address: IPv4 loses its last octet, IPv6 keeps its /48 prefix.
 * Returns null for anything it can't parse.
 */
function anonymizeIp(ip: string | null) {
  if (!ip) return null;

  // IPv4, optionally with a port or as an IPv4-mapped IPv6 address.
  const v4 = ip.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}(?::\d+)?$/i);
  if (v4)
    return v4.slice(1, 4).every((octet) => Number(octet) <= 255)
      ? `${v4[1]}.${v4[2]}.${v4[3]}.0`
      : null;

  // IPv6: expand `::` to the missing zero groups, then keep the first three.
  const v6 = ip.replace(/^\[|\](?::\d+)?$/g, '').split('%')[0];
  if (!/^[0-9a-f:]+$/i.test(v6) || !v6.includes(':')) return null;
  const parts = v6.split('::');
  if (parts.length > 2) return null;
  const [head, tail] = parts.map((part) => (part ? part.split(':') : []));
  const missing = 8 - head.length - (tail?.length ?? 0);
  if (tail ? missing < 1 : missing !== 0) return null;
  const groups = [...head, ...Array(missing).fill('0'), ...(tail ?? [])];
  if (groups.some((group) => group.length === 0 || group.length > 4)) return null;

  return `${groups.slice(0, 3).join(':')}::`;
}

/**
 * HMAC key for client ids: random, non-extractable, held only in memory and replaced at the
 * first request of each UTC day. Ids can't be traced back to an IP or linked across days.
 * Each process has its own key, so a restart or a second replica gives a client a new id.
 */
let dailyKey: { day: string; key: Promise<CryptoKey> } | null = null;

function getDailyKey() {
  const day = new Date().toISOString().slice(0, 10);
  if (dailyKey?.day !== day) {
    const key = crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    dailyKey = { day, key };
  }
  return dailyKey.key;
}

/** Per-client id for one day: HMAC of full IP, host and user agent. */
async function createDistinctId(ip: string, host: string, userAgent: string) {
  const data = new TextEncoder().encode(`${ip}|${host}|${userAgent}`);
  const digest = await crypto.subtle.sign('HMAC', await getDailyKey(), data);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `http_log_${hex.slice(0, 32)}`;
}

/** Removes the query string from a URL and keeps the rest, including a malformed URL, as is. */
function stripQuery(url: string) {
  return url.replace(/^([^?#]*)\?[^#]*/, '$1');
}

async function buildHttpLogEvent(request: NextRequest, apiKey: string) {
  const { headers, nextUrl } = request;

  // Behind a reverse proxy the request carries the internal host; the forwarded one is public.
  const host = firstValue(headers.get('x-forwarded-host')) ?? headers.get('host') ?? nextUrl.host;
  const protocol =
    firstValue(headers.get('x-forwarded-proto')) ?? nextUrl.protocol.replace(':', '');
  const { pathname } = nextUrl;

  const userAgent = headers.get('user-agent') ?? '';
  const fullIp = getClientIp(headers);
  const ip = anonymizeIp(fullIp);
  const rawReferrer = headers.get('referer');
  const referrer = rawReferrer ? stripQuery(rawReferrer) : null;

  return {
    api_key: apiKey,
    event: '$http_log',
    distinct_id: await createDistinctId(fullIp ?? '', host, userAgent),
    timestamp: new Date().toISOString(),
    properties: {
      $raw_user_agent: userAgent,
      $current_url: `${protocol}://${host}${pathname}`,
      $host: host,
      $pathname: pathname,
      $process_person_profile: false,
      ...(ip ? { $ip: ip } : {}),
      ...(referrer ? { $referrer: referrer } : {}),
      method: request.method,
      accept: headers.get('accept') ?? '',
    },
  };
}

/**
 * Sends a `$http_log` event for the request. Never throws or rejects. Pass the promise to
 * `event.waitUntil()` so it doesn't delay the response. Failures log only the error name or
 * status code.
 */
export async function captureHttpLog(request: NextRequest, extraProperties?: object) {
  const apiKey = process.env.POSTHOG_API_KEY;
  if (!isProductionSite || !apiKey) return;
  const postHogHost = (process.env.POSTHOG_HOST || DEFAULT_POSTHOG_HOST).replace(/\/+$/, '');

  let body: string;
  try {
    const event = await buildHttpLogEvent(request, apiKey);
    Object.assign(event.properties, extraProperties);
    body = JSON.stringify(event);
  } catch {
    return;
  }

  let response: Response;
  try {
    response = await fetch(`${postHogHost}/i/v0/e/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(CAPTURE_TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : 'unknown error';
    console.warn(`[posthog] $http_log capture request failed: ${name}`);
    return;
  }

  if (!response.ok) {
    console.warn(`[posthog] $http_log capture rejected with status ${response.status}`);
  }
}
