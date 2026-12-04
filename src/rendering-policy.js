// One world engine; DOM HUDs and canvas texture authoring remain supported.
export const RENDERING_BACKEND = 'babylonjs';
export function renderingProfile(config = {}, pkg = {}) {
  if (config.renderer !== undefined && config.renderer !== RENDERING_BACKEND) throw Error('The shared engine renderer must be babylonjs');
  const dependencies = {...pkg.dependencies, ...pkg.devDependencies};
  const alternatives = Object.keys(dependencies).filter(name => ['phaser','three','pixi.js','playcanvas'].includes(name) || name.startsWith('@pixi/'));
  if (alternatives.length) throw Error(`Use the shared Babylon.js renderer instead of: ${alternatives.join(', ')}`);
  return {version:1, backend:RENDERING_BACKEND, views:['2d','2.5d','3d'], entrypoint:'@infinite-games/engine/client/renderer'};
}
