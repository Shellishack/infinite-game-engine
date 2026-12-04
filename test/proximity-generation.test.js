import test from 'node:test';import assert from 'node:assert/strict';
import {proximityDemand} from '../src/proximity-generation.ts';
test('only adjacent towns are demanded and the next region waits for a road exit',()=>{
 const base={locations:[{id:'a',successors:['b','c']},{id:'b',successors:['d']},{id:'c',successors:[]},{id:'d',successors:[]}],readyIds:['a'],region:{id:'r',exitIds:['c','d'],nextTarget:'r2'},nextRegionReady:false};
 assert.deepEqual(proximityDemand({...base,currentId:'a'}),{towns:['b','c'],nextRegion:null});
 assert.deepEqual(proximityDemand({...base,currentId:'b',readyIds:['a','b','d']}),{towns:[],nextRegion:null});
 assert.deepEqual(proximityDemand({...base,currentId:'d'}),{towns:[],nextRegion:'r2'});
 assert.equal(proximityDemand({...base,currentId:'d',nextRegionReady:true}).nextRegion,null);
});
