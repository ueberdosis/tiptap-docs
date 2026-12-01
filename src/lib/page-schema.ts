import { pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';
import { descriptionIssue, descriptionText } from './page-description.ts';

/** Tag types a page may list in its `tags` frontmatter. */
export const pageTagTypes = [
  'image',
  'pro',
  'beginStart',
  'start',
  'addon',
  'mit',
  'team',
  'business',
  'ai',
  'collaboration',
  'documents',
  'editor',
  'new',
  'beta',
  'alpha',
  'experiment',
  'restricted',
  'paid',
  'deprecated',
  'version',
  'starter',
  'security',
] as const;

/**
 * Frontmatter of a docs page, for latest and v2. `title` is optional. `description` may hold
 * inline Markdown: links, inline code and bold.
 */
export const docsPageSchema = pageSchema.extend({
  title: z.string().optional(),
  // Trimmed before the check, so the check sees the same Markdown the page renders
  description: z
    .string()
    .trim()
    .optional()
    .superRefine((value, context) => {
      const issue = value === undefined ? undefined : descriptionIssue(value);
      if (issue) context.addIssue({ code: 'custom', message: issue });
    }),
  category: z.string().optional(),
  meta: z
    .looseObject({
      title: z.string().optional(),
      description: z.string().nullable().optional(),
      category: z.string().optional(),
    })
    .optional(),
  tags: z
    .array(
      z.looseObject({
        type: z.enum(pageTagTypes),
        label: z.string().optional(),
        tooltip: z.string().optional(),
        src: z.string().optional(),
        url: z.string().optional(),
        since: z.string().optional(),
      }),
    )
    .optional(),
  sidebars: z
    .looseObject({
      hidePrimary: z.union([z.boolean(), z.record(z.string(), z.unknown())]).optional(),
      hideSecondary: z.union([z.boolean(), z.record(z.string(), z.unknown())]).optional(),
    })
    .optional(),
  extension: z
    .looseObject({
      name: z.string(),
      description: z.string(),
      link: z.string().nullable().optional(),
      type: z.string(),
      icon: z.string().nullable().optional(),
    })
    .optional(),
  component: z
    .looseObject({ name: z.string(), description: z.string(), type: z.string() })
    .optional(),
  incident: z
    .looseObject({
      product: z.string(),
      date: z.string(),
      status: z.string(),
      severity: z.string(),
    })
    .optional(),
});

/**
 * `docsPageSchema` as Fumadocs reads it. `description` becomes plain text, so search, meta tags,
 * `llms.txt` and the MCP server never see Markdown. `descriptionMarkdown` keeps the Markdown for
 * the line under the page title.
 */
export const docsPageData = docsPageSchema.transform(({ description, ...data }) => {
  // An empty description counts as missing, as in `pageMetaDescription`.
  const markdown = description || undefined;
  return {
    ...data,
    description: markdown && descriptionText(markdown),
    descriptionMarkdown: markdown,
  };
});

/** One entry of the `tags` frontmatter. */
export type PageTag = NonNullable<z.infer<typeof docsPageSchema>['tags']>[number];
