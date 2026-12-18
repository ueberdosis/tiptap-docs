import { CodeDemo, type CodeDemoProps } from '@/components/code-demo';
import { TocSpan } from '@/components/toc-span';

type HeaderDemoProps = CodeDemoProps & {
  /**
   * Set by `remarkIntro` when the demo moves into the page header. The demo then draws the line
   * under the header, as wide as the demo and the table of contents together, and drops its outer
   * margins so the padding sets the gaps.
   */
  inHeader?: boolean;
};

/**
 * The live demo at the top of a page. Takes the table of contents' column too, while the table of
 * contents shows, and places the table of contents below itself. Same props as `CodeDemo`.
 *
 * Use once per page, at the top of the page body, right after the intro.
 */
export function HeaderDemo({ inHeader, ...props }: HeaderDemoProps) {
  return (
    <TocSpan
      className={
        inHeader ? 'border-b pb-8 mb-10 [&>:first-child]:mt-0 [&>:last-child]:mb-0' : undefined
      }
    >
      <CodeDemo {...props} />
    </TocSpan>
  );
}
