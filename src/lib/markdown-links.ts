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
 * A URL written as a Markdown link target that reads back as the same URL: entity-like `&…;` and
 * backslashes are escaped, and a target with spaces, angle brackets or unbalanced parentheses goes
 * in `<…>`.
 */
function markdownDestination(url: string) {
  const escaped = url
    .replace(/\\/g, '\\\\')
    .replace(/&(?=#\d+;|#x[0-9a-f]+;|[a-z][a-z0-9]*;)/gi, '&amp;');
  let depth = 0;
  for (const char of escaped) {
    depth += char === '(' ? 1 : char === ')' ? -1 : 0;
    if (depth < 0) break;
  }
  if (depth === 0 && !/[\s<>]/.test(escaped)) return escaped;
  return `<${escaped.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/\s/g, encodeURIComponent)}>`;
}

/**
 * Where a reference definition's label ends: the first `]` that is not escaped with a backslash.
 * Definition labels can not hold unescaped brackets.
 */
function definitionLabelEnd(source: string) {
  for (let index = 1; index < source.length; index++) {
    if (source[index] === '\\') index++;
    else if (source[index] === ']') return index;
  }
  return -1;
}

/**
 * Where the link target sits in the link's source text, from `from` on. Reads the target as
 * written, so an escaped or entity-encoded target like `/docs/a?x=1&amp;y=2` is found even though
 * the parser hands back its decoded form.
 */
function rawDestination(source: string, from: number, type: string) {
  let index = from;
  while (index < source.length && /\s/.test(source[index])) index++;
  // A `<…>` target is replaced as a whole, brackets included, so the new target picks its own form
  if (source[index] === '<') {
    for (let end = index + 1; end < source.length; end++) {
      if (source[end] === '\\') end++;
      else if (source[end] === '>') return { index, length: end - index + 1 };
    }
    return undefined;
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
      const target = markdownPageUrl(node.url);
      if (target && start !== undefined && end !== undefined) {
        const source = markdown.slice(start, end);
        // Search after the label, so a `](` or `]:` inside the label or the title is not taken for it
        const labelEnd = node.children?.at(-1)?.position?.end.offset;
        const before =
          node.type === 'definition'
            ? definitionLabelEnd(source)
            : source.indexOf('](', labelEnd === undefined ? 0 : labelEnd - start);
        const destination = before < 0 ? undefined : rawDestination(source, before + 2, node.type);
        const written =
          destination &&
          source.slice(destination.index, destination.index + destination.length).replace(/^</, '');
        // Guards against a wrong span, such as the `>` of a blockquote line before the target
        if (!destination || !/^(\/|&|\\)/.test(written ?? '')) {
          throw new Error(`Can not find the target of the link ${source}`);
        }
        // Built from the decoded URL, then written back so Markdown reads the same URL
        edits.push({
          start: start + destination.index,
          end: start + destination.index + destination.length,
          text: markdownDestination(target),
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
