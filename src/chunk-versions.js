import { canonical } from './community-store.js';

const equal = (a, b) => canonical(a) === canonical(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const pointer = (path, key) => `${path}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`;
const forbidden = new Set(['__proto__', 'constructor', 'prototype']);

/** Arrays are atomic: positional text/assets/outcome edits must never silently splice together. */
export function diffChunkContent(before, after, path = '') {
  if (equal(before, after)) return [];
  if (object(before) && object(after)) return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap(key => diffChunkContent(before[key], after[key], pointer(path, key)));
  return [{ path, kind: before === undefined ? 'added' : after === undefined ? 'removed' : 'changed', ...(before !== undefined ? { before: structuredClone(before) } : {}), ...(after !== undefined ? { after: structuredClone(after) } : {}) }];
}

/** Three-way data merge. Resolutions select a side, including its field deletions. */
export function mergeChunkContent(base, left, right, resolutions = {}) {
  const conflicts = [];
  function merge(b, l, r, path) {
    if (equal(l, r)) return structuredClone(l);
    if (equal(l, b)) return structuredClone(r);
    if (equal(r, b)) return structuredClone(l);
    if (object(l) && object(r) && (object(b) || b === undefined)) {
      const result = {};
      for (const key of new Set([...Object.keys(b || {}), ...Object.keys(l), ...Object.keys(r)])) {
        if (forbidden.has(key)) throw new Error('Unsafe merge field');
        const value = merge(b?.[key], l[key], r[key], pointer(path, key));
        if (value !== undefined) result[key] = value;
      }
      return result;
    }
    if (Object.hasOwn(resolutions, path)) {
      const side = resolutions[path];
      if (!['base', 'left', 'right'].includes(side)) throw new Error('Merge resolution must select base, left or right');
      return structuredClone({ base: b, left: l, right: r }[side]);
    }
    conflicts.push({ path, ...Object.fromEntries(Object.entries({ base: b, left: l, right: r }).filter(([, value]) => value !== undefined).map(([key, value]) => [key, structuredClone(value)])) });
    return structuredClone(l);
  }
  const content = merge(base, left, right, '');
  return conflicts.length ? { merged: false, conflicts } : { merged: true, conflicts: [], content };
}
