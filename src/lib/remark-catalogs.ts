import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { embedSource } from 'fumadocs-core/mdx-plugins/stringifier';
import * as lucide from 'lucide-react';
import { remark } from 'remark';
import remarkMdx from 'remark-mdx';
import { parse as parseYaml } from 'yaml';
import { brandIconsModule, isBrandIcon } from './brand-icons';
import featureCatalog from './feature-catalog.json';
import { docsRoute } from './shared';

type Node = {
  type: string;
  name?: string | null;
  value?: unknown;
  children?: Node[];
  attributes?: { type: string; name?: string; value?: unknown }[];
  position?: unknown;
  [key: string]: unknown;
};

type File = {
  path?: string;
  data: { _compiler?: { addDependency: (file: string) => void } } & Record<string, unknown>;
};

export type RemarkCatalogsOptions = {
  /** Content folder of the collection, for example `content/docs`. */
  dir: string;
  /** URL of the collection root, for example `/docs`. */
  baseUrl: string;
};

type Entry = {
  name: string;
  description: string;
  icon: string;
  href: string;
  tags: string[];
  isNew: boolean;
};

/** One page in a catalog folder. */
type Page = {
  /** File path for error messages. */
  label: string;
  /** Page URL in the collection. */
  href: string;
  /** Parsed frontmatter. */
  data: ReturnType<typeof parseYaml>;
};

/** What a catalog's `build` gets besides the props. */
type BuildContext = {
  options: RemarkCatalogsOptions;
  addDependency: (file: string) => void;
  fail: (message: string) => never;
};

/** A catalog tag and the code that turns it into MDX. */
type Catalog = {
  /** JSX tag the plugin replaces, for example `Extensions`. */
  tag: string;
  /** Names of the string props the tag must have. It may have no other props. */
  props: string[];
  /** Writes the MDX for the list and the icon names it uses. Calls `fail` on bad data. */
  build: (props: Record<string, string>, context: BuildContext) => { mdx: string; icons: string[] };
};

/** A catalog of the pages in the folder of its `path` prop. */
const pathCatalog = (
  tag: string,
  build: (pages: Page[], fail: (message: string) => never) => { mdx: string; icons: string[] },
): Catalog => ({
  tag,
  props: ['path'],
  build: ({ path }, { options, addDependency, fail }) => {
    const folder = join(options.dir, path);
    if (!existsSync(folder) || !statSync(folder).isDirectory()) {
      fail(`has a path that does not exist: "${path}"`);
    }
    return build(readPages(folder, options, addDependency), fail);
  },
});

/** A catalog of icon cards in sections, read from one frontmatter block per page. */
type CardCatalog = {
  /** JSX tag the plugin replaces, for example `Extensions`. */
  tag: string;
  /** Frontmatter key that holds `name`, `description`, `type` and `icon`. */
  key: string;
  /** Sections in output order, by the frontmatter `type`. */
  sections: { type: string; heading: string }[];
  /** Filter buttons in output order. `has` says whether a card with these tags is in it. */
  filters: { value: string; label: string; has: (tags: string[]) => boolean }[];
  /** Text shown when no card matches. */
  empty: string;
  /** Reads the card tags and the "New" label. `block` is the frontmatter under `key`. */
  read: (
    block: Record<string, unknown>,
    page: Record<string, unknown>,
    fail: (message: string) => never,
  ) => { tags: string[]; isNew: boolean };
};

/** Page `tags` types shown as extension card tags, in this order. */
const extensionPlanTags = [
  { type: 'start', label: 'Start' },
  { type: 'team', label: 'Team' },
  { type: 'addon', label: 'Addon' },
];

