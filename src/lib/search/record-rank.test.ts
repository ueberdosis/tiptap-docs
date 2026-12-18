/**
 * Tests how search records are ranked.
 *
 *   node --test src/lib/search/record-rank.test.ts
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createRecordRanker, type PageKeywords, rankingWeights } from './record-rank.ts';

const pages: PageKeywords = new Map([
  ['/details', { title: 'Details extension', keywords: new Set(['accordion', 'form fields']) }],
  ['/find', { title: 'Find and replace', keywords: new Set(['search and replace']) }],
  ['/node', { title: 'Create a node', keywords: new Set(['custom node']) }],
  ['/install', { title: 'Install the Editor', keywords: new Set(['install']) }],
]);

const record = (type: string, content: string, page = '/other') => ({
  type,
  content,
  page_id: page,
  url: page,
});
const rank = (query: string, ...args: Parameters<typeof record>) =>
  createRecordRanker(query, pages)(record(...args));

const exactTitle = { level: 2, weight: rankingWeights.title * rankingWeights.exactTitle };

describe('titles', () => {
  test('a type word at the end does not count', () => {
    assert.deepEqual(rank('table', 'page', 'Table extension'), exactTitle);
  });

  test('a joined name matches its separate words', () => {
    assert.deepEqual(rank('font size', 'page', 'FontSize extension'), exactTitle);
    assert.deepEqual(rank('set content', 'page', 'setContent command'), exactTitle);
  });

  test('a type word in the query counts', () => {
    assert.deepEqual(rank('delete node', 'page', 'deleteNode command'), exactTitle);
    assert.deepEqual(rank('set mark', 'page', 'setMark command'), exactTitle);
    assert.equal(rank('link command', 'page', 'Link extension').level, 0);
  });

  test('a title that is only a type word stays', () => {
    assert.deepEqual(rank('extension', 'page', 'Extension'), exactTitle);
    assert.equal(rank('extension', 'page', 'Table extension').level, 0);
  });

  test('more words than the query are not exact', () => {
    assert.equal(rank('table', 'page', 'Table of contents').level, 0);
  });
});

describe('keywords', () => {
  test('an exact title stays above a page that only lists the word', () => {
    const title = rank('search and replace', 'page', 'Search and replace');
    const keyword = rank('search and replace', 'text', 'search and replace', '/find');
    assert.equal(title.level, 2);
    assert.equal(keyword.level, 1);
  });

  test('a keyword from the own title counts like an exact title', () => {
    assert.equal(rank('install', 'text', 'install', '/install').level, 2);
  });

  test('a keyword in a longer query gets its weight', () => {
    assert.deepEqual(rank('accordion react', 'text', 'accordion', '/details'), {
      level: 0,
      weight: rankingWeights.keyword,
    });
  });

  test('a keyword keeps its type word', () => {
    assert.equal(rank('custom node', 'text', 'custom node', '/node').level, 1);
    assert.equal(rank('custom mark', 'text', 'custom node', '/node').level, 0);
    assert.equal(rank('custom', 'text', 'custom node', '/node').level, 0);
  });

  test('a part of a keyword counts like normal text', () => {
    assert.deepEqual(rank('form', 'text', 'form fields', '/details'), { level: 0, weight: 1 });
  });

  test('the same text on another page is no keyword', () => {
    assert.deepEqual(rank('accordion', 'text', 'accordion'), { level: 0, weight: 1 });
  });
});

test('an empty query matches nothing exactly', () => {
  assert.equal(rank(' ', 'page', '—').level, 0);
});

describe('previous versions', () => {
  test('an exact title of a previous version goes after every other record', () => {
    assert.deepEqual(rank('zoom', 'page', 'Zoom', '/docs/pages/previous/core-concepts/zoom'), {
      level: -1,
      weight: rankingWeights.title * rankingWeights.exactTitle,
    });
    assert.equal(rank('zoom', 'text', 'something else').level, 0);
  });

  test('a page whose path only contains the word is not demoted', () => {
    assert.equal(rank('previous', 'page', 'Previous', '/docs/previous-work/overview').level, 2);
  });
});
