'use client';

import { usePathname } from 'next/navigation';
import { getDemoBaseUrl } from '@/lib/demo-base-urls';
import { getVersionName } from '@/lib/versions';

/** Whether the current page belongs to the v2 docs. */
export function useIsV2() {
  return getVersionName(usePathname()) === 'v2';
}

/** Returns the demo base URL for the docs version of the current page. */
export function useDemoBaseUrl(isPro?: boolean) {
  return getDemoBaseUrl(getVersionName(usePathname()), isPro);
}
