'use client';
import { Menu } from '@base-ui/react/menu';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export type FilterSelectOption = { value: string; label: string };

export type FilterSelectProps = {
  /** Name of the filter, shown on the trigger, for example "Plan". */
  label: string;
  options: FilterSelectOption[];
  /** Selected option values. Empty for none. */
  values: string[];
  onChange: (values: string[]) => void;
};

const item =
  'flex min-h-8 cursor-default items-center gap-2 rounded-lg px-2.5 py-1.5 outline-none data-highlighted:bg-fd-accent data-highlighted:text-fd-accent-foreground';

/**
 * Dropdown with a checkbox per option, for filters where readers pick several values. The menu
 * stays open while they pick. The trigger names the filter and what is selected.
 */
export function FilterSelect({ label, options, values, onChange }: FilterSelectProps) {
  const selected = options.filter((option) => values.includes(option.value));
  const summary =
    selected.length === 0
      ? null
      : selected.length === 1
        ? selected[0].label
        : `${selected.length} selected`;
  // Phones show only the number, so the three dropdowns fit in one row.
  const shortSummary = selected.length > 1 ? String(selected.length) : summary;

  const toggle = (value: string, checked: boolean) =>
    onChange(checked ? [...values, value] : values.filter((current) => current !== value));

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={summary ? `${label}: ${summary}` : label}
        className={cn(
          'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-fd-ring motion-reduce:transition-none',
          summary
            ? 'border-fd-primary/30 bg-fd-primary/10 text-fd-primary'
            : 'bg-fd-secondary/50 text-fd-foreground hover:bg-fd-accent data-popup-open:bg-fd-accent',
        )}
      >
        <span className={summary ? 'font-medium' : undefined}>{label}</span>
        {summary && (
          <>
            <span className="max-w-20 truncate sm:hidden">{shortSummary}</span>
            <span className="max-w-36 truncate max-sm:hidden">{summary}</span>
          </>
        )}
        <ChevronDownIcon className="size-3.5 text-fd-muted-foreground" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="start" sideOffset={6} className="z-50">
          <Menu.Popup className="flex max-h-(--available-height) min-w-48 flex-col overflow-y-auto rounded-xl border bg-fd-popover p-1 text-sm text-fd-popover-foreground shadow-lg outline-none origin-(--transform-origin) transition-[opacity,scale] duration-150 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none">
            {options.map((option) => (
              <Menu.CheckboxItem
                key={option.value}
                checked={values.includes(option.value)}
                onCheckedChange={(checked) => toggle(option.value, checked)}
                closeOnClick={false}
                className={cn(item, 'group')}
              >
                <span
                  aria-hidden
                  className="grid size-4 shrink-0 place-items-center rounded border group-data-checked:border-fd-primary group-data-checked:bg-fd-primary group-data-checked:text-fd-primary-foreground"
                >
                  <Menu.CheckboxItemIndicator>
                    <CheckIcon className="size-3" />
                  </Menu.CheckboxItemIndicator>
                </span>
                {option.label}
              </Menu.CheckboxItem>
            ))}
            {values.length > 0 && (
              <>
                <Menu.Separator className="my-1 h-px bg-fd-border" />
                <Menu.Item
                  onClick={() => onChange([])}
                  className={cn(item, 'text-fd-muted-foreground')}
                >
                  Clear {label.toLowerCase()}
                </Menu.Item>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
