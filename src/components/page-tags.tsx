'use client';

import type { ReactElement } from 'react';
import { Tip } from '@/components/tip';
import { cn } from '@/lib/cn';
import type { PageTag } from '@/lib/page-schema';
import {
  type TagLabel as Label,
  severityLabel,
  type TagLook,
  tagLabel,
} from '@/lib/page-tag-labels';

const label = 'rounded-md border px-1.5 py-0.5 text-xs font-medium';

const looks: Record<TagLook, string> = {
  neutral: 'bg-fd-secondary text-fd-secondary-foreground',
  primary: 'border-fd-primary/30 bg-fd-primary/10 text-fd-primary',
  warning: 'border-fd-warning/30 bg-fd-warning/10 text-fd-warning',
};

function TagLabel({ text, look, tooltip, href }: Label) {
  const className = cn(
    label,
    looks[look],
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fd-ring',
  );
  const trigger = href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(className, 'hover:underline')}
    >
      {text}
    </a>
  ) : (
    <span tabIndex={tooltip ? 0 : undefined} className={className}>
      {text}
    </span>
  );
  return <Tip text={tooltip} trigger={trigger} />;
}

/**
 * A small quiet label after a sidebar entry's title, for example "Paid". Hidden in the page
 * panel, where breadcrumbs and previous/next links reuse the entry's name.
 */
export function SidebarLabel({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-md border px-1 text-[0.6875rem]/4 font-normal text-fd-muted-foreground/90 dark:in-[#nd-sidebar]:text-fd-muted-foreground/80 in-[a[data-active=true]]:border-fd-primary/30 in-[a[data-active=true]]:text-fd-primary! in-[#nd-page-panel]:hidden">
      {children}
    </span>
  );
}

export type PageTagsProps = {
  tags?: PageTag[];
  /** Incident severity. `high` and `critical` show a label first. */
  severity?: string;
  version: 'latest' | 'v2';
  /** Adds the template note to the default Start and Team plan tooltips on latest. */
  isTemplate?: boolean;
};

/** The row of page labels below the page description. Renders nothing without labels. */
export function PageTags({ tags = [], severity, version, isTemplate = false }: PageTagsProps) {
  const items: ReactElement[] = [];
  const severityProps = severityLabel(severity);
  if (severityProps) items.push(<TagLabel key="severity" {...severityProps} />);
  tags.forEach((tag, index) => {
    const key = `${tag.type}-${index}`;
    if (tag.type === 'image') {
      items.push(
        <a key={key} href={tag.url} target="_blank" rel="noopener noreferrer">
          {/* biome-ignore lint/performance/noImgElement: external badge image of unknown size */}
          <img src={tag.src} alt={tag.label} />
        </a>,
      );
      return;
    }
    const tagLabelProps = tagLabel(tag, version, isTemplate);
    if (tagLabelProps) items.push(<TagLabel key={key} {...tagLabelProps} />);
  });
  if (items.length === 0) return null;
  return <div className="not-prose flex flex-wrap items-center gap-1">{items}</div>;
}
