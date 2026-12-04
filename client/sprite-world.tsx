import { useEffect, useRef, useState } from 'react';
import type { PlaySceneProps } from './session';
import { heldInput, RenderMotion } from './session';
import { resourceBlob } from './resources';

export interface SpriteWorldSpec {
  tile: number;
  project: (x:number,z:number,view:string)=>{x:number;y:number};
  unproject: (x:number,y:number,view:string)=>{x:number;z:number};
  aimCell?:(x:number,y:number,view:string,building:string)=>{x:number;z:number};
  placementCameraMargin?:number;
  background:(scene:any,world:any,view:string)=>any[];
  frame:(entity:any,world:any)=>number;
  size:(entity:any)=>{width:number;height:number};
  side?:boolean;
  hitArea?:(entity:any)=>'bounds'|'pixels';
  motionBounds?:(world:any,entity:any)=>{minX:number;maxX:number}|undefined;
  visible?:(entity:any,world:any)=>boolean;
  terrainRevision?:(world:any,region:string)=>number;
  blueprintFrame?:(machine:string)=>number;
  feedback?:(world:any,player:any,event:any)=>{x:number;z:number;text:string}|null;
  label?:(entity:any,world:any)=>string|undefined;
  effects?:(scene:any,world:any,player:any,time:number)=>void;
  placement?:(world:any,player:any,machine:string,x:number,z:number)=>{valid:boolean;reason:string};
  texture?:(entity:any,world:any)=>string;
  tint?:(entity:any,world:any)=>number|undefined;
  blueprintCell?:(machine:string)=>boolean;
  zoom?:number;
  extraSlots?:string[];
  targetCell?:(world:any,player:any,selected:string,hovered?:{id?:string;x:number;z:number}|null)=>{x:number;z:number}|undefined;
  targetValid?:(world:any,player:any,target:{x:number;z:number})=>boolean;
}
export interface SpriteProps extends PlaySceneProps { building?:string; hovered?:{id?:string;x:number;z:number}|null; place?:(x:number,z:number)=>void }

