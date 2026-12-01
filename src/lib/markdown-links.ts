import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import { docsRoute, siteUrl } from '@/lib/shared';

type Node = {
  type: string;
  url?: string;
  position?: { start: { offset?: number }; end: { offset?: number } };
  children?: Node[];
};

const parser = remark().use(remarkGfm);

/**
 * The absolute `.md` URL of a docs page link (`/docs` or `/docs/…`), with its `?query` and
 * `#fragment` kept after `.md`. `undefined` for any other link, and for a path with a file
 * extension.
 */
function markdownPageUrl(url: string) {
  const [, path, rest] = /^([^?#]*)(.*)$/s.exec(url) ?? [];
  if (path !== docsRoute && !path.startsWith(`${docsRoute}/`)) return undefined;
  if (/\.[a-z0-9]+$/i.test(path)) return undefined;
  return `${siteUrl}${path}.md${rest}`;
}

/**
 * Where the link target sits in the link's source text, from `from` on. Reads the target as
 * written, so an escaped or entity-encoded target like `/docs/a?x=1&amp;y=2` is found even though
 * the parser hands back its decoded form.
 */
function rawDestination(source: string, from: number, type: string) {
  let index = from;
  while (index < source.length && /\s/.test(source[index])) index++;
  if (source[index] === '<') {
    const end = source.indexOf('>', index);
    return end < 0 ? undefined : { index: index + 1, length: end - index - 1 };
  }
  let end = index;
  while (end < source.length && !/\s/.test(source[end])) end++;
  // An inline link ends with its closing parenthesis, which is not part of the target
  if (type === 'link' && end === source.length && source.endsWith(')')) end--;
  return end > index ? { index, length: end - index } : undefined;
}

/**
 * Rewrites the docs page links of a Markdown text to absolute `.md` URLs on the production site,
 * for example `/docs/editor/api/commands#chain` to
 * `https://tiptap.dev/docs/editor/api/commands.md#chain`. Reads inline links, reference
 * definitions and `href="…"` in HTML tags. Changes only the link target; the rest of the text stays
 * byte for byte the same. Throws if it can not find the target of such a link in the text.
 */
export function absoluteMarkdownLinks(markdown: string) {
  const edits: { start: number; end: number; text: string }[] = [];

  const visit = (node: Node) => {
    if (node.type === 'html') {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start !== undefined && end !== undefined) {
        for (const match of markdown.slice(start, end).matchAll(/\bhref="([^"]*)"/g)) {
          const target = markdownPageUrl(match[1]);
          if (!target) continue;
          const index = start + (match.index ?? 0) + match[0].indexOf('"') + 1;
          edits.push({ start: index, end: index + match[1].length, text: target });
        }
      }
    }
    if ((node.type === 'link' || node.type === 'definition') && node.url) {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (markdownPageUrl(node.url) && start !== undefined && end !== undefined) {
        const source = markdown.slice(start, end);
        const marker = node.type === 'link' ? '](' : ']:';
        // Search after the label, so a `](` inside the label or the title is not taken for it
        const labelEnd = node.children?.at(-1)?.position?.end.offset;
        const before = source.indexOf(marker, labelEnd === undefined ? 0 : labelEnd - start);
        const destination =
          before < 0 ? undefined : rawDestination(source, before + marker.length, node.type);
        // The target as written keeps its escapes, so the rewritten link stays valid Markdown
        const target =
          destination &&
          markdownPageUrl(source.slice(destination.index, destination.index + destination.length));
        if (!destination || !target) {
          throw new Error(`Can not find the target of the link ${source}`);
        }
        edits.push({
          start: start + destination.index,
          end: start + destination.index + destination.length,
          text: target,
        });
      }
    }
    node.children?.forEach(visit);
  };
  visit(parser.parse(markdown) as Node);

  let output = markdown;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  }
  return output;
}
