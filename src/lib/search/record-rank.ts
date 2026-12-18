import { normalizeSearchText } from './areas.ts';

/**
 * Score multipliers per record type. The `exact` ones apply on top, when the record says the same
 * as the whole query. A keyword outweighs a title, so it decides between pages of the same level.
 */
export const rankingWeights = {
  title: 3,
  heading: 1.5,
  keyword: 3,
  exactTitle: 4,
  exactHeading: 2,
  exactKeyword: 5,
} as const;

/** A search record, as far as the ranking needs it. */
export type SearchRecord = { type: string; content: string; page_id: string; url: string };

/** The title and the `keywords` frontmatter of each page that has keywords, by page URL. */
export type PageKeywords = ReadonlyMap<string, { title: string; keywords: ReadonlySet<string> }>;

/** `level` goes before the score. `weight` multiplies the score. A level of -1 goes after every other. */
export type RecordRank = { level: number; weight: number };

/** Words that say what a page documents, at the end of titles such as "Table extension". */
const typeWords = new Set(['extension', 'command', 'node', 'mark', 'utility']);

/** The words of `value`, lowercase, without punctuation. */
function wordsOf(value: string): string[] {
  return normalizeSearchText(value.replace(/[^\p{L}\p{N}]+/gu, ' '))
    .split(' ')
    .filter(Boolean);
}

/** `words` without type words at the end: "Table extension" → "table". Keeps the first word. */
function withoutTypeWords(words: string[]): string[] {
  let end = words.length;
  while (end > 1 && typeWords.has(words[end - 1])) end--;
  return words.slice(0, end);
}

/** True for the pages of a previous version of a feature's docs, such as `/docs/pages/previous/…`. */
function isPreviousVersion(record: SearchRecord): boolean {
  return record.page_id.includes('/previous/');
}

/** True when `record` is one of its page's keywords. */
export function isKeywordRecord(record: SearchRecord, pages: PageKeywords): boolean {
  return (
    record.type === 'text' && (pages.get(record.page_id)?.keywords.has(record.content) ?? false)
  );
}

/**
 * Ranks the records of one search.
 *
 * - Exact: the same words as the query in any order, or for titles, headings and keywords the same
 *   letters, such as "setContent" for `set content`. Titles and headings also match without their
 *   type word, such as "FontSize extension" for `font size`. The query keeps its type words, or
 *   `delete node` would not find "deleteNode command".
 * - Level 2 is an exact title, level 1 an exact keyword, level 0 the rest. An exact keyword whose
 *   words are all in its page's title is level 2 too, such as `install` on "Install the Editor".
 * - A keyword only gets its weight when the query has all its words. Otherwise `form` would find
 *   the page with the keyword "form fields" first.
 * - A page of a previous version goes after every other page, even a weaker match, so the new docs
 *   answer first and the old ones stay findable.
 */
export function createRecordRanker(query: string, pages: PageKeywords) {
  const queryWords = wordsOf(query);
  const queryWordSet = new Set(queryWords);
  const sortedQuery = [...queryWords].sort().join(' ');
  const joinedQuery = queryWords.join('');

  const rankCurrent = (record: SearchRecord): RecordRank => {
    const isKeyword = isKeywordRecord(record, pages);
    const words = wordsOf(record.content);
    const isTitle = record.type === 'page' || record.type === 'heading';
    const exact =
      queryWords.length > 0 &&
      ([...words].sort().join(' ') === sortedQuery ||
        ((isTitle || isKeyword) && words.join('') === joinedQuery) ||
        (isTitle && withoutTypeWords(words).join('') === joinedQuery));

    if (isKeyword) {
      if (!exact) {
        const inQuery = words.every((word) => queryWordSet.has(word));
        return { level: 0, weight: inQuery ? rankingWeights.keyword : 1 };
      }
      const title = new Set(wordsOf(pages.get(record.page_id)?.title ?? ''));
      return {
        level: words.every((word) => title.has(word)) ? 2 : 1,
        weight: rankingWeights.keyword * rankingWeights.exactKeyword,
      };
    }
    if (record.type === 'page')
      return exact
        ? { level: 2, weight: rankingWeights.title * rankingWeights.exactTitle }
        : { level: 0, weight: rankingWeights.title };
    if (record.type === 'heading')
      return {
        level: 0,
        weight: rankingWeights.heading * (exact ? rankingWeights.exactHeading : 1),
      };
    return { level: 0, weight: 1 };
  };
  return (record: SearchRecord): RecordRank => {
    const rank = rankCurrent(record);
    return isPreviousVersion(record) ? { level: -1, weight: rank.weight } : rank;
  };
}
