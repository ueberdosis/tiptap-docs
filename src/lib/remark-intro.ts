type Node = {
  type: string;
  name?: string | null;
  value?: string;
  attributes?: unknown[];
  children?: Node[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

/** Inline node types an intro may use: text, links, inline code and bold. */
const inlineTypes = new Set(['text', 'link', 'inlineCode', 'strong']);

const isIntro = (node: Node) =>
  (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name === 'Intro';

const hasText = (node: Node): boolean =>
  Boolean(node.value?.trim()) || (node.children ?? []).some(hasText);

/** First node below `node` that an intro may not use, named by its type. */
function firstBlockedType(node: Node): string | undefined {
  for (const child of node.children ?? []) {
    if (!inlineTypes.has(child.type)) return child.type;
    if (child.type === 'link' && !hasText(child)) return 'link without text';
    const blocked = firstBlockedType(child);
    if (blocked) return blocked;
  }
  return undefined;
}

/**
 * Remark plugin. Writes the Markdown of an `<Intro>` block at the start of the page body to
 * `file.data.intro`, so the page header can show it under the title. The block stays in the
 * tree: the body renders nothing for it, and the Markdown output keeps it as a paragraph. Throws
 * an error that names the page if `<Intro>` is not the first block, or holds anything but one
 * paragraph of text, links, inline code and bold.
 */
export function remarkIntro() {
  return (tree: Node, file: { path?: string; value: unknown; data: Record<string, unknown> }) => {
    const fail = (message: string): never => {
      throw new Error(`${file.path}: <Intro> ${message}`);
    };
    // Imports and exports may stand before the intro. Fumadocs strips the frontmatter.
    const first = tree.children?.find((node) => node.type !== 'mdxjsEsm');

    const visit = (node: Node) => {
      for (const child of node.children ?? []) {
        if (isIntro(child) && child !== first) fail('must be the first block of the page');
        visit(child);
      }
    };
    visit(tree);
    if (!first || !isIntro(first)) return;
    if (first.attributes?.length) fail('takes no props');

    // `<Intro>` on its own lines holds a paragraph. `<Intro>…</Intro>` on one line holds its text.
    const [paragraph, ...rest] = first.children ?? [];
    const inline =
      paragraph?.type === 'paragraph' && rest.length === 0 ? paragraph : { ...first, type: 'root' };
    if (!inline.children?.length) fail('is empty');
    const blocked = firstBlockedType(inline);
    if (blocked) {
      fail(
        `may hold only one paragraph of text, links, inline code and bold, found "${blocked}". Escape other Markdown characters with a backslash.`,
      );
    }

    const nodes = inline.children as Node[];
    const start = nodes[0].position?.start.offset;
    const end = nodes.at(-1)?.position?.end.offset;
    if (start === undefined || end === undefined) return fail('has no source position');
    file.data.intro = String(file.value).slice(start, end).trim();
  };
}
