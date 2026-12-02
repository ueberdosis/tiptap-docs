type Node = {
  type: string;
  name?: string | null;
  children?: Node[];
  attributes?: { type: string; name?: string; value?: unknown }[];
};

/** Props of one sidebar `EnterpriseCard`. */
export type EnterpriseCardData = { variant: string; disableWaitlist: boolean };

const isEnterpriseCard = (node: Node) =>
  (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') &&
  node.name === 'EnterpriseCard';

/**
 * Places every enterprise card in the TOC footer, with the existing responsive body fallback.
 * Keeps the first card of each variant so imported inline duplicates do not appear twice.
 * Exports their props in page order. Cards must be top level with plain string or boolean props.
 */
export function remarkEnterpriseCards() {
  return (tree: Node, file: { path?: string; data: Record<string, unknown> }) => {
    const cards: EnterpriseCardData[] = [];
    const fail = (message: string): never => {
      throw new Error(`${file.path}: <EnterpriseCard> ${message}`);
    };

    const visit = (node: Node, topLevel: boolean) => {
      if (isEnterpriseCard(node)) {
        if (!topLevel) fail('is not at top level');
        const card: EnterpriseCardData = { variant: '', disableWaitlist: false };
        for (const attribute of node.attributes ?? []) {
          if (attribute.type !== 'mdxJsxAttribute') fail('has a spread prop');
          if (attribute.name === 'variant' && typeof attribute.value === 'string') {
            card.variant = attribute.value;
          } else if (attribute.name === 'disableWaitlist' && attribute.value == null) {
            card.disableWaitlist = true;
          } else if (attribute.name === 'renderMode') {
            if (attribute.value !== 'sidebar' && attribute.value !== 'inline') {
              fail('has an unsupported renderMode');
            }
          } else {
            fail(`has an unsupported prop "${attribute.name}"`);
          }
        }
        if (!card.variant) fail('has no variant');
        if (cards.some((existing) => existing.variant === card.variant)) return false;
        cards.push(card);
        node.attributes = [
          ...(node.attributes ?? []).filter((attribute) => attribute.name !== 'renderMode'),
          { type: 'mdxJsxAttribute', name: 'renderMode', value: 'sidebar' },
        ];
      }
      if (node.children) {
        node.children = node.children.filter((child) => visit(child, node === tree) !== false);
      }
      return true;
    };
    visit(tree, false);
    file.data.enterpriseCards = cards;
  };
}
