import { createHash } from 'node:crypto';

export function stableHash(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

export function seededRandom(seed) {
  let state = Number.parseInt(stableHash(seed).slice(0, 8), 16);
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
