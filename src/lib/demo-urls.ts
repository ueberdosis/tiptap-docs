'use client';

import { usePathname } from 'next/navigation';
import { getDemoBaseUrl } from '@/lib/demo-base-urls';
import { docsV2Route } from '@/lib/shared';

/** Whether the current page belongs to the v2 docs. */
export function useIsV2() {
  const pathname = usePathname();
  return pathname === docsV2Route || pathname.startsWith(`${docsV2Route}/`);
}

/** Returns the demo base URL for the docs version of the current page. */
export function useDemoBaseUrl(isPro?: boolean) {
  return getDemoBaseUrl(useIsV2() ? 'v2' : 'latest', isPro);
}
