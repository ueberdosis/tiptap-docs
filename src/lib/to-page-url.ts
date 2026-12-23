import { siteUrl } from './shared.ts';

/**
 * Turns a link to a docs page into the page's URL as the source knows it, for example
 * `https://tiptap.dev/docs/editor/extensions/marks/bold.md?x=1#usage` into
 * `/docs/editor/extensions/marks/bold`. Accepts a path or a URL on `siteUrl`, with an `.md` or
 * `.mdx` ending, a trailing slash, a query or a hash. Returns any other input unchanged.
 */
export function toPageUrl(link: string): string {
  let url: URL;
  let path: string;
  try {
    url = new URL(link.trim(), siteUrl);
    // `URL` encodes the path, page URLs are not encoded.
    path = decodeURI(url.pathname);
  } catch {
    return link;
  }
  if (url.origin !== siteUrl) return link;

  return path.replace(/\/+$/, '').replace(/\.mdx?$/, '') || '/';
}
