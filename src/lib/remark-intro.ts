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

const isHeaderDemo = (node: Node) =>
  (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') &&
  node.name === 'HeaderDemo';

/**
 * Name of a `HeaderDemo` that moved into the page header. The body renders nothing for it and the
 * Markdown output keeps it as a demo. A `HeaderDemo` elsewhere keeps its name and renders in place.
 */
const movedHeaderDemoName = 'HeaderDemoInHeader';

type JsxAttribute = {
  type: string;
  name?: string;
  value?: string | { data?: { estree?: { body: { expression: unknown }[] } } } | null;
};

/** True if the estree holds a JSX tag that is not a plain HTML tag, such as `<Callout>`. */
function usesComponent(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const { type, name, ...rest } = node as { type?: string; name?: { type: string; name?: string } };
  if (type === 'JSXOpeningElement' && name) {
    if (name.type !== 'JSXIdentifier' || !/^[a-z]/.test(name.name ?? '')) return true;
  }
  return Object.values(rest).some((child) =>
    Array.isArray(child) ? child.some(usesComponent) : usesComponent(child),
  );
}

/** Estree of one prop of the `HeaderDemo` element, or undefined if it cannot be copied. */
function toEstreeAttribute({ type, name, value }: JsxAttribute) {
  if (type !== 'mdxJsxAttribute' || !name) return undefined;
  const key = { type: 'JSXIdentifier', name };
  if (value == null) return { type: 'JSXAttribute', name: key, value: null };
  if (typeof value === 'string') {
    return {
      type: 'JSXAttribute',
      name: key,
      value: { type: 'Literal', value, raw: JSON.stringify(value) },
    };
  }
  const expression = value.data?.estree?.body[0]?.expression;
  if (!expression) return undefined;
  // The body keeps its own node with the same estree, so the header gets a copy.
  return {
    type: 'JSXAttribute',
    name: key,
    value: { type: 'JSXExpressionContainer', expression: structuredClone(expression) },
  };
}

/**
 * An aliased import of `HeaderDemo` and `export const headerDemo`, its element with the props of
 * `demo`. The estree is built by hand, since MDX compiles it as it stands.
 */
function headerDemoExport(demo: Node, fail: (message: string) => never): Node {
  const attributes = ((demo.attributes ?? []) as JsxAttribute[]).map(toEstreeAttribute);
  if (attributes.includes(undefined)) fail('may use only plain props, no spread');
  // The export stands outside the page's content function, where components are not in scope.
  if (attributes.some(usesComponent)) fail('may use only plain HTML tags in props, no components');
  // The page may import `HeaderDemo` itself, so this import needs a name of its own.
  const localName = 'PageHeaderDemo';
  const program = {
    type: 'Program',
    sourceType: 'module',
    body: [
      {
        type: 'ImportDeclaration',
        specifiers: [
          {
            type: 'ImportSpecifier',
            imported: { type: 'Identifier', name: 'HeaderDemo' },
            local: { type: 'Identifier', name: localName },
          },
        ],
        source: {
          type: 'Literal',
          value: '@/components/header-demo',
          raw: "'@/components/header-demo'",
        },
      },
      {
        type: 'ExportNamedDeclaration',
        specifiers: [],
        source: null,
        declaration: {
          type: 'VariableDeclaration',
          kind: 'const',
          declarations: [
            {
              type: 'VariableDeclarator',
              id: { type: 'Identifier', name: 'headerDemo' },
              init: {
                type: 'JSXElement',
                openingElement: {
                  type: 'JSXOpeningElement',
                  name: { type: 'JSXIdentifier', name: localName },
                  attributes: [
                    ...attributes,
                    {
                      type: 'JSXAttribute',
                      name: { type: 'JSXIdentifier', name: 'inHeader' },
                      value: null,
                    },
                  ],
                  selfClosing: true,
                },
                closingElement: null,
                children: [],
              },
            },
          ],
        },
      },
    ],
  };
  return { type: 'mdxjsEsm', value: '', data: { estree: program } } as Node;
}

/**
 * Remark plugin. Writes the Markdown of an `<Intro>` block at the start of the page body to
 * `file.data.intro`, so the page header can show it under the title. The block stays in the
 * tree: the body renders nothing for it, and the Markdown output keeps it as a paragraph. Throws
 * an error that names the page if `<Intro>` is not the first block, or holds anything but one
 * paragraph of text, links, inline code and bold.
 *
 * A `<HeaderDemo>` right after the intro goes the same way. Its props may hold JSX, which data
 * cannot carry, so the plugin adds `export const headerDemo`, an element the page header renders
 * under the intro, and renames the node in the body to `movedHeaderDemoName`. A `<HeaderDemo>`
 * anywhere else stays in the body. Throws an error that names the page if a moved `<HeaderDemo>`
 * has children or a spread prop, or if the page holds a second one.
 */
export function remarkIntro() {
  return (tree: Node, file: { path?: string; value: unknown; data: Record<string, unknown> }) => {
    const fail = (message: string): never => {
      throw new Error(`${file.path}: <Intro> ${message}`);
    };
    // Imports and exports may stand before the intro. Fumadocs strips the frontmatter.
    const blocks = (tree.children ?? []).filter((node) => node.type !== 'mdxjsEsm');
    const first = blocks[0];
    const second = blocks[1];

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

    if (second && isHeaderDemo(second)) {
      const failDemo = (message: string): never => {
        throw new Error(`${file.path}: <HeaderDemo> after <Intro> ${message}`);
      };
      if (second.children?.length) failDemo('takes no children');
      tree.children?.push(headerDemoExport(second, failDemo));
      second.name = movedHeaderDemoName;
      const another = (node: Node): boolean =>
        isHeaderDemo(node) || (node.children ?? []).some(another);
      if (another(tree))
        failDemo('moves into the header, so the page may have no other <HeaderDemo>');
    }
  };
}