export function SpriteWorld({spec,...props}:{spec:SpriteWorldSpec}&SpriteProps) {
  const element=useRef<HTMLDivElement>(null),latest=useRef(props),[issue,setIssue]=useState('');latest.current=props;
  const packKey=props.preview?.id||props.world.chunks[props.player.region]?.packId;
  useEffect(()=>{
    let disposed=false, game:any,urls:string[]=[],input:any;
    (async()=>{
      const {SpriteScene}=await import('./babylon-sprite-scene');
      const chosenPack=props.preview || props.world.packs[props.world.chunks[props.player.region]?.packId];
      const candidates=[...(chosenPack?.resources||[]),...props.assets.resources];
      const actor=candidates.find((r:any)=>r.slot==='actors')||candidates.find((r:any)=>r.role==='sprite');
      const terrain=candidates.find((r:any)=>r.slot==='terrain')||candidates.find((r:any)=>r.role==='image');
      const directional=candidates.find((r:any)=>r.slot==='player');
      const crops=candidates.find((r:any)=>r.slot==='crops');
      const backdrop=candidates.find((r:any)=>r.slot==='backdrop');
      const workbench=candidates.find((r:any)=>r.slot==='workbench');
      const extra=(spec.extraSlots||[]).map(slot=>candidates.find((r:any)=>r.slot===slot)).filter(Boolean);
      const normalized=[{...actor,slot:'actors'},{...terrain,slot:'terrain'},...(directional?[directional]:[]),...(crops?[crops]:[]),...(backdrop?[backdrop]:[]),...(workbench?[workbench]:[]),...extra];
      const files=await Promise.all(normalized.map(async r=>({r,url:URL.createObjectURL(await resourceBlob(r))})));urls=files.map(f=>f.url);
      if(disposed){urls.forEach(URL.revokeObjectURL);return;}
      class World extends SpriteScene {
        art=new Map<string,any>();motions=new Map<string,RenderMotion>();back:any[]=[];region='';revision='';labels=new Map<string,any>();ghost:any;focus:any;lastFeedback=-1;
        pointerActive=false;cameraReady=false;
        updateHover(pointer:any){if(!this.pointerActive||!latest.current.hover||latest.current.paused||latest.current.building)return;const pt=pointer.positionToCamera(this.cameras.main),cell=spec.unproject(pt.x,pt.y,latest.current.view);let id:string|undefined;
          for(const sprite of [...this.art.values()].sort((a,b)=>b.depth-a.depth||b.mesh.uniqueId-a.mesh.uniqueId)){const candidate=sprite.getData('entityId'),b=sprite.getBounds();if(!candidate||pt.x<b.left||pt.x>b.right||pt.y<b.top||pt.y>b.bottom)continue;const u=(pt.x-b.left)/b.width,v=(pt.y-b.top)/b.height;if(sprite.getData('hitArea')==='bounds'||this.textures.getPixelAlpha(Math.floor(this.textures.get(sprite.texture.key).frame(sprite.frame.name).canvas.width*(sprite.flipX?1-u:u)),Math.floor(this.textures.get(sprite.texture.key).frame(sprite.frame.name).canvas.height*v),sprite.texture.key,sprite.frame.name)>=20){id=candidate;break;}}
          latest.current.hover({id,x:spec.side?Math.floor(pt.x/spec.tile):Math.round(cell.x),z:spec.side?Math.floor(pt.y/spec.tile):Math.round(cell.z)});this.game.canvas.style.cursor=id?'pointer':'crosshair';
        }
        create(){
          files.forEach((f,index)=>{const t=this.textures.get(f.r.slot||f.r.role),image=t.getSourceImage() as HTMLImageElement,cols=f.r.layout?.columns||(index===0?4:2),rows=f.r.layout?.rows||(index===0?4:2);if(f.r.crop){const c=f.r.crop;if(![c.x,c.y,c.width,c.height].every(Number.isInteger)||c.x<0||c.y<0||c.width<1||c.height<1||c.x+c.width>image.width||c.y+c.height>image.height)throw Error('Invalid sprite crop');t.add(0,0,c.x,c.y,c.width,c.height);return;}for(let i=0;i<cols*rows;i++){const x=i%cols,y=Math.floor(i/cols),left=Math.round(x*image.width/cols),top=Math.round(y*image.height/rows);t.add(i,0,left,top,Math.round((x+1)*image.width/cols)-left,Math.round((y+1)*image.height/rows)-top);}});
          this.cameras.main.setZoom(spec.zoom??(spec.side?1:1.15));this.cameras.main.setBackgroundColor('#507758');
          input=heldInput({move:(x,z)=>latest.current.move(x,z),interact:()=>latest.current.interact(),attack:()=>latest.current.attack(),paused:()=>latest.current.paused,side:spec.side,jump:spec.side?()=>latest.current.jump?.():undefined});
          this.ghost=this.add.image(0,0,'actors',4).setAlpha(.55).setOrigin(.5,.9).setDepth(10000).setVisible(false);
          this.focus=this.add.graphics().setDepth(9998);
          this.input.on('pointermove',(pointer:any)=>{this.pointerActive=true;const pt=pointer.positionToCamera(this.cameras.main),cell=spec.aimCell?.(pt.x,pt.y,latest.current.view,latest.current.building)||spec.unproject(pt.x,pt.y,latest.current.view);latest.current.aim({x:Math.round(cell.x),z:Math.round(cell.z)});this.updateHover(pointer);});
          // Keep the indicated target when the pointer moves onto its HUD button.
          this.input.on('gameout',()=>{this.pointerActive=false;});
          this.input.on('pointerdown',(pointer:any)=>{if(latest.current.paused)return;if(latest.current.building){const pt=pointer.positionToCamera(this.cameras.main),cell=spec.aimCell?.(pt.x,pt.y,latest.current.view,latest.current.building)||spec.unproject(pt.x,pt.y,latest.current.view);latest.current.place?.(Math.round(cell.x),Math.round(cell.z));}else if(latest.current.hover){latest.current.interact();}});
          this.cameras.main.setBounds(-spec.tile,-spec.tile,26*spec.tile,20*spec.tile);
          this.scale.on('resize',()=>{this.back.forEach(o=>o.destroy());this.back=spec.background(this,latest.current.world,latest.current.view);});
        }
        update(time:number,delta:number){
          const p=latest.current;input?.tick(time);
          if(this.region!==p.player.region){this.cameraReady=false;this.region=p.player.region;this.back.forEach(o=>o.destroy());this.back=spec.background(this,p.world,p.view);this.revision=String(spec.terrainRevision?.(p.world,p.player.region)||0);for(const sprite of this.art.values())sprite.destroy();this.art.clear();for(const label of this.labels.values())label.destroy();this.labels.clear();this.motions.clear();}
          const terrainRevision=String(spec.terrainRevision?.(p.world,p.player.region)||0);if(terrainRevision!==this.revision){this.back.forEach(o=>o.destroy());this.back=spec.background(this,p.world,p.view);this.revision=terrainRevision;}
          const entities=[...p.world.state.entities.filter((e:any)=>e.region===p.player.region&&(!spec.visible||spec.visible(e,p.world))),...Object.values(p.world.players).filter((e:any)=>e.region===p.player.region).map((e:any)=>({...e,kind:'player'}))];
          const ids=new Set(entities.map((e:any)=>e.id));for(const [id,sprite] of this.art)if(!ids.has(id)){sprite.destroy();this.art.delete(id);this.labels.get(id)?.destroy();this.labels.delete(id);}
          for(const e of entities){
            if(e.kind==='wall')continue;
            let sprite=this.art.get(e.id);if(!sprite){sprite=this.add.sprite(0,0,e.kind==='player'&&directional?'player':'actors',e.kind==='player'&&directional?0:spec.frame(e,p.world)).setOrigin(.5,.96);const size=spec.size(e);sprite.setDisplaySize(size.width,size.height);this.art.set(e.id,sprite);if(e.kind!=='player')sprite.setInteractive({pixelPerfect:spec.hitArea?.(e)!=="bounds",alphaTolerance:20,useHandCursor:true}).on('pointerdown',(pointer:any,__:any,___:any,event:any)=>{if(latest.current.paused||(pointer.event?.target&&pointer.event.target!==this.game.canvas))return;if(latest.current.building)return;event.stopPropagation();latest.current.select(e.id);if(e.kind==='zombie')latest.current.attack(e.id);else if(Math.hypot(e.x-latest.current.player.x,e.z-latest.current.player.z)<=2)latest.current.interact(e.id);});}
            sprite.setData('entityId',e.kind==='player'?null:e.id);
            sprite.setData('hitArea',spec.hitArea?.(e)||'pixels');
            let motion=this.motions.get(e.id);if(!motion){motion=new RenderMotion();this.motions.set(e.id,motion);}motion.sync(e,time);motion.sample(time);if(e.kind==='player'){const bounds=spec.motionBounds?.(p.world,{...e,z:motion.z});if(bounds)motion.x=Math.max(bounds.minX,Math.min(bounds.maxX,motion.x));}const pos=spec.project(motion.x,motion.z,p.view);sprite.setPosition(pos.x,pos.y).setDepth(spec.side?20:pos.y);
            if(e.kind==='player'){const row=directional?(e.facing?.dx<0?1:e.facing?.dx>0?2:e.facing?.dz<0?3:0):0,phase=directional?[0,1,0,2][Math.floor(time/95)%4]:Math.floor(time/105)%4;sprite.setFrame(row*3+(motion.moving?phase:0));if(!directional)sprite.setFrame(motion.moving?Math.floor(time/105)%4:0);if(spec.side)sprite.setFlipX((e.facing?.dx||0)<0);}
            else {const texture=spec.texture?.(e,p.world)||'actors';sprite.setTexture(texture,spec.frame(e,p.world));const size=spec.size(e);sprite.setDisplaySize(size.width,size.height);if(e.kind==='plot'){sprite.setVisible(!!e.crop);if(e.watered)sprite.setTint(0xd3eaf3);else sprite.clearTint();}if(e.kind==='machine')sprite.setAlpha(1);const tint=spec.tint?.(e,p.world);if(tint!==undefined)sprite.setTint(tint);else if(e.kind!=='plot')sprite.clearTint();}
            if(e.kind==='player'||e.kind==='portal'||e.kind==='resident'||spec.label?.(e,p.world)) {let label=this.labels.get(e.id);if(!label){label=this.add.text(0,0,e.name,{fontFamily:'Verdana',fontSize:'11px',color:'#fffce9',stroke:'#243329',strokeThickness:3}).setOrigin(.5).setDepth(10001);this.labels.set(e.id,label);}const cluster=e.kind==='player'?entities.filter((other:any)=>other.kind==='player'&&Math.abs(other.x-e.x)<.5&&Math.abs(other.z-e.z)<.3).sort((a:any,b:any)=>a.id.localeCompare(b.id)):[],offset=cluster.findIndex((other:any)=>other.id===e.id);label.setColor(e.kind==='player'&&e.id===p.player.id?'#ffe6ad':'#fffce9');label.setPosition(pos.x,pos.y-spec.size(e).height*.8-Math.max(0,offset)*15).setText(spec.label?.(e,p.world)||e.name);}
          }
          const me=this.art.get(p.player.id);if(me){const camera=this.cameras.main,offset=spec.side?100-(p.building?spec.placementCameraMargin||0:0):0,targetY=me.y-offset;if(!this.cameraReady){camera.centerOn(me.x,targetY);this.cameraReady=true;}else if(spec.side){const dx=me.x-camera.midPoint.x,dy=targetY-camera.midPoint.y;camera.centerOn(camera.midPoint.x+Math.sign(dx)*Math.max(0,Math.abs(dx)-spec.tile*.75),camera.midPoint.y+Math.sign(dy)*Math.max(0,Math.abs(dy)-spec.tile*.35));}else{const alpha=1-Math.exp(-Math.min(delta,50)/125);camera.centerOn((camera.midPoint.x+(me.x-camera.midPoint.x)*alpha),(camera.midPoint.y+(targetY-camera.midPoint.y)*alpha));}}
          this.updateHover(this.input.activePointer);
          this.focus.clear();const chosen=entities.find((e:any)=>e.id===p.selected);if(chosen){const pos=spec.project(chosen.x,chosen.z,p.view);this.focus.lineStyle(3,0xf2cf7c,.9);this.focus.strokeEllipse(pos.x,pos.y-8,80,20);}
          const target=!p.paused&&!p.building&&spec.targetCell?.(p.world,p.player,p.selected,p.hovered);if(target){const pos=spec.project(target.x,target.z,p.view);this.focus.lineStyle(3,spec.targetValid?.(p.world,p.player,target)===false?0xef8874:0xffcf83,1);this.focus.strokeRect(pos.x-spec.tile/2,pos.y-spec.tile,spec.tile,spec.tile);this.game.canvas.dataset.excavationTarget=JSON.stringify(target);}else delete this.game.canvas.dataset.excavationTarget;
          spec.effects?.(this,p.world,p.player,time);
          const event=p.world.events.at(-1);if(event&&event.sequence!==this.lastFeedback){const initial=this.lastFeedback===-1;this.lastFeedback=event.sequence;const feedback=!initial&&spec.feedback?.(p.world,p.player,event);if(feedback){const pos=spec.project(feedback.x,feedback.z,p.view),text=this.add.text(pos.x,pos.y-100,feedback.text,{fontFamily:'Verdana',fontSize:'18px',color:'#fff1b8',stroke:'#172d24',strokeThickness:4}).setOrigin(.5).setDepth(10002),ring=this.add.circle(pos.x,pos.y-35,25,0xf3d57f,.3).setDepth(9999);this.tweens.add({targets:text,y:text.y-45,alpha:0,duration:1100,onComplete:()=>text.destroy()});this.tweens.add({targets:ring,scale:2,alpha:0,duration:350,onComplete:()=>ring.destroy()});}}
          this.ghost.setVisible(!!p.building);if(p.building){const pos=spec.project(p.cell.x,p.cell.z,p.view);const cell=spec.blueprintCell?.(p.building);this.ghost.setTexture(cell?'terrain':'actors',cell?1:(spec.blueprintFrame?.(p.building)||4)).setOrigin(.5,cell?1:.9).setDisplaySize(cell?spec.tile:92,cell?spec.tile:110).setPosition(pos.x,pos.y);const check=spec.placement?.(p.world,p.player,p.building,p.cell.x,p.cell.z);const valid=check?.valid??(Math.hypot(p.cell.x-p.player.x,p.cell.z-p.player.z)<=3&&!entities.some((e:any)=>e.x===p.cell.x&&e.z===p.cell.z));this.game.canvas.dataset.placementReason=check?.reason||'';this.ghost.setTint(valid?0x93edb1:0xf09084);if(cell){this.focus.lineStyle(3,valid?0xb5ef93:0xff947f,1);this.focus.strokeRect(pos.x-spec.tile/2,pos.y-spec.tile,spec.tile,spec.tile);}}
          this.game.canvas.dataset.visibleDeposits=JSON.stringify(entities.filter((e:any)=>e.kind==='deposit').map((e:any)=>e.id));this.game.canvas.dataset.terrainRevision=String(p.world.state.terrain?.[p.player.region]?.revision||0);this.game.canvas.dataset.playerX=String(p.player.x);if(me)this.game.canvas.dataset.renderedPlayerX=String(spec.unproject(me.x,me.y,p.view).x);this.game.canvas.dataset.playerZ=String(p.player.z);this.game.canvas.dataset.region=p.player.region;this.game.canvas.dataset.moving=String(this.motions.get(p.player.id)?.moving||false);
          this.game.canvas.dataset.camera=JSON.stringify({x:this.cameras.main.worldView.x,y:this.cameras.main.worldView.y,zoom:this.cameras.main.zoom});this.game.canvas.dataset.entityPickTargets=JSON.stringify(entities.filter((e:any)=>e.kind!=='player').map((e:any)=>{const sprite=this.art.get(e.id),bounds=sprite?.getBounds(),camera=this.cameras.main;if(bounds){const key=sprite.texture.key+':'+sprite.frame.name;if(sprite._pickKey!==key){sprite._pickKey=key;sprite._pickPoint=[.5,.5];for(const point of [[.5,.5],[.5,.3],[.3,.5],[.7,.5],[.5,.75],[.5,.9]])if(this.textures.getPixelAlpha(Math.floor(this.textures.get(sprite.texture.key).frame(sprite.frame.name).canvas.width*point[0]),Math.floor(this.textures.get(sprite.texture.key).frame(sprite.frame.name).canvas.height*point[1]),sprite.texture.key,sprite.frame.name)>=20){sprite._pickPoint=point;break;}}return{id:e.id,x:(bounds.left+bounds.width*sprite._pickPoint[0]-camera.worldView.x)*camera.zoom,y:(bounds.top+bounds.height*sprite._pickPoint[1]-camera.worldView.y)*camera.zoom};}return null;}).filter(Boolean));
          this.game.canvas.dataset.crops=String(p.world.state.entities.filter((e:any)=>e.kind==='plot'&&e.crop).length);this.game.canvas.dataset.watered=String(p.world.state.entities.filter((e:any)=>e.kind==='plot'&&e.watered).length);this.game.canvas.dataset.machines=String(p.world.state.entities.filter((e:any)=>e.kind==='machine').length);
        }
      }
      game=new World(element.current!);await game.load(files);if(disposed){game.destroy();return;}game.create();game.start((time:number,delta:number)=>game.update(time,delta));
    })().catch(e=>!disposed&&setIssue(e.message));
    return()=>{disposed=true;input?.dispose();game?.destroy(true);urls.forEach(URL.revokeObjectURL);};
  },[props.view,props.assets.id,packKey]);
  return <div className="game-canvas" ref={element}>{issue&&<div className="game-load-error">Could not load game art: {issue}</div>}</div>;
}