const extensions: CardCatalog = {
  tag: 'Extensions',
  key: 'extension',
  sections: [
    { type: 'node', heading: 'Nodes' },
    { type: 'mark', heading: 'Marks' },
    { type: 'extension', heading: 'Functionality' },
  ],
  filters: [
    { value: 'opensource', label: 'Open Source', has: (tags) => tags.length === 0 },
    { value: 'start', label: 'Start Plan', has: (tags) => tags.includes('Start') },
    {
      value: 'team',
      label: 'Team Plan',
      has: (tags) => tags.includes('Team') || tags.includes('Start'),
    },
    { value: 'addon', label: 'Add-on', has: (tags) => tags.includes('Addon') },
  ],
  empty: 'No extensions found.',
  read: (_block, page) => {
    const pageTags = ((page.tags ?? []) as { type?: string }[]).map((tag) => tag?.type);
    return {
      tags: extensionPlanTags
        .filter(({ type }) => pageTags.includes(type))
        .map(({ label }) => label),
      isNew: pageTags.includes('beta'),
    };
  },
};

const uiComponents: CardCatalog = {
  tag: 'UIComponents',
  key: 'component',
  sections: [
    { type: 'component', heading: 'Components' },
    { type: 'utils-component', heading: 'Utils Components' },
    { type: 'node-component', heading: 'Node Components' },
    { type: 'primitive', heading: 'Primitives' },
  ],
  filters: [
    { value: 'opensource', label: 'Open Source', has: (tags) => tags.includes('Open Source') },
  ],
  empty: 'No components found.',
  read: (block, _page, fail) => {
    const flag = (name: string) => {
      const value = block[name] ?? false;
      if (typeof value !== 'boolean') fail(`has a component.${name} that is not a boolean`);
      return value as boolean;
    };
    return { tags: flag('isOpen') ? ['Open Source'] : [], isNew: flag('isNew') };
  },
};

const isLucideIcon = (name: string) =>
  Object.hasOwn(lucide, name) && /^[A-Z]\w*$/.test(name) && !name.startsWith('Lucide');

/** True for a brand icon or a lucide-react icon. Brand names win over lucide names. */
const isIcon = (name: string) => isBrandIcon(name) || isLucideIcon(name);

