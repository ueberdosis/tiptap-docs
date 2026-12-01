import { buttonVariants } from 'fumadocs-ui/components/ui/button';
import { DocsPage } from 'fumadocs-ui/layouts/spacious/page';
import { ArrowRightIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DocsLayout } from '@/components/ai/layout';
import { isAIChatEnabled } from '@/lib/ai-chat';
import { cn } from '@/lib/cn';
import { baseOptions } from '@/lib/layout.shared';
import { getSidebarTabs } from '@/lib/navigation';
import { docsRoute } from '@/lib/shared';
import { getSharedPagePaths } from '@/lib/source';

export const metadata: Metadata = {
  title: 'Not found | Tiptap Documentation',
};

export default function NotFound() {
  return (
    <DocsLayout
      sidebarTabs={getSidebarTabs('latest')}
      version="latest"
      sharedPaths={getSharedPagePaths()}
      aiChatEnabled={isAIChatEnabled()}
      {...baseOptions(docsRoute)}
    >
      <DocsPage
        tableOfContent={{ enabled: false }}
        breadcrumb={{ enabled: false }}
        footer={{ enabled: false }}
      >
        <div className="flex min-h-[50vh] flex-col justify-center">
          <p className="mb-3 text-sm font-semibold text-fd-primary">404</p>
          <h1 className="text-3xl font-bold leading-none lg:text-5xl">Phew, you found it.</h1>
          <p className="mt-8 text-fd-muted-foreground lg:text-lg">
            You came here, looking for something, and all you get is our 404 page. The page you are
            looking for is no longer here. Maybe it was never here in the first place. In any case,
            we are sorry you were sent on this wild 🪿 goose chase.
          </p>
          <Link
            href={docsRoute}
            className={cn(buttonVariants({ variant: 'primary' }), 'mt-8 gap-1.5 self-start px-3')}
          >
            Back to overview
            <ArrowRightIcon className="size-4" />
          </Link>
        </div>
      </DocsPage>
    </DocsLayout>
  );
}
