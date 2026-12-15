import type { VersionName } from '@/lib/versions';
import { getDistinctId, getPostHogConfig, sendPostHogEvent } from '../posthog-server.ts';

/**
 * `docs_search` events for PostHog, one per finished search of a client.
 *
 * Holds one pending search per client. A new search that continues it (see `continuesSearch`)
 * replaces it. Any other new search sends it. It is also sent after `IDLE_MS` without a new search
 * from that client. Keeps nothing and sends nothing when `getPostHogConfig()` returns null.
 */

const IDLE_MS = 3000;
const MAX_PENDING = 10_000;
const MAX_QUERY_LENGTH = 200;
const DEFAULT_RESULT_LIMIT = 10;

export type SearchVersion = VersionName | 'unknown';

/** One search as it is sent. `results` holds the first page URLs, `resultCount` counts all. */
export type LoggedSearch = {
  query: string;
  version: SearchVersion;
  resultCount: number;
  results: string[];
  timestamp: string;
};

const versionNames = { latest: true, v2: true } satisfies Record<VersionName, true>;

/** The version of a `tag` parameter, or `unknown`. */
export function readVersion(tag: string | null): SearchVersion {
  return tag && Object.hasOwn(versionNames, tag) ? (tag as VersionName) : 'unknown';
}

/** Trimmed, with single spaces, at most `MAX_QUERY_LENGTH` characters. Keeps the case. */
export function normalizeQuery(query: string) {
  return query.trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY_LENGTH).trimEnd();
}

/**
 * True when `next` continues the search `previous`: both start with the same letters and differ
 * only in the last 2 letters of the shorter one, or less. They share at least the first letter.
 * Ignores case.
 */
export function continuesSearch(previous: string, next: string) {
  const a = previous.toLowerCase();
  const b = next.toLowerCase();
  const shorter = Math.min(a.length, b.length);
  let shared = 0;
  while (shared < shorter && a[shared] === b[shared]) shared++;
  return shared >= 1 && shared >= shorter - 2;
}

/**
 * Pending searches by client id. `add` passes a finished search to `send`. Timers don't keep the
 * process alive.
 */
export function createSearchBuffer(
  send: (clientId: string, search: LoggedSearch) => void,
  idleMs = IDLE_MS,
  maxPending = MAX_PENDING,
) {
  const pending = new Map<string, { search: LoggedSearch; timer: ReturnType<typeof setTimeout> }>();

  function take(clientId: string) {
    const entry = pending.get(clientId);
    if (!entry) return null;
    clearTimeout(entry.timer);
    pending.delete(clientId);
    return entry.search;
  }

  function flush(clientId: string) {
    const search = take(clientId);
    if (search) send(clientId, search);
  }

  return {
    add(clientId: string, search: LoggedSearch) {
      const previous = take(clientId);
      if (previous) {
        const continues =
          previous.version === search.version && continuesSearch(previous.query, search.query);
        if (!continues) send(clientId, previous);
      } else if (pending.size >= maxPending) {
        const oldest = pending.keys().next().value;
        if (oldest !== undefined) flush(oldest);
      }

      const timer = setTimeout(() => flush(clientId), idleMs);
      timer.unref();
      pending.set(clientId, { search, timer });
    },
  };
}

function resultLimit() {
  const limit = Number(process.env.SEARCH_LOG_RESULT_LIMIT);
  return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_RESULT_LIMIT;
}

function sendSearch(clientId: string, search: LoggedSearch) {
  const config = getPostHogConfig();
  if (!config) return;

  void sendPostHogEvent(config, {
    event: 'docs_search',
    distinct_id: clientId,
    timestamp: search.timestamp,
    properties: {
      query: search.query,
      version: search.version,
      result_count: search.resultCount,
      has_results: search.resultCount > 0,
      results: search.results,
      $process_person_profile: false,
      $geoip_disable: true,
    },
  });
}

let buffer: ReturnType<typeof createSearchBuffer> | null = null;

/** True when searches are logged. */
export function isSearchLogEnabled() {
  return getPostHogConfig() !== null;
}

/**
 * Adds a search to the log. `results` is the search API response. Never throws or rejects.
 * Ignores empty queries.
 */
export async function logSearch(input: {
  headers: Headers;
  host: string;
  query: string | null;
  tag: string | null;
  results: unknown;
}) {
  if (!isSearchLogEnabled()) return;
  const query = normalizeQuery(input.query ?? '');
  if (!query) return;

  try {
    const pages = (Array.isArray(input.results) ? input.results : []).flatMap((item) =>
      item?.type === 'page' && typeof item.url === 'string' ? [item.url as string] : [],
    );
    const clientId = await getDistinctId(input.headers, input.host);
    buffer ??= createSearchBuffer(sendSearch);
    buffer.add(clientId, {
      query,
      version: readVersion(input.tag),
      resultCount: pages.length,
      results: pages.slice(0, resultLimit()),
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Logging must not affect search.
  }
}
