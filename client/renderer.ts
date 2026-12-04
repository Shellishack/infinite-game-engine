// Both adapters use Babylon.js. Older names remain compatibility aliases.
export const RENDERING_BACKEND = 'babylonjs' as const;
export { SpriteWorld as BabylonSpriteWorld, SpriteWorld } from './sprite-world';
export type { SpriteWorldSpec, SpriteProps } from './sprite-world';
export { ThreeWorld as BabylonWorld, ThreeWorld } from './three-world';
export type { ThreeWorldSpec as BabylonWorldSpec, ThreeWorldSpec } from './three-world';
