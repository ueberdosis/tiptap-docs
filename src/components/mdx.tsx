import { Accordion, Accordions } from 'fumadocs-ui/components/accordion';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import { CardFilter } from '@/components/card-filter';
import { CatalogCard } from '@/components/catalog-card';
import { CodeDemo } from '@/components/code-demo';
import { DemoViewer } from '@/components/demo-viewer/demo-viewer';
import { EnterpriseCard } from '@/components/enterprise-card';
import { FeatureCard } from '@/components/feature-card';
import { HeaderDemo } from '@/components/header-demo';
import { IncidentCard } from '@/components/incident-card';
import { OpenAPIPage } from '@/components/openapi-page';

/** The page header shows the intro under the title (`remarkIntro`), so the body skips it. */
const Intro = () => null;

/** The page header shows a `HeaderDemo` right after the intro (`remarkIntro`), so the body skips it. */
const HeaderDemoInHeader = () => null;

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    Accordions,
    Accordion,
    CardFilter,
    CatalogCard,
    CodeDemo,
    DemoViewer,
    EnterpriseCard,
    FeatureCard,
    HeaderDemo,
    HeaderDemoInHeader,
    IncidentCard,
    Intro,
    OpenAPIPage,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
