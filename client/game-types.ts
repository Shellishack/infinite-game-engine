import type { PlaySceneProps } from './session';
import type { ComponentType } from 'react';
export interface GameAction {label:string;action?:any;panel?:boolean;disabled?:boolean;frame?:number}
export interface GameControls {
  title:string;view:string;seed:string;theme:string;
  objective:(world:any,catalog:any)=>string;
  primary:(world:any,player:any,object:any,catalog:any)=>GameAction|null;
  context:(world:any,player:any,object:any,catalog:any)=>GameAction[];
  inventory:(world:any,player:any,catalog:any)=>GameAction[];
  machines?:(world:any,catalog:any)=>{id:string;name:string;frame:number;cost:string;locked:boolean}[];
  attack?:(world:any,player:any,target?:string)=>any;
  key?:(key:string,world:any,player:any)=>any;
  Scene:ComponentType<PlaySceneProps & {building?:string;place?:(x:number,z:number)=>void}>;
}
