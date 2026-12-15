/**
 * Tests the search log merge rule.
 *
 *   node --test src/lib/search/log.test.ts
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { continuesSearch, createSearchBuffer, type LoggedSearch, normalizeQuery } from './log.ts';

function search(query: string, version: LoggedSearch['version'] = 'latest'): LoggedSearch {
  return { query, version, resultCount: 0, results: [], timestamp: '' };
}

/** Sends `steps` from one client: a query, or a pause in ms. Returns the sent queries. */
function run(steps: (string | number)[]) {
  const sent: string[] = [];
  const buffer = createSearchBuffer((_, entry) => sent.push(entry.query), 3000);
  for (const step of steps) {
    if (typeof step === 'number') mock.timers.tick(step);
    else buffer.add('client', search(step));
  }
  mock.timers.tick(3000);
  return sent;
}

describe('expected merges', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
  afterEach(() => mock.timers.reset());

  test('c, co, col, coll, colla → colla', () => {
    assert.deepEqual(run(['c', 'co', 'col', 'coll', 'colla']), ['colla']);
  });

  test('colab, col, coll, colla → colla', () => {
    assert.deepEqual(run(['colab', 'col', 'coll', 'colla']), ['colla']);
  });

  test('colab, coll → coll', () => {
    assert.deepEqual(run(['colab', 'coll']), ['coll']);
  });

  test('react hooks, react table → both', () => {
    assert.deepEqual(run(['react hooks', 'react table']), ['react hooks', 'react table']);
  });

  test('editor, extension → both', () => {
    assert.deepEqual(run(['editor', 'extension']), ['editor', 'extension']);
  });

  test('colla, 3 s pause, collaboration → both', () => {
    assert.deepEqual(run(['colla', 3000, 'collaboration']), ['colla', 'collaboration']);
  });

  test('a pause under 3 s still merges', () => {
    assert.deepEqual(run(['colla', 2999, 'collaboration']), ['collaboration']);
  });

  test('another version sends the pending search', () => {
    const sent: string[] = [];
    const buffer = createSearchBuffer((_, entry) => sent.push(entry.query), 3000);
    buffer.add('client', search('colla', 'latest'));
    buffer.add('client', search('colla', 'v2'));
    assert.deepEqual(sent, ['colla']);
  });

  test('when full, the oldest client is sent first', () => {
    const sent: string[] = [];
    const buffer = createSearchBuffer((id) => sent.push(id), 3000, 2);
    buffer.add('a', search('one'));
    buffer.add('b', search('two'));
    buffer.add('c', search('three'));
    assert.deepEqual(sent, ['a']);
  });
});

describe('continuesSearch', () => {
  test('ignores case', () => {
    assert.equal(continuesSearch('Colla', 'cOLLAB'), true);
  });

  test('needs the same first letter', () => {
    assert.equal(continuesSearch('c', 'x'), false);
    assert.equal(continuesSearch('ab', 'xb'), false);
  });

  test('allows up to 2 different last letters of the shorter query', () => {
    assert.equal(continuesSearch('colab', 'coll'), true);
    assert.equal(continuesSearch('colxy', 'colla'), true);
    assert.equal(continuesSearch('coxyz', 'colla'), false);
  });
});

test('normalizeQuery trims, collapses spaces and cuts at 200 characters', () => {
  assert.equal(normalizeQuery('  React   Hooks \n'), 'React Hooks');
  assert.equal(normalizeQuery('a'.repeat(250)).length, 200);
});
