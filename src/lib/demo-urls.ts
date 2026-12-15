'use client';

import { usePathname } from 'next/navigation';
import { getDemoBaseUrl } from '@/lib/demo-base-urls';
import { getVersionName } from '@/lib/versions';

/** Returns the demo base URL for the docs version of the current page. */
export function useDemoBaseUrl(isPro?: boolean) {
  return getDemoBaseUrl(getVersionName(usePathname()), isPro);
}
