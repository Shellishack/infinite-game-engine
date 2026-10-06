import test from 'node:test';
import assert from 'node:assert/strict';
import {createClientRuntime} from '../src/client-runtime.js';
const definition={id:'motion',simulationStep:.1,adapter:{transientActions:['walk'],act(w,p,a){p.direction=a.direction;p.velocityX=a.direction*4;},tick(w,dt){for(const p of Object.values(w.players))p.x+=p.direction*4*dt;}}};
const snapshot=(revision,direction)=>({id:'world',game:'motion',revision,tick:0,sequence:0,players:{p:{id:'p',region:'home',x:0,z:9,stamina:100,inventory:{},online:true,direction,velocityX:direction*4}},state:{regions:[{id:'home'}],entities:[]},events:[]});
test('release supersedes pending direction and late acknowledgements cannot restart a tap',()=>{
 const client=createClientRuntime(definition,{maxLeadTicks:1});client.receive(snapshot(1,0));client.predict('down','p',{kind:'walk',direction:1});client.step(.1);const released=client.world.players.p.x;client.predict('up','p',{kind:'walk',direction:0});assert.equal(client.world.players.p.velocityX,0);assert.equal(client.pendingActions.length,1);assert.equal(client.pendingActions[0].id,'up');
 client.acknowledge('down',2,true);client.receive(snapshot(2,1),['down']);client.step(.1);assert.equal(client.world.players.p.velocityX,0);assert.ok(client.world.players.p.x<=released,'A stale held snapshot must not move the character farther after release');client.acknowledge('up',3,true);client.receive(snapshot(3,0),['up']);assert.equal(client.diagnostics.pending,0);
});
