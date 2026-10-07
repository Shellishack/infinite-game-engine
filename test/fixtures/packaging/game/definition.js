import {spend,give,requireRule} from '@infinite-games/engine/core';
export const definition={id:'packaging-fixture',name:'Packaging fixture',rulesVersion:1,defaultView:'3d',supportedViews:['3d'],simulationStep:.1,skill:'Return {id,name} content only.',adapter:{
  initial:()=>({regions:[{id:'home',name:'Home'}],entities:[],storage:{ore:2}}),
  act(world,player,action){requireRule(action.kind==='take','Unknown action');spend(world.state.storage,{ore:1});give(player.inventory,{ore:1});},
  generationContext:()=>({tier:0}),localGenerationWorld:()=>({regions:[{id:'home',name:'Home'}],entities:[],storage:{ore:2}}),
  validate(content){requireRule(content&&typeof content.name==='string'&&/^[a-z0-9-]{1,80}$/.test(content.id)&&Object.keys(content).every(k=>['id','name'].includes(k)),'Invalid content');},
  publish(world,content){world.state.regions.push(content);},
}};
