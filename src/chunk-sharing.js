import { packageId, validateChunkPackage, MAX_PACKAGE_BYTES, canonical } from './community-store.js';

const rule = (ok, message) => { if (!ok) throw new Error(message); };
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => keys.includes(key));

/** Portable content-only collections. Each member is also a standard community chunk package. */
export async function createSelectionBundle({ document, selections, metadata, compatibility }) {
  const chunks = [];
  for (const [slot, revision] of Object.entries(selections)) {
    const candidate = document.candidates[revision];
    rule(candidate?.approved && candidate.slot === slot, 'Share only approved chunk revisions');
    const payload = { metadata: structuredClone(metadata), compatibility: structuredClone(compatibility), content: structuredClone(candidate.content) };
    const bundle = { format: 'infinite-games-chunk', version: 1, id: packageId(payload), payload };
    await validateChunkPackage(bundle); chunks.push({ slot, package: bundle });
  }
  const payload = { metadata: structuredClone(metadata), compatibility: structuredClone(compatibility), chunks };
  const bundle = { format: 'infinite-games-chunk-selection', version: 1, id: packageId(payload), payload };
  await validateSelectionBundle(bundle); return bundle;
}

export async function validateSelectionBundle(bundle, recipient) {
  rule(exact(bundle, ['format', 'version', 'id', 'payload']) && bundle.format === 'infinite-games-chunk-selection' && bundle.version === 1, 'Unsupported selection package');
  rule(exact(bundle.payload, ['metadata', 'compatibility', 'chunks']), 'Selection contains unsupported state');
  rule(typeof bundle.id === 'string' && /^[a-f0-9]{64}$/.test(bundle.id) && packageId(bundle.payload) === bundle.id, 'Selection integrity mismatch');
  rule(Buffer.byteLength(JSON.stringify(bundle)) <= MAX_PACKAGE_BYTES, 'Selection package too large');
  const { chunks, compatibility, metadata } = bundle.payload;
  rule(Array.isArray(chunks) && chunks.length > 0 && chunks.length <= 64, 'Share 1–64 chunks');
  if (recipient) rule(compatibility && ['gameId', 'rulesVersion', 'contentContract'].every(key => compatibility[key] === recipient[key]), 'Selection compatibility mismatch');
  const slots = new Set();
  for (const item of chunks) {
    rule(exact(item, ['slot', 'package']) && typeof item.slot === 'string' && /^[a-z][a-z0-9-]{0,79}$/.test(item.slot) && !slots.has(item.slot), 'Invalid or duplicate shared slot'); slots.add(item.slot);
    await validateChunkPackage(item.package);
    rule(item.package.payload.content && !item.package.payload.assets && !item.package.payload.story, 'Selections currently carry content-only chunks');
    rule(canonical(item.package.payload.compatibility) === canonical(compatibility) && canonical(item.package.payload.metadata) === canonical(metadata), 'Inconsistent selection metadata');
  }
  return bundle;
}
