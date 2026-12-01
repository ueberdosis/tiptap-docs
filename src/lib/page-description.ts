import { toString as markdownText } from 'mdast-util-to-string';
import { remark } from 'remark';

// Both functions read the description with the same parser, so the check and the plain text agree.

const parser = remark();

/** Markdown node types a description may use: text, links, inline code and bold. */
const inlineTypes = new Set(['text', 'link', 'inlineCode', 'strong']);

type Node = { type: string; children?: Node[] };

/** First node in the tree that a description may not use, named by its type. */
function firstBlockedType(node: Node): string | undefined {
  for (const child of node.children ?? []) {
    if (!inlineTypes.has(child.type)) return child.type;
    if (child.type === 'link' && !markdownText(child).trim()) return 'link without text';
    const blocked = firstBlockedType(child);
    if (blocked) return blocked;
  }
  return undefined;
}

/**
 * Why a page description is not valid, `undefined` when it is. A description is one paragraph of
 * inline Markdown: text, links, inline code and bold. Plain text is valid. An empty description
 * counts as missing, as in `pageMetaDescription`.
 */
export function descriptionIssue(markdown: string): string | undefined {
  if (!markdown.trim()) return undefined;
  const [paragraph, ...rest] = parser.parse(markdown).children;
  if (!paragraph || rest.length > 0 || paragraph.type !== 'paragraph') {
    return 'must be one paragraph of text';
  }
  const blocked = firstBlockedType(paragraph);
  if (blocked) {
    return `may use only links, inline code and bold, found "${blocked}". Escape other Markdown characters with a backslash.`;
  }
  return undefined;
}

/**
 * Plain text of a page description, for search, meta tags and Markdown output. Keeps link text and
 * code, drops link URLs and Markdown syntax.
 */
export function descriptionText(markdown: string): string {
  return markdownText(parser.parse(markdown)).replace(/\s+/g, ' ').trim();
}
