import {engineFetch,engineUrl} from './connection';
import { digestHex } from './integrity';
const pending = new Map<string, Promise<Blob>>();
export async function resourceBlob(resource: any) {
  const cacheKey=engineUrl(resource.url);
  if (!pending.has(cacheKey)) pending.set(cacheKey, (async () => {
    if (!/^\/(resources|assets)\/[a-f0-9]{64}\.(png|glb|wav)$/.test(resource.url)) throw new Error('Invalid resource URL');
    const response = await engineFetch(resource.url); if (!response.ok) throw new Error('Resource unavailable');
    const bytes = await response.arrayBuffer(); if (bytes.byteLength !== resource.bytes) throw new Error('Resource size mismatch');
    if (digestHex(bytes) !== resource.hash) throw new Error('Resource hash mismatch');
    return new Blob([bytes]);
  })().catch(error => { pending.delete(cacheKey); throw error; }));
  if (pending.size > 32) pending.delete(pending.keys().next().value!);
  return pending.get(cacheKey)!;
}
export function currentPack(world: any, player: any, preview?: any) { return preview || world.packs[world.chunks[player.region]?.packId]; }
export function presentationStatus(pack: any, view: string) { return pack?.resources?.some((r: any) => r.views.includes(view) && ['image', 'sprite', 'model'].includes(r.role)) ? `Pack: ${pack.style}` : `Original authored fallback · ${pack?.style || 'original'}`; }
