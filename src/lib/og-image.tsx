import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { notFound } from 'next/navigation';
import { ImageResponse } from 'next/og';
import { appName, ogImageSize } from './shared';
import type { DocsSource } from './source';

/** Route handler and static params of the Open Graph images for one docs version. */
export function createImageRoute(source: DocsSource) {
  return {
    async GET(_req: Request, { params }: { params: Promise<{ slug: string[] }> }) {
      const { slug } = await params;
      const page = source.getPage(slug.slice(0, -1));
      if (!page) notFound();

      const { title, meta, category } = page.data;
      const label = meta?.category || category;
      const [wordmark, interBold, interSemiBold] = await Promise.all([
        readFile(join(process.cwd(), 'src/assets/tiptap-docs-wordmark.svg'), 'base64'),
        readFile(join(process.cwd(), 'src/assets/fonts/Inter-Bold.otf')),
        readFile(join(process.cwd(), 'src/assets/fonts/Inter-SemiBold.otf')),
      ]);

      return new ImageResponse(
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            width: '100%',
            height: '100%',
            padding: 50,
            backgroundColor: 'white',
            color: 'black',
            fontFamily: 'Inter',
          }}
        >
          {/* biome-ignore lint/performance/noImgElement: ImageResponse renders this embedded image. */}
          <img
            src={`data:image/svg+xml;base64,${wordmark}`}
            alt={appName}
            width={360}
            height={60}
          />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {label ? (
              <div
                style={{
                  color: 'rgb(152, 16, 250)',
                  fontSize: 50,
                  fontWeight: 600,
                  lineHeight: 1,
                  marginBottom: 16,
                }}
              >
                {label}
              </div>
            ) : null}
            <div
              style={{
                display: '-webkit-box',
                WebkitLineClamp: 3,
                WebkitBoxOrient: 'vertical',
                textOverflow: 'ellipsis',
                overflow: 'hidden',
                fontSize: 90,
                fontWeight: 700,
                lineHeight: 1.06,
              }}
            >
              {title || appName}
            </div>
          </div>
        </div>,
        {
          ...ogImageSize,
          fonts: [
            { name: 'Inter', data: interBold, style: 'normal', weight: 700 },
            { name: 'Inter', data: interSemiBold, style: 'normal', weight: 600 },
          ],
        },
      );
    },
    /** Renders images on first request and caches them until the next deploy. */
    generateStaticParams() {
      return [];
    },
  };
}
