import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FootstepCadence} from '../src/footsteps.js';
test('footsteps follow grounded travel rather than input messages',()=>{
 const cadence=new FootstepCadence();let x=0,time=0,count=0;
 const sample=(dx,velocityZ=0,active=true)=>{x+=dx;time+=50;count+=Number(cadence.update({x,z:9,region:'home',velocityZ},active,time));};
 sample(0);for(let i=0;i<20;i++)sample(.2);assert.equal(count,3);
 for(let i=0;i<20;i++)sample(0);assert.equal(count,3);
 for(let i=0;i<20;i++)sample(.2,-2);assert.equal(count,3);
 sample(4);assert.equal(count,3);
 for(let i=0;i<20;i++)sample(.2,0,false);assert.equal(count,3);
 for(let i=0;i<6;i++)sample(.2);assert.equal(count,4);
});
