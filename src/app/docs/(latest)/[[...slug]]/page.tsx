import type { Metadata } from 'next';
import { DocsPageContent, getDocsMetadata } from '@/components/docs-page';
import { source } from '@/lib/source';

export default async function Page(props: PageProps<'/docs/[[...slug]]'>) {
  const { slug } = await props.params;
  return <DocsPageContent source={source} version="latest" contentDir="content/docs" slug={slug} />;
}

/** Renders pages on first request and caches them until the next deploy. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<'/docs/[[...slug]]'>): Promise<Metadata> {
  return getDocsMetadata(source, 'latest', (await props.params).slug);
}
