import type { NextRequest } from 'next/server';
import { getClientIp } from '@/lib/client-ip';
import {
  createDistinctId,
  firstValue,
  getPostHogConfig,
  getRequestHost,
  sendPostHogEvent,
} from '@/lib/posthog-server';
import { docsRoute } from '@/lib/shared';

/**
 * Server-side `$http_log` events for PostHog: one event per document a client asks for.
 * Counts bots, crawlers and AI agents that never run the in-page analytics.
 *
 * Privacy: the client IP is never sent in full. `$ip` is truncated, and `distinct_id` is a
 * keyed hash with a random in-memory key that changes each UTC day. Query strings are removed
 * from `$current_url` and `$referrer`. No person profiles are created.
 *
 * Sends only when `getPostHogConfig()` returns a config.
 */

/** Text files that crawlers and agents fetch. */
const LOGGED_FILES = /^(llms\.txt|llms-full\.txt|robots\.txt|sitemap\.xml)$/;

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

/** Removes the query string from a URL and keeps the rest, including a malformed URL, as is. */
function stripQuery(url: string) {
  return url.replace(/^([^?#]*)\?[^#]*/, '$1');
}

async function buildHttpLogEvent(request: NextRequest) {
  const { headers, nextUrl } = request;

  const host = getRequestHost(headers, nextUrl.host);
  const protocol =
    firstValue(headers.get('x-forwarded-proto')) ?? nextUrl.protocol.replace(':', '');
  const { pathname } = nextUrl;

  const userAgent = headers.get('user-agent') ?? '';
  const fullIp = getClientIp(headers);
  const ip = anonymizeIp(fullIp);
  const rawReferrer = headers.get('referer');
  const referrer = rawReferrer ? stripQuery(rawReferrer) : null;

  return {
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
  const config = getPostHogConfig();
  if (!config) return;

  let event: Awaited<ReturnType<typeof buildHttpLogEvent>>;
  try {
    event = await buildHttpLogEvent(request);
    Object.assign(event.properties, extraProperties);
  } catch {
    return;
  }

  await sendPostHogEvent(config, event);
}
