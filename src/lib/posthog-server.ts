import { isProductionSite } from './shared.ts';

/**
 * Server-side PostHog capture: config, client ids and sending.
 *
 * Client ids are a keyed hash with a random in-memory key that changes each UTC day.
 * `POSTHOG_HOST` defaults to PostHog EU. `POSTHOG_CAPTURE_TIMEOUT_MS` (positive integer) defaults
 * to 3000.
 */

const DEFAULT_CAPTURE_TIMEOUT_MS = 3000;
const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';

export type PostHogConfig = { apiKey: string; host: string; timeoutMs: number };

/**
 * The API key, host and send timeout. Null outside the production site or when `POSTHOG_API_KEY`
 * is not set (read at runtime).
 */
export function getPostHogConfig(): PostHogConfig | null {
  const apiKey = process.env.POSTHOG_API_KEY;
  if (!isProductionSite || !apiKey) return null;
  const timeoutMs = Number(process.env.POSTHOG_CAPTURE_TIMEOUT_MS);
  return {
    apiKey,
    host: (process.env.POSTHOG_HOST || DEFAULT_POSTHOG_HOST).replace(/\/+$/, ''),
    timeoutMs:
      Number.isInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_CAPTURE_TIMEOUT_MS,
  };
}

/** The first entry of a comma-separated header. */
export function firstValue(header: string | null) {
  return header?.split(',')[0]?.trim() || null;
}

/** The client IP from proxy headers, or null. */
export function getClientIp(headers: Headers) {
  return (
    firstValue(headers.get('x-forwarded-for')) ??
    firstValue(headers.get('x-real-ip')) ??
    firstValue(headers.get('cf-connecting-ip'))
  );
}

/** The public host. Behind a reverse proxy the request carries the internal one. */
export function getRequestHost(headers: Headers, fallback: string) {
  return firstValue(headers.get('x-forwarded-host')) ?? headers.get('host') ?? fallback;
}

/**
 * HMAC key for client ids: random, non-extractable, held only in memory and replaced at the
 * first request of each UTC day. Ids can't be traced back to an IP or linked across days.
 * Each process has its own key, so a restart or a second replica gives a client a new id.
 * Stored on `globalThis`, so every server bundle of the process uses the same key.
 */
const dailyKeySymbol = Symbol.for('tiptap-docs.posthog-daily-key');
type DailyKey = { day: string; key: Promise<CryptoKey> };

function getDailyKey() {
  const store = globalThis as { [dailyKeySymbol]?: DailyKey };
  const day = new Date().toISOString().slice(0, 10);
  let entry = store[dailyKeySymbol];
  if (entry?.day !== day) {
    const key = crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    entry = { day, key };
    store[dailyKeySymbol] = entry;
  }
  return entry.key;
}

/** Per-client id for one day: HMAC of full IP, host and user agent. */
export async function createDistinctId(ip: string, host: string, userAgent: string) {
  const data = new TextEncoder().encode(`${ip}|${host}|${userAgent}`);
  const digest = await crypto.subtle.sign('HMAC', await getDailyKey(), data);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `http_log_${hex.slice(0, 32)}`;
}

/** The daily client id of a request, from its full IP, public host and user agent. */
export function getDistinctId(headers: Headers, fallbackHost: string) {
  return createDistinctId(
    getClientIp(headers) ?? '',
    getRequestHost(headers, fallbackHost),
    headers.get('user-agent') ?? '',
  );
}

/**
 * Sends one event to PostHog. Never throws or rejects. Failures log only the error name or
 * status code.
 */
export async function sendPostHogEvent(
  config: PostHogConfig,
  event: { event: string; [key: string]: unknown },
) {
  let body: string;
  try {
    body = JSON.stringify({ api_key: config.apiKey, ...event });
  } catch {
    return;
  }

  let response: Response;
  try {
    response = await fetch(`${config.host}/i/v0/e/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : 'unknown error';
    console.warn(`[posthog] ${event.event} capture request failed: ${name}`);
    return;
  }

  if (!response.ok) {
    console.warn(`[posthog] ${event.event} capture rejected with status ${response.status}`);
  }
}
