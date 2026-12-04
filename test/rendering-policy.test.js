import test from 'node:test';
import assert from 'node:assert/strict';
import {renderingProfile} from '../src/rendering-policy.js';
test('bootstrap accepts Babylon and ordinary UI dependencies, rejects competing world engines',()=>{
  assert.equal(renderingProfile({},{}).backend,'babylonjs');
  assert.deepEqual(renderingProfile({renderer:'babylonjs'},{dependencies:{react:'19','@babylonjs/core':'8'}}).views,['2d','2.5d','3d']);
  for(const renderer of ['phaser','three',null])assert.throws(()=>renderingProfile({renderer},{}),/must be babylonjs/);
  for(const name of ['phaser','three','pixi.js','@pixi/core','playcanvas'])assert.throws(()=>renderingProfile({}, {devDependencies:{[name]:'1'}}),/shared Babylon/);
});
