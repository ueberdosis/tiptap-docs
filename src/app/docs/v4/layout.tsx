import type { Metadata } from 'next';
import { DocsLayout } from '@/components/ai/layout';
import { isAIChatEnabled } from '@/lib/ai-chat';
import { baseOptions } from '@/lib/layout.shared';
import { getSidebarTabs } from '@/lib/navigation';
import { appName, docsV4Route, isProductionSite, legacyRobots, previewRobots } from '@/lib/shared';
import { getVersionPagePaths } from '@/lib/source';
import { versionTitle } from '@/lib/versions';

export const metadata: Metadata = {
  title: { template: versionTitle('%s', 'v4'), default: versionTitle(appName, 'v4') },
  robots: isProductionSite ? legacyRobots : previewRobots,
};

export default function Layout({ children }: LayoutProps<'/docs/v4'>) {
  return (
    <DocsLayout
      sidebarTabs={getSidebarTabs('v4')}
      version="v4"
      pagePaths={getVersionPagePaths()}
      aiChatEnabled={isAIChatEnabled()}
      {...baseOptions(docsV4Route)}
    >
      {children}
    </DocsLayout>
  );
}
