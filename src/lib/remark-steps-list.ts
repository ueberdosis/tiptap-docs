type Node = {
  type: string;
  value?: string;
  ordered?: boolean | null;
  children?: Node[];
  data?: { hProperties?: Record<string, unknown> };
};

const markerText = /^\s*\/\*\s*steps\s*\*\/\s*$/i;

const isMarker = (node: Node) =>
  (node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression') &&
  markerText.test(node.value ?? '');

/** Adds HTML properties to the element of `node`. Adds classes to the ones it already has. */
function addProperties(node: Node, classes: string[], properties: Record<string, unknown> = {}) {
  node.data ??= {};
  const existing = node.data.hProperties ?? {};
  const className = [existing.className ?? []].flat();
  node.data.hProperties = { ...existing, ...properties, className: [...className, ...classes] };
}

/**
 * Remark plugin. Shows the numbered list right after a steps comment (`{/* steps *\/}`) as
 * Fumadocs steps: a numbered circle per item and a line down the side. It works anywhere a list
 * can stand, also inside a callout or tab. The list stays an `<ol>`, so it adds no entries to the
 * table of contents and the Markdown output keeps a plain numbered list. Throws an error that
 * names the page if the comment stands inside a line or not right before a numbered list.
 */
export function remarkStepsList() {
  return (tree: Node, file: { path?: string }) => {
    const fail = (): never => {
      throw new Error(
        `${file.path}: {/* steps */} must stand on its own line, right before a numbered list`,
      );
    };
    const visit = (node: Node) => {
      const children = node.children ?? [];
      children.forEach((child, index) => {
        if (!isMarker(child)) {
          visit(child);
          return;
        }
        const list = children[index + 1];
        if (child.type !== 'mdxFlowExpression' || list?.type !== 'list' || !list.ordered) fail();
        // `fd-steps` is made for a `div`. `list-none` hides the browser's own number, since
        // `fd-step` draws its own, and `role="list"` keeps Safari announcing it as a list.
        addProperties(list, ['fd-steps', 'list-none'], { role: 'list' });
        // `pb-6` keeps the 32px circles apart. Steps with a code block get the same space as
        // steps of text, because a step's first and last block lose their outer margins.
        for (const item of list.children ?? []) {
          addProperties(item, [
            'fd-step',
            'pb-6',
            'last:pb-0',
            '[&>:first-child]:mt-0',
            '[&>:last-child]:mb-0',
          ]);
        }
      });
    };
    visit(tree);
  };
}
