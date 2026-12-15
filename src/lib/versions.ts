import { docsRoute, docsV2Route, docsV4Route } from './shared';

export type VersionName = 'latest' | 'v4' | 'v2';

/** A docs version that this app serves. `tag` shows a small badge in the version menu. */
export type Version = { name: VersionName; label: string; route: string; tag?: string };

export const versions: Version[] = [
  { name: 'v4', label: '4.x', route: docsV4Route, tag: 'Next' },
  { name: 'latest', label: '3.x', route: docsRoute },
  { name: 'v2', label: '2.x', route: docsV2Route },
];

/** Page paths of each version, for the version switcher. */
export type VersionPagePaths = Record<VersionName, ReadonlySet<string>>;

/**
 * A page title as `version` shows it. Latest titles stay as they are; others end with the version
 * name, for example ` (v2)`.
 */
export function versionTitle(title: string, version: VersionName): string {
  return version === 'latest' ? title : `${title} (${version})`;
}

/** The version an app URL belongs to. URLs outside a version route count as latest. */
export function getVersionName(pathname: string): VersionName {
  const match = [...versions]
    .sort((a, b) => b.route.length - a.route.length)
    .find((version) => pathname === version.route || pathname.startsWith(`${version.route}/`));
  return match?.name ?? 'latest';
}

/** The v1 docs, a separate site. */
export const legacyVersion = { label: '1.x', tag: 'Legacy', url: 'https://v1.tiptap.dev/' };

/** One entry of the version switcher. */
export type VersionLink = {
  label: string;
  tag?: string;
  url: string;
  external: boolean;
  active: boolean;
};

/**
 * The switcher entries for a page URL of `current`. Another served version links to the same page
 * path when `pagePaths` has that path for the version (page paths without the version route),
 * else to its home.
 */
export function getVersionLinks(
  current: VersionName,
  pathname: string,
  pagePaths: VersionPagePaths,
): VersionLink[] {
  const route = versions.find((version) => version.name === current)?.route ?? docsRoute;
  const path = pathname.startsWith(`${route}/`) ? pathname.slice(route.length + 1) : '';
  return [
    ...versions.map((version) => {
      const active = version.name === current;
      const samePage = path !== '' && (active || pagePaths[version.name].has(path));
      return {
        label: version.label,
        tag: version.tag,
        url: samePage ? `${version.route}/${path}` : version.route,
        external: false,
        active,
      };
    }),
    {
      label: legacyVersion.label,
      tag: legacyVersion.tag,
      url: legacyVersion.url,
      external: true,
      active: false,
    },
  ];
}
