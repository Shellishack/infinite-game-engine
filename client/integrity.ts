import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
// Friends may join over plain LAN HTTP, where SubtleCrypto/randomUUID are not
// available. getRandomValues and a local SHA-256 implementation still work.
export const digestHex = (bytes: ArrayBuffer) => bytesToHex(sha256(new Uint8Array(bytes)));
export function actionId() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytesToHex(bytes); return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
