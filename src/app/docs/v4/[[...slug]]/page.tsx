import type { Metadata } from 'next';
import { DocsPageContent, getDocsMetadata } from '@/components/docs-page';
import { v4Source } from '@/lib/source';

export default async function Page(props: PageProps<'/docs/v4/[[...slug]]'>) {
  const { slug } = await props.params;
  return <DocsPageContent source={v4Source} version="v4" contentDir="content/v4" slug={slug} />;
}

/** Renders pages on first request and caches them until the next deploy. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(
  props: PageProps<'/docs/v4/[[...slug]]'>,
): Promise<Metadata> {
  return getDocsMetadata(v4Source, 'v4', (await props.params).slug);
}
