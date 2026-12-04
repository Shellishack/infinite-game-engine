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
test('delayed position samples never snap a continuously held direction backward',()=>{
 for(const velocityX of [-4,4]){const motion=new RenderMotion(),actor={region:'factory',x:8,z:9,velocityX};motion.sync(actor,0);let previous=motion.x;for(let now=16;now<=1100;now+=16){motion.sync(actor,now);motion.sample(now);assert.ok((motion.x-previous)*velocityX>=0,'A held direction must remain monotonic even with delayed samples');previous=motion.x;}actor.x=motion.x;actor.velocityX=0;motion.sync(actor,1120);motion.sample(1200);assert.equal(motion.x,actor.x);}
});
test('platformer vertical rendering reaches its tick sample without an extra eighty millisecond tween',()=>{const motion=new RenderMotion();motion.sync({region:'factory',x:3,z:9,velocityX:0,motionStepMs:1000/30},0);motion.sync({region:'factory',x:3,z:8.8,velocityX:0,motionStepMs:1000/30},10);motion.sample(44);assert.equal(motion.z,8.8);});