/** Escapes text for use as Markdown paragraph content inside JSX. */
const escapeText = (text: string) => text.replace(/[\\`*_{}[\]<>#|~]/g, (char) => `\\${char}`);

const listMdx = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.mdx'))
    .sort();

/**
 * Reads the frontmatter of every page under `folder`, except `index.mdx` and `overview.mdx`, and
 * registers each file as a dependency by its absolute path.
 */
function readPages(
  folder: string,
  options: RemarkCatalogsOptions,
  addDependency: (file: string) => void,
): Page[] {
  return listMdx(folder)
    .filter((file) => !/(^|\/)(index|overview)\.mdx$/.test(file))
    .map((file) => {
      const fullPath = join(folder, file);
      addDependency(resolve(fullPath));
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(fullPath, 'utf8'))?.[1];
      const pagePath = relative(options.dir, fullPath).replace(/\.mdx$/, '');
      return {
        label: relative(process.cwd(), fullPath),
        href: `${options.baseUrl}/${pagePath}`,
        data: (frontmatter ? parseYaml(frontmatter) : null) ?? {},
      };
    });
}

/** Groups the pages with a `catalog.key` block by type and sorts them by name. */
function readEntries(
  catalog: CardCatalog,
  pages: Page[],
  fail: (message: string) => never,
): Map<string, Entry[]> {
  const byType = new Map<string, Entry[]>(catalog.sections.map(({ type }) => [type, []]));
  for (const { label, href, data: page } of pages) {
    const block = page[catalog.key];
    if (!block) continue;

    const failEntry = (message: string): never => fail(`${label} ${message}`);
    for (const key of ['name', 'description', 'type', 'icon']) {
      if (typeof block[key] !== 'string' || !block[key].trim()) {
        failEntry(`has no ${catalog.key}.${key}`);
      }
    }
    const list =
      byType.get(block.type) ?? failEntry(`has an unknown ${catalog.key}.type "${block.type}"`);
    if (!isIcon(block.icon)) {
      failEntry(
        `has a ${catalog.key}.icon that is not a brand or lucide-react icon: "${block.icon}"`,
      );
    }

    list.push({
      name: block.name,
      description: block.description,
      icon: block.icon,
      href,
      ...catalog.read(block, page, failEntry),
    });
  }
  for (const list of byType.values()) {
    list.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase(), 'en'));
  }
  return byType;
}

type CardProps = { href: string; icon: string; title: string; tags: string[]; isNew?: boolean };

/** Writes the MDX of one `CatalogCard` with `description` as its text. */
const cardMdx = ({ href, icon, title, tags, isNew }: CardProps, description: string) => {
  const props = [
    `href={${JSON.stringify(href)}}`,
    `icon={<${icon} />}`,
    `title={${JSON.stringify(title)}}`,
    tags.length > 0 && `tags={${JSON.stringify(tags)}}`,
    isNew && 'isNew',
  ].filter(Boolean);
  return [`<CatalogCard ${props.join(' ')}>`, escapeText(description.trim()), '</CatalogCard>'];
};

/** Writes the MDX for the list: a `CardFilter` with one group per section. */
function toMdx(
  catalog: CardCatalog,
  byType: Map<string, Entry[]>,
): { mdx: string; icons: string[] } {
  const all = [...byType.values()].flat();
  // A filter that keeps no card or every card changes nothing, so it gets no button.
  const usedFilters = catalog.filters.filter(
    (filter) =>
      all.some(({ tags }) => filter.has(tags)) && !all.every(({ tags }) => filter.has(tags)),
  );
  const lines = [
    `<CardFilter filters={${JSON.stringify(usedFilters.map(({ value, label }) => ({ value, label })))}} search empty=${JSON.stringify(catalog.empty)}>`,
  ];
  for (const { type, heading } of catalog.sections) {
    const list = byType.get(type) ?? [];
    if (list.length === 0) continue;
    lines.push('<CardFilter.Group>', '', `## ${heading}`, '', '<Cards>');
    for (const entry of list) {
      const filter = usedFilters.filter((item) => item.has(entry.tags)).map(({ value }) => value);
      lines.push(
        `<CardFilter.Item filter={${JSON.stringify(filter)}}>`,
        ...cardMdx({ ...entry, title: entry.name }, entry.description),
        '</CardFilter.Item>',
      );
    }
    lines.push('</Cards>', '</CardFilter.Group>');
  }
  lines.push('</CardFilter>');
  const icons = [...new Set(all.map(({ icon }) => icon))].sort();
  return { mdx: lines.join('\n'), icons };
}

/** Turns a card catalog config into a catalog. */
const cardCatalog = (catalog: CardCatalog): Catalog =>
  pathCatalog(catalog.tag, (pages, fail) => toMdx(catalog, readEntries(catalog, pages, fail)));

const incidentSeverities = ['low', 'medium', 'high', 'critical'];

/** Filter value for a product, for example `ui-component` for "UI Component". */
const productFilter = (product: string) => product.toLowerCase().replace(/\s+/g, '-');

/**
 * Lists every page in the folder from its `incident` frontmatter and `meta.description`, newest
 * first, with one filter per product.
 */
