import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateCorpus } from './validate-framework.ts';

const data = JSON.parse(readFileSync(new URL('../references/review-research/corpus-v1.json', import.meta.url), 'utf8'));
const taxonomy = JSON.parse(readFileSync(new URL('../references/dimensions.json', import.meta.url), 'utf8'));
const codes = new Set<string>(Object.values(taxonomy.groups).flatMap(group => Object.keys((group as { dimensions: Record<string, string> }).dimensions)));

test('actual research corpus contains 100 inspected unique sources', () => {
  assert.equal(validateCorpus(data, codes).length, 100);
});

test('uninspected URL list is rejected', () => {
  const copy = structuredClone(data);
  copy.reviews[0].analysis = '';
  assert.throws(() => validateCorpus(copy, codes));
});

test('duplicate sources and shipped article bodies are rejected', () => {
  for (const mutation of ['url', 'bodyHash', 'fullText']) {
    const copy = structuredClone(data);
    if (mutation === 'fullText') copy.reviews[0].fullText = 'Article body';
    else copy.reviews[1][mutation] = copy.reviews[0][mutation];
    assert.throws(() => validateCorpus(copy, codes));
  }
});
