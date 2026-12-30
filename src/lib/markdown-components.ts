import { asMarkdown, md } from 'fumadocs-core/server';
import type { MDXComponents } from 'mdx/types';
import type { ReactNode } from 'react';
import type { OpenAPIPageProps } from '@/components/openapi-page';
import { getDemoBaseUrl } from '@/lib/demo-base-urls';
import { getOpenAPIDocument } from '@/lib/openapi';
import type { VersionName } from '@/lib/versions';

type Children = { children?: ReactNode };

/** Renders `node` to Markdown on one line. */
async function inline(node: ReactNode) {
  return (await md`${node}`).trim().replace(/\s*\n\s*/g, ' ');
}

/** One list line: `- [title](url): description`. Without `url`, the title is bold. */
async function listItem(title: ReactNode, url: string | undefined, description: ReactNode) {
  const name = await inline(title);
  const text = await inline(description);
  const link = url ? `[${name}](${url})` : `**${name}**`;
  return `- ${link}${text ? `: ${text}` : ''}\n`;
}

/** Renders the children only. */
function ChildrenOnly({ children }: Children) {
  asMarkdown();
  return md`${children}`;
}

/** Renders nothing. */
function Nothing() {
  asMarkdown();
  return '';
}

async function Callout({ title, type, children }: Children & { title?: ReactNode; type?: string }) {
  asMarkdown();
  const heading = title ?? (type ? type.charAt(0).toUpperCase() + type.slice(1) : undefined);
  const body = (await md`${children}`).trim();
  if (heading === undefined) return md.linePrefix('> ')`${body}`;
  return md.linePrefix('> ')`**${heading}**

${body}`;
}

function Accordion({ title, children }: Children & { title?: ReactNode }) {
  asMarkdown();
  return md`
**${title}**

${children}

`;
}

/** One tab with its name above, since Markdown shows all tabs below each other. */
function Tab({ value, children }: Children & { value?: string }) {
  asMarkdown();
  return md`
**${value}**

${children}

`;
}

/** A card list: list lines without blank lines between them. */
async function Cards({ children }: Children) {
  asMarkdown();
  const text = (await md`${children}`).trim().replace(/\n\s*\n(?=- )/g, '\n');
  return `\n${text}\n\n`;
}

function Card({ title, href, children }: Children & { title?: ReactNode; href?: string }) {
  asMarkdown();
  return listItem(title, href, children);
}

function FeatureCard({
  title,
  href,
  actions = [],
  children,
}: Children & { title?: ReactNode; href?: string; actions?: { href: string }[] }) {
  asMarkdown();
  return listItem(title, href ?? actions[0]?.href, children);
}

/** The endpoints as an OpenAPI file with nothing else in it. */
async function OpenAPIPage({ document, operations }: OpenAPIPageProps) {
  asMarkdown();
  const openapi = await getOpenAPIDocument(document, operations);
  return `\n\`\`\`json\n${JSON.stringify(openapi, null, 2)}\n\`\`\`\n\n`;
}

type CodeDemoProps = { src?: string; path?: string; isPro?: boolean; externalTitle?: string };

function CodeDemo({
  src,
  path = '',
  isPro,
  externalTitle,
  version,
}: CodeDemoProps & { version: VersionName }) {
  asMarkdown();
  const url = src || getDemoBaseUrl(version, isPro) + path;
  const last = url.split('?')[0].split('/').filter(Boolean).pop();
  const name = externalTitle || (last ? last.replace(/[-_]/g, ' ') : 'Open demo');
  return md.linePrefix('> ')`**Interactive demo:** [${name}](${url})`;
}

const codeDemos: Record<VersionName, (props: CodeDemoProps) => Promise<string>> = {
  latest: (props) => CodeDemo({ ...props, version: 'latest' }),
  v2: (props) => CodeDemo({ ...props, version: 'v2' }),
};

/**
 * Markdown forms of the components in the docs content, for `getText('processed')` of one docs
 * version. Reading a component that has no Markdown form throws an error that names it.
 */
export function getMarkdownComponents(version: VersionName): MDXComponents {
  const components: MDXComponents = {
    Accordion,
    Accordions: ChildrenOnly,
    ArrowRightIcon: Nothing,
    Callout,
    Card,
    Cards,
    CatalogCard: Card,
    CodeDemo: codeDemos[version],
    EnterpriseCard: Nothing,
    FeatureCard,
    HeaderDemo: codeDemos[version],
    HeaderDemoInHeader: codeDemos[version],
    IncidentCard: Card,
    // Content, so the Markdown keeps it as the first paragraph
    Intro: ChildrenOnly,
    OpenAPIPage,
    Step: ChildrenOnly,
    Steps: ChildrenOnly,
    Tab,
    Tabs: ChildrenOnly,
    // A layout wrapper around the header demo, which Markdown leaves out
    TocSpan: Nothing,
  };
  return new Proxy(components, {
    get(target, key) {
      if (typeof key === 'string' && /^[A-Z]/.test(key) && !Object.hasOwn(target, key)) {
        throw new Error(`<${key}> has no Markdown form`);
      }
      return Reflect.get(target, key);
    },
  });
}
