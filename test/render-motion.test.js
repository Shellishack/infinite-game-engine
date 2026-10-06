import test from 'node:test';
import assert from 'node:assert/strict';
import {RenderMotion} from '../client/motion.js';
test('continuous actors move through fractions and stop immediately at fractional coordinates',()=>{
 const motion=new RenderMotion(),actor={region:'factory',x:3.17,z:9,velocityX:4};motion.sync(actor,0);
 const positions=[];for(let t=16;t<=96;t+=16){motion.sync(actor,t);motion.sample(t);positions.push(motion.x);}
 assert.ok(positions.every((x,i)=>i===0||x>positions[i-1]),'Frames should advance instead of waiting for blocks');
 actor.x=3.283;actor.velocityX=0;motion.sync(actor,100);assert.equal(motion.x,3.283);for(const t of [116,150,250,1000]){motion.sample(t);assert.equal(motion.x,3.283,'Release must not finish a horizontal tween');}assert.equal(motion.moving,false);
});
test('tile-based actors retain their discrete movement interpolation',()=>{
 const motion=new RenderMotion();motion.sync({region:'farm',x:3,z:3},0);motion.sync({region:'farm',x:4,z:3},10);motion.sample(100);assert.equal(motion.x,3.5);motion.sample(190);assert.equal(motion.x,4);
});
