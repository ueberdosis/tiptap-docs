/**
 * Redirects for old docs URLs, built from `src/lib/redirects.json` (old paths without `/docs`).
 * Reads the files on each call and does no other I/O.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { docsRoute, docsV2Route, siteUrl } from './shared.ts';

/** @typedef {{ source: string; destination: string; permanent: boolean }} Redirect */

export const redirectVersions = [
  { name: 'latest', route: docsRoute, dir: 'content/docs' },
  { name: 'v2', route: docsV2Route, dir: 'content/v2' },
];

/**
 * Returns the top-level folders of a version's content folder.
 *
 * @param {string} appDir
 * @param {string} dir content folder of the version, relative to `appDir`
 * @returns {Set<string>}
 */
export function contentFolders(appDir, dir) {
  return new Set(
    readdirSync(join(appDir, dir), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  );
}

/**
 * Returns whether an old path is a docs path: `/` or a path whose first segment is one of `folders`.
 *
 * @param {string} path
 * @param {Set<string>} folders
 */
export function isDocsPath(path, folders) {
  const first = path.split(/[/?#]/)[1];
  return first === '' || folders.has(first);
}

/**
 * Returns the redirects of each version with app paths.
 * - Sources get the version route.
 * - A destination is a docs path when it is `/` or its first segment is a top-level folder of the
 *   version's content. It gets the version route. Any other destination becomes a URL on
 *   `https://tiptap.dev`.
 *
 * @param {string} appDir
 * @returns {{ name: string; route: string; dir: string; redirects: Redirect[] }[]}
 */
export function versionRedirects(appDir) {
  const lists = JSON.parse(readFileSync(join(appDir, 'src/lib/redirects.json'), 'utf8'));
  return redirectVersions.map((version) => {
    const folders = contentFolders(appDir, version.dir);
    /** @param {string} path */
    const withRoute = (path) => (path === '/' ? version.route : `${version.route}${path}`);
    /** @type {Redirect[]} */
    const redirects = lists[version.name].map(
      (/** @type {Redirect} */ { source, destination, permanent }) => {
        const isDocs = isDocsPath(destination, folders);
        return {
          source: withRoute(source),
          destination: isDocs ? withRoute(destination) : `${siteUrl}${destination}`,
          permanent,
        };
      },
    );
    // The text-generation index has no body. Open its first sidebar page instead.
    if (version.name === 'latest') {
      redirects.push({
        source: withRoute('/ai/basic/text-generation'),
        destination: withRoute('/ai/basic/text-generation/built-in-commands'),
        permanent: true,
      });
    }
    return { ...version, redirects };
  });
}

/**
 * Adds `.md` to the path of a URL, before any `?query` or `#anchor`. Drops a trailing slash.
 *
 * @param {string} url
 */
const withMd = (url) => url.replace(/^([^?#]*?)\/?(?=$|[?#])/, '$1.md');

/**
 * Returns all redirects for `next.config.mjs`. Each redirect to a docs path comes after its `.md`
 * variant: old path + `.md` goes to new path + `.md`.
 *
 * @param {string} appDir
 * @returns {Redirect[]}
 */
export function appRedirects(appDir) {
  return versionRedirects(appDir).flatMap(({ redirects }) =>
    redirects.flatMap((redirect) =>
      redirect.destination.startsWith('/')
        ? [
            {
              ...redirect,
              source: withMd(redirect.source),
              destination: withMd(redirect.destination),
            },
            redirect,
          ]
        : [redirect],
    ),
  );
}
