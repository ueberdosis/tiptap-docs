/**
 * Tests the page links `get_page` of the MCP servers accepts.
 *
 *   node --test src/lib/to-page-url.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toPageUrl } from './to-page-url.ts';

const page = '/docs/editor/extensions/marks/bold';

test('keeps a page URL', () => {
  assert.equal(toPageUrl(page), page);
  assert.equal(toPageUrl('/docs'), '/docs');
});

test('accepts a full URL, a Markdown ending, a trailing slash, a query and a hash', () => {
  for (const link of [
    `https://tiptap.dev${page}`,
    `https://tiptap.dev${page}.md`,
    `${page}.mdx`,
    `${page}/`,
    `${page}.md/`,
    `${page}?tab=react#settings`,
    ` https://tiptap.dev${page}.md#usage `,
  ])
    assert.equal(toPageUrl(link), page, link);
  assert.equal(toPageUrl('https://tiptap.dev/docs/'), '/docs');
});

test('keeps characters the URL would encode', () => {
  assert.equal(toPageUrl('/docs/a b/ü'), '/docs/a b/ü');
});

test('returns links to other sites unchanged', () => {
  const link = `https://example.com${page}`;
  assert.equal(toPageUrl(link), link);
});
