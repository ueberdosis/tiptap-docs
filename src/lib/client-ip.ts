/**
 * The client IP, or null: the right-most public address in `X-Forwarded-For`.
 * Expects every proxy in front of the app to have a private address.
 */
export function getClientIp(headers: Headers): string | null {
  const hops = (headers.get('x-forwarded-for') ?? '').split(',');
  for (let i = hops.length - 1; i >= 0; i--) {
    const ip = normalizeIp(hops[i] ?? '');
    if (ip && !isPrivateIp(ip)) return ip;
  }
  return null;
}

/** A key for counting one client: the IPv4 address, or the /64 network of an IPv6 address. */
export function clientKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const network = expandIpv6(ip)
    ?.slice(0, 4)
    .map((group) => group.padStart(4, '0'));
  return `${network?.join(':') ?? ip}::/64`;
}

/** An address without port or brackets, or null when it isn't an IP. */
function normalizeIp(value: string): string | null {
  const trimmed = value.trim();
  const v4 = trimmed.match(/^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/i)?.[1];
  if (v4) return v4.split('.').every((octet) => Number(octet) <= 255) ? v4 : null;

  const v6 = trimmed.replace(/^\[|\](?::\d+)?$/g, '').toLowerCase();
  return expandIpv6(v6) ? v6 : null;
}

/** The eight groups of an IPv6 address, or null when it isn't one. */
function expandIpv6(ip: string): string[] | null {
  if (!/^[0-9a-f:]+$/.test(ip) || !ip.includes(':')) return null;
  const parts = ip.split('::');
  if (parts.length > 2) return null;
  const [head, tail] = parts.map((part) => (part ? part.split(':') : []));
  const missing = 8 - (head?.length ?? 0) - (tail?.length ?? 0);
  if (tail ? missing < 1 : missing !== 0) return null;
  const groups = [...(head ?? []), ...Array<string>(missing).fill('0'), ...(tail ?? [])];
  return groups.every((group) => group.length > 0 && group.length <= 4) ? groups : null;
}

function isPrivateIp(ip: string): boolean {
  if (!ip.includes(':')) {
    const [a = 0, b = 0] = ip.split('.').map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  const first = Number.parseInt(expandIpv6(ip)?.[0] ?? '0', 16);
  return (
    ip === '::1' ||
    ip === '::' ||
    (first & 0xfe00) === 0xfc00 || // fc00::/7, unique local
    (first & 0xffc0) === 0xfe80 // fe80::/10, link local
  );
}
