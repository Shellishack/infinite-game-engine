import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Review = { id: string; title: string; outlet: string; url: string; accessedAt: string; genre: string;
  reviewContext: string; readDepth: string; bodyHash: string; analysis: string; dimensions: string[] };
type Corpus = { format: string; version: number; sourceCount: number; reviews: Review[] };
type Taxonomy = { groups: Record<string, { skill: string; dimensions: Record<string, string> }> };

function require(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

export function validateCorpus(data: Corpus, codes: Set<string>) {
  require(data.format === 'infinite-games-review-corpus' && data.version === 1, 'Unknown corpus format');
  const reviews = data.reviews ?? [];
  require(reviews.length >= 100 && data.sourceCount === reviews.length, 'Need 100 inspected, annotated source records');
  require(new Set(reviews.map(review => review.id)).size === reviews.length, 'Duplicate source ID');
  require(new Set(reviews.map(review => review.url?.replace(/\/+$/, ''))).size === reviews.length, 'Duplicate canonical URL');
  require(new Set(reviews.map(review => review.bodyHash)).size === reviews.length, 'Duplicate/missing extracted bodies');
  for (const review of reviews) {
    for (const key of ['title', 'outlet', 'url', 'accessedAt', 'genre', 'reviewContext', 'readDepth', 'bodyHash', 'analysis', 'dimensions'] as const) {
      const value = review[key];
      require(value && (!Array.isArray(value) || value.length), `${review.id}: missing ${key}`);
    }
    require(review.url.startsWith('https://'), 'Source URL must be HTTPS');
    require(['selected-passages', 'full-article'].includes(review.readDepth), 'Unknown read depth');
    require(review.analysis.trim().split(/\s+/).length >= 25, 'Insufficient analyst note');
    require(/^[0-9a-f]{64}$/.test(review.bodyHash), 'Bad source-body hash');
    require(review.dimensions.every(code => codes.has(code)), 'Unknown dimension code');
    require(!['paragraphs', 'html', 'articleBody', 'fullText'].some(key => key in review), 'Do not ship article bodies');
  }
  return reviews;
}

export function validate(root: string) {
  const refs = join(resolve(root), 'skills/game-critics/references');
  const taxonomy: Taxonomy = read(join(refs, 'dimensions.json'));
  const groups = Object.values(taxonomy.groups);
  require(groups.length === 4, 'Four primary lenses required');
  const codes = new Set(groups.flatMap(group => Object.keys(group.dimensions)));
  require(codes.size === 24, 'Expected 24 subdimensions');
  const reviews = validateCorpus(read(join(refs, 'review-research/corpus-v1.json')), codes);
  const ids = new Set(reviews.map(review => review.id));
  for (const group of groups) for (const file of ['SKILL.md', 'references/report-template.md', 'references/source-patterns.md']) {
    const path = join(root, 'skills', group.skill, file);
    const text = readFileSync(path, 'utf8');
    require(text.trim().length > 100, `Stub ${path}`);
    for (const id of text.match(/\bR\d{3}\b/g) ?? []) require(ids.has(id), `Unknown source ${id}`);
    for (const [, destination] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(destination)) continue;
      require(statSync(join(dirname(path), destination.split('#')[0]), { throwIfNoEntry: false })?.isFile(), `Broken reference ${destination}`);
    }
  }
  const coverage = read(join(refs, 'review-research/coverage-v1.json'));
  require(coverage.reviews === reviews.length, 'Coverage count mismatch');
  const counts: Record<string, number> = {};
  for (const review of reviews) for (const code of review.dimensions) counts[code] = (counts[code] ?? 0) + 1;
  assert.deepEqual(coverage.dimensionCodingCounts, counts, 'Dimension counts mismatch');
  console.log('Valid framework: 4 lenses, 24 subdimensions, 100 unique annotated game reviews; no shipped article bodies.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  validate(process.argv[2] ?? fileURLToPath(new URL('../../../', import.meta.url)));
}