const incidents = pathCatalog('Incidents', (pages, fail) => {
  const entries = pages.map(({ label, href, data }) => {
    const failEntry = (message: string): never => fail(`${label} ${message}`);
    const text = (value: unknown, name: string): string =>
      typeof value === 'string' && value.trim() ? value : failEntry(`has no ${name}`);
    const block = data.incident;
    if (!block || typeof block !== 'object') failEntry('has no incident block');
    const date = text(block.date, 'incident.date');
    const time = new Date(date).getTime();
    if (Number.isNaN(time)) failEntry(`has an incident.date that is not a valid date: "${date}"`);
    if (block.status !== 'resolved') {
      failEntry(`has an incident.status that is not "resolved": "${block.status}"`);
    }
    if (!incidentSeverities.includes(block.severity)) {
      failEntry(
        `has an incident.severity that is not ${incidentSeverities.join(', ')}: "${block.severity}"`,
      );
    }
    return {
      href,
      time,
      date,
      title: text(data.title, 'title'),
      description: text(data.meta?.description, 'meta.description'),
      product: text(block.product, 'incident.product'),
      status: block.status as string,
      severity: block.severity as string,
    };
  });
  entries.sort((a, b) => b.time - a.time || a.href.localeCompare(b.href, 'en'));

  const products = [...new Set(entries.map(({ product }) => product))].sort((a, b) =>
    a.localeCompare(b, 'en'),
  );
  const filters = products.map((product) => ({ value: productFilter(product), label: product }));
  const lines = [
    `<CardFilter filters={${JSON.stringify(filters)}} empty="No incidents found.">`,
    '<Cards>',
  ];
  for (const entry of entries) {
    const props = [
      `href={${JSON.stringify(entry.href)}}`,
      `title={${JSON.stringify(entry.title)}}`,
      `severity={${JSON.stringify(entry.severity)}}`,
      `status={${JSON.stringify(entry.status)}}`,
      `date={${JSON.stringify(entry.date)}}`,
      `product={${JSON.stringify(entry.product)}}`,
    ];
    lines.push(
      `<CardFilter.Item filter={${JSON.stringify([productFilter(entry.product)])}}>`,
      `<IncidentCard ${props.join(' ')}>`,
      escapeText(entry.description.trim()),
      '</IncidentCard>',
      '</CardFilter.Item>',
    );
  }
  lines.push('</Cards>', '</CardFilter>');
  return { mdx: lines.join('\n'), icons: [] };
});

type FeatureEntry = (typeof featureCatalog.entries)[number];
/** What a card shows. Highlight cards that are no entry have no group. */
type FeatureCardData = Omit<FeatureEntry, 'group'>;

/**
 * Checks that the catalog is used in the latest docs, every entry has a known icon and every
 * industry lists known entries.
 */
const checkFeatureCatalog = ({ options, fail }: BuildContext) => {
  if (options.baseUrl !== docsRoute) fail(`is only for the docs at ${docsRoute}`);
  for (const { name, icon } of featureCatalog.entries) {
    if (!isIcon(icon))
      fail(`entry "${name}" has an icon that is not a brand or lucide-react icon: "${icon}"`);
  }
  const names = new Set(featureCatalog.entries.map(({ name }) => name));
  for (const industry of featureCatalog.industries) {
    for (const name of industry.features) {
      if (!names.has(name)) fail(`industry "${industry.value}" lists an unknown entry "${name}"`);
    }
  }
  for (const name of nodeKits) {
    if (!names.has(name)) fail(`node kit "${name}" is not a catalog entry`);
  }
  for (const highlight of featureCatalog.highlights) {
    if (typeof highlight === 'string' && !names.has(highlight)) {
      fail(`highlight "${highlight}" is not a catalog entry`);
    }
    if (typeof highlight !== 'string' && !isIcon(highlight.icon)) {
      fail(`highlight "${highlight.name}" has an icon that is not a brand or lucide-react icon`);
    }
  }
};

/**
 * A highlight is an entry by name, or its own card for a product the catalog lists in parts, such
 * as Conversion with one entry per format.
 */
const highlightCard = (highlight: (typeof featureCatalog.highlights)[number]): FeatureCardData =>
  typeof highlight === 'string'
    ? (featureCatalog.entries.find((entry) => entry.name === highlight) as FeatureEntry)
    : highlight;

/** An entry without a status label is stable. */
const stable = { value: 'stable', label: 'Stable' };

/** The status of an entry: its label after the plan label. */
const featureStatus = (entry: FeatureEntry) => {
  const label = entry.tags[1];
  return label ? { value: label.toLowerCase(), label } : stable;
};

/** Schema types developers filter by. Other entries have no type. */
const featureTypes = [
  { value: 'node', label: 'Node' },
  { value: 'mark', label: 'Mark' },
];

