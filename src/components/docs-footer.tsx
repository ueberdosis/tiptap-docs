'use client';
import Link from 'fumadocs-core/link';
import { type FooterProps, PageFooter } from 'fumadocs-ui/layouts/spacious/page';
import { docsRoute } from '@/lib/shared';

/** Links shown on every page. All point to latest pages, also on v2 and v4. */
const links = [
  { label: 'Hocuspocus', url: `${docsRoute}/hocuspocus/getting-started/overview` },
  { label: 'Legal notice', url: 'https://tiptap.dev/legal-notice' },
  { label: 'Privacy Policy', url: 'https://tiptap.dev/privacy-policy' },
  { label: 'Terms of Service', url: 'https://tiptap.dev/terms-of-service' },
  { label: 'Contributing', url: `${docsRoute}/resources/contributing` },
  { label: 'Changelog', url: `${docsRoute}/resources/changelog` },
];

/** Page footer: Fumadocs' previous and next links, then site links and the copyright line. */
export function DocsFooter(props: FooterProps) {
  return (
    <>
      <PageFooter {...props} />
      <footer className="mt-8 flex flex-col gap-2 border-t pt-6 text-xs text-fd-muted-foreground">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {links.map((link) => (
            <li key={link.url}>
              <Link href={link.url} className="transition-colors hover:text-fd-foreground">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <p>Copyright © {new Date().getFullYear()} Tiptap</p>
      </footer>
    </>
  );
}
