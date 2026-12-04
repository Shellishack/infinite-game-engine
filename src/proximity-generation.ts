/** Game-owned road graphs decide proximity; planning never generates media. */
export function proximityDemand(input:{currentId:string;locations:{id:string;successors:string[]}[];readyIds:string[];region:{id:string;exitIds:string[];nextTarget:string};nextRegionReady:boolean}){
 const current=input.locations.find(n=>n.id===input.currentId);
 if(!current)throw Error('Current location is absent from its region plan');
 const ready=new Set(input.readyIds);
 const towns=[...new Set(current.successors)].filter(id=>!ready.has(id));
 return {towns,nextRegion:input.region.exitIds.includes(current.id)&&!input.nextRegionReady?input.region.nextTarget:null};
}
