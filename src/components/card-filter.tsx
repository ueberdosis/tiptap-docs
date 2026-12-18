import {
  CardFilterGroup,
  CardFilterItem,
  type CardFilterProps,
  CardFilterRoot,
  CardFilterUnfiltered,
} from '@/components/card-filter-client';

/**
 * Filter for a `Cards` grid: `<CardFilter filters>` with `<CardFilter.Item filter>` around each
 * card, and optional `<CardFilter.Group>` around parts that hide when they have no visible item.
 * `<CardFilter.Unfiltered>` holds content that shows only while nothing is filtered.
 * Defined outside the client module, so server code can read the parts.
 */
export function CardFilter(props: CardFilterProps) {
  return <CardFilterRoot {...props} />;
}

CardFilter.Item = CardFilterItem;
CardFilter.Group = CardFilterGroup;
CardFilter.Unfiltered = CardFilterUnfiltered;
