import type { Metadata } from 'next';
import { DocsPageContent, getDocsMetadata } from '@/components/docs-page';
import { v2Source } from '@/lib/source';

export default async function Page(props: PageProps<'/docs/v2/[[...slug]]'>) {
  const { slug } = await props.params;
  return <DocsPageContent source={v2Source} version="v2" contentDir="content/v2" slug={slug} />;
}

/** Renders pages on first request and caches them until the next deploy. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(
  props: PageProps<'/docs/v2/[[...slug]]'>,
): Promise<Metadata> {
  return getDocsMetadata(v2Source, 'v2', (await props.params).slug);
}