/** Kits that only bring nodes, so they count as nodes although their page is under `functionality`. */
const nodeKits = new Set(['List kit', 'Table kit']);

/**
 * The types of an entry: `node` or `mark` for an extension page under `nodes` or `marks`, `node`
 * for a kit of nodes, none for everything else.
 */
const featureType = (entry: FeatureEntry) => {
  if (nodeKits.has(entry.name)) return ['node'];
  const type = entry.url.match(/\/editor\/extensions\/(node|mark)s\//)?.[1];
  return type ? [type] : [];
};

/** The dropdown filters of the catalog: plan, status, industry and type. */
const featureFacets = () => {
  const statuses = new Map(
    [stable, ...featureCatalog.entries.map(featureStatus)].map((status) => [status.value, status]),
  );
  return [
    { param: 'plan', label: 'Plan', options: featureCatalog.plans },
    { param: 'status', label: 'Status', options: [...statuses.values()] },
    {
      param: 'industry',
      label: 'Industry',
      options: featureCatalog.industries.map(({ value, label }) => ({ value, label })),
    },
    { param: 'type', label: 'Type', options: featureTypes },
  ];
};

/** The facet values of one entry, for `CardFilter.Item`. */
const entryFacets = (entry: FeatureEntry) => ({
  plan: [entry.plan],
  status: [featureStatus(entry).value],
  industry: featureCatalog.industries
    .filter(({ features }) => features.includes(entry.name))
    .map(({ value }) => value),
  type: featureType(entry),
});

const featureCard = (entry: FeatureCardData) =>
  cardMdx(
    { href: entry.url, icon: entry.icon, title: entry.name, tags: entry.tags },
    entry.description,
  );

const featureIcons = (entries: FeatureCardData[]) =>
  [...new Set(entries.map(({ icon }) => icon))].sort();

/**
 * Grid of the full catalog: 1 column on phones, 2 on tablets, 3 on desktops. Sizes are read from
 * the page panel (`#nd-page-panel` is a container). Cards drop their own full-width rule, which
 * reads the narrower `Cards` container and would keep tablets at 1 column.
 */
const featureCatalogGrid = 'grid-cols-1 @md:grid-cols-2 @4xl:grid-cols-3 [&_[data-card]]:col-auto';

/**
 * The highlights: an `h2` and the cards Tiptap shows first. They repeat cards of the full list, so
 * they hide while the reader filters or searches.
 */
const featureHighlights = () => [
  '<CardFilter.Unfiltered>',
  '',
  '## Highlights [#highlights]',
  '',
  `<Cards className="${featureCatalogGrid}">`,
  ...featureCatalog.highlights.map(highlightCard).flatMap(featureCard),
  '</Cards>',
  '</CardFilter.Unfiltered>',
];

/**
 * Every entry of `feature-catalog.json`: a `CardFilter` with search and dropdowns for plan, status
 * and industry. First the highlights, then one group per catalog group with an `h2`.
 */
const featureCatalogAll: Catalog = {
  tag: 'FeatureCatalog',
  props: [],
  build: (_props, context) => {
    checkFeatureCatalog(context);
    const lines = [
      `<CardFilter facets={${JSON.stringify(featureFacets())}} search empty="No features match your filters.">`,
      ...featureHighlights(),
    ];
    for (const group of featureCatalog.groups) {
      lines.push(
        '<CardFilter.Group>',
        '',
        `## ${escapeText(group.title)} [#${group.id}]`,
        '',
        `<Cards className="${featureCatalogGrid}">`,
      );
      for (const entry of featureCatalog.entries.filter((item) => item.group === group.id)) {
        lines.push(
          `<CardFilter.Item facets={${JSON.stringify(entryFacets(entry))}}>`,
          ...featureCard(entry),
          '</CardFilter.Item>',
        );
      }
      lines.push('</Cards>', '</CardFilter.Group>');
    }
    lines.push('</CardFilter>');
    const cards = [...featureCatalog.entries, ...featureCatalog.highlights.map(highlightCard)];
    return { mdx: lines.join('\n'), icons: featureIcons(cards) };
  },
};

/** The entries of the catalog group `id` as `Cards`, without a filter. */
const featureCatalogGroup: Catalog = {
  tag: 'CatalogGroup',
  props: ['id'],
  build: ({ id }, context) => {
    checkFeatureCatalog(context);
    if (!featureCatalog.groups.some((group) => group.id === id)) {
      context.fail(`has an unknown id "${id}"`);
    }
    const entries = featureCatalog.entries.filter((entry) => entry.group === id);
    const mdx = ['<Cards>', ...entries.flatMap(featureCard), '</Cards>'].join('\n');
    return { mdx, icons: featureIcons(entries) };
  },
};

const catalogs = new Map(
  [
    cardCatalog(extensions),
    cardCatalog(uiComponents),
    incidents,
    featureCatalogAll,
    featureCatalogGroup,
  ].map((catalog) => [catalog.tag, catalog]),
);

/** Removes source positions, so the node is not output in the processed Markdown. */
const stripPositions = (node: Node) => {
  delete node.position;
  node.children?.forEach(stripPositions);
};

const parser = remark().use(remarkMdx);

/**
 * Remark plugin. Replaces each top-level catalog tag with a card list:
 * - `<Extensions path="…" />`, `<UIComponents path="…" />` and `<Incidents path="…" />`: a
 *   filterable list of the pages under `path`, read from their `extension`, `component` or
 *   `incident` frontmatter. `path` is relative to `options.dir`.
 * - `<FeatureCatalog />` and `<CatalogGroup id="…" />`: all features or one group of
 *   `feature-catalog.json`. Only in the latest docs.
 * Throws an error that names the page on wrong props, a `path` that does not exist, a listed page
 * with incomplete data, an unknown group or an icon that is neither a brand icon nor a
 * `lucide-react` icon. Imports brand icons from `@/components/brand-icons` and the other icons from
 * `lucide-react`.
 */
export function remarkCatalogs(options: RemarkCatalogsOptions) {
  return (tree: Node, file: File) => {
    const imports = new Set<string>();
    tree.children = (tree.children ?? []).flatMap((node) => {
      const catalog = node.type === 'mdxJsxFlowElement' && catalogs.get(node.name ?? '');
      if (!catalog) return [node];
      const fail = (message: string): never => {
        throw new Error(`${file.path}: <${catalog.tag}> ${message}`);
      };
      const attributes = node.attributes ?? [];
      const props = Object.fromEntries(
        attributes.map((attribute) => [attribute.name, attribute.value]),
      );
      if (
        attributes.length !== catalog.props.length ||
        catalog.props.some((name) => typeof props[name] !== 'string')
      ) {
        fail(
          catalog.props.length === 0
            ? 'must have no props'
            : `must have exactly these string props: ${catalog.props.map((name) => `"${name}"`).join(', ')}`,
        );
      }
      const { mdx, icons } = catalog.build(props as Record<string, string>, {
        options,
        addDependency: (dependency) => file.data._compiler?.addDependency(dependency),
        fail,
      });
      for (const icon of icons) imports.add(icon);
      const children = (parser.parse(mdx) as unknown as Node).children ?? [];
      // Adds the list to the processed Markdown, in place of the tag.
      type Embed = Parameters<typeof embedSource>;
      embedSource(file as Embed[0], node as Embed[1], mdx, children as Embed[3]);
      return children;
    });

    const names = [...imports].sort();
    const statements = [
      [names.filter(isBrandIcon), brandIconsModule],
      [names.filter((name) => !isBrandIcon(name)), 'lucide-react'],
    ]
      .filter(([list]) => list.length > 0)
      .map(([list, module]) => `import { ${(list as string[]).join(', ')} } from '${module}'`);
    if (statements.length > 0) {
      const esm = parser.parse(statements.join('\n')) as unknown as Node;
      stripPositions(esm);
      tree.children.unshift(...(esm.children ?? []));
    }
  };
}
