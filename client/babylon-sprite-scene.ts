// Pixel-coordinate authoring surface backed entirely by Babylon orthographic
// meshes. Rasterization here prepares textures; Babylon renders every frame.
import * as B from './babylon';
const color=(n:number)=>'#'+(n>>>0).toString(16).padStart(6,'0');
const canvas=(w:number,h:number)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;};
type Frame={canvas:HTMLCanvasElement;texture:any;name:number};
class Atlas {
  frames=new Map<number,Frame>(); constructor(public owner:SpriteScene,public key:string,public source:HTMLImageElement){}
  getSourceImage(){return this.source;}
  add(id:number,_source:number,x:number,y:number,w:number,h:number){const c=canvas(w,h);c.getContext('2d')!.drawImage(this.source,x,y,w,h,0,0,w,h);this.frames.set(id,{canvas:c,texture:null,name:id});}
  frame(id=0){let f=this.frames.get(id);if(!f){this.add(id,0,0,0,this.source.width,this.source.height);f=this.frames.get(id)!;}return f;}
  texture(id:number){const f=this.frame(id);return f.texture||(f.texture=this.owner.upload(this.key+'-'+id,f.canvas));}
}
class Surface {
  x=0;y=0;width=1;height=1;originX=.5;originY=.5;depth=0;alpha=1;visible=true;flipX=false;angle=0;scaleX=1;scaleY=1;scrollFactor=1;tint=0xffffff;
  texture={key:''};frame={name:0};mesh:any;material:any;data=new Map();listeners=new Map<string,Function>();ownedTexture:any;dead=false;
  constructor(public owner:SpriteScene,x=0,y=0,public added=true){this.x=x;this.y=y;if(added){this.mesh=B.MeshBuilder.CreatePlane('sprite',{size:1},owner.scene);this.material=new B.StandardMaterial('sprite-material',owner.scene);this.material.disableLighting=true;this.material.backFaceCulling=false;this.material.disableDepthWrite=true;this.material.useAlphaFromDiffuseTexture=true;this.material.alpha=.99999;this.mesh.material=this.material;this.mesh.isPickable=false;owner.objects.add(this);}}
  get scale(){return this.scaleX;}set scale(v:number){this.scaleX=this.scaleY=v;}
  setOrigin(x:number,y=x){this.originX=x;this.originY=y;return this;}
  setDepth(v:number){this.depth=v;return this;}
  setAlpha(v:number){this.alpha=v;return this;}
  setVisible(v:boolean){this.visible=v;return this;}
  setPosition(x:number,y:number){this.x=x;this.y=y;return this;}
  setDisplaySize(w:number,h:number){this.width=w;this.height=h;return this;}
  setScale(x:number,y=x){this.scaleX=x;this.scaleY=y;return this;}
  setAngle(v:number){this.angle=v;return this;}
  setScrollFactor(v:number){this.scrollFactor=v;return this;}
  setTint(v:number){this.tint=v;return this;}
  clearTint(){return this.setTint(0xffffff);}
  setFlipX(v:boolean){this.flipX=v;return this;}
  setData(k:string,v:any){this.data.set(k,v);return this;}getData(k:string){return this.data.get(k);}
  setInteractive(_options:any){return this;}on(k:string,fn:Function){this.listeners.set(k,fn);return this;}
  setTexture(key:string,frame=0){const atlas=this.owner.textures.get(key);this.texture.key=key;this.frame.name=frame;const f=atlas.frame(frame);if(this.width===1&&this.height===1){this.width=f.canvas.width;this.height=f.canvas.height;}if(this.material)this.material.diffuseTexture=atlas.texture(frame);return this;}
  setFrame(frame:number){return this.setTexture(this.texture.key,frame);}
  getBounds(){const w=this.width*this.scaleX,h=this.height*this.scaleY;return{left:this.x-w*this.originX,top:this.y-h*this.originY,width:w,height:h,right:this.x+w*(1-this.originX),bottom:this.y+h*(1-this.originY)};}
  useCanvas(c:HTMLCanvasElement){const size=this.ownedTexture?.getSize();if(size?.width===c.width&&size?.height===c.height){const ctx=this.ownedTexture.getContext();ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(c,0,0);this.ownedTexture.update();}else{this.ownedTexture?.dispose();this.ownedTexture=this.owner.upload('surface',c);this.material.diffuseTexture=this.ownedTexture;}}
  flush(){if(!this.mesh)return;this.mesh.setEnabled(this.visible&&this.alpha>0);if(!this.visible)return;const c=this.owner.cameras.main,w=this.width*this.scaleX,h=this.height*this.scaleY,x=this.scrollFactor===0?c.worldView.x+this.x:this.x,y=this.scrollFactor===0?c.worldView.y+this.y:this.y;this.mesh.position.set(x+w*(.5-this.originX),-y-h*(.5-this.originY),0);this.mesh.scaling.set(this.flipX?-w:w,h,1);this.mesh.rotation.z=-this.angle*Math.PI/180;this.mesh.alphaIndex=this.depth;this.material.alpha=Math.min(.99999,this.alpha);this.material.emissiveColor=B.Color3.FromHexString(color(this.tint));}
  destroy(){if(this.dead)return;this.dead=true;this.owner.objects.delete(this);this.mesh?.dispose();this.material?.dispose();this.ownedTexture?.dispose();}
}
class TiledSurface extends Surface {
  tileScale=.15;tileX=0;tileY=0;dirty=true;
  setTileScale(v:number){this.tileScale=v;this.dirty=true;return this;}
  setTilePosition(x:number,y:number){this.tileX=x;this.tileY=y;this.dirty=true;return this;}
  override setTint(v:number){super.setTint(v);this.dirty=true;return this;}
  raster(){const c=canvas(this.width,this.height),ctx=c.getContext('2d')!,f=this.owner.textures.get(this.texture.key).frame(this.frame.name).canvas,s=this.tileScale;ctx.imageSmoothingEnabled=false;const pattern=ctx.createPattern(f,'repeat')!;pattern.setTransform(new DOMMatrix().scale(s).translate(-this.tileX,-this.tileY));ctx.fillStyle=pattern;ctx.fillRect(0,0,c.width,c.height);if(this.tint!==0xffffff){ctx.globalCompositeOperation='multiply';ctx.fillStyle=color(this.tint);ctx.fillRect(0,0,c.width,c.height);}return c;}
  override flush(){if(this.dirty&&this.added){this.useCanvas(this.raster());this.dirty=false;}super.flush();}
}
class RenderSurface extends Surface {
  buffer:HTMLCanvasElement; constructor(o:SpriteScene,x:number,y:number,w:number,h:number){super(o,x,y);this.width=w;this.height=h;this.buffer=canvas(w,h);}
  beginDraw(){this.buffer.getContext('2d')!.clearRect(0,0,this.width,this.height);return this;}
  batchDraw(item:TiledSurface,x:number,y:number){this.buffer.getContext('2d')!.drawImage(item.raster(),x-item.width*item.originX,y-item.height*item.originY);return this;}
  endDraw(){this.useCanvas(this.buffer);return this;}
}
class TextSurface extends Surface {
  text='';textColor:string; constructor(o:SpriteScene,x:number,y:number,t:string,public style:any){super(o,x,y);this.textColor=style.color||'#fff';this.setText(t);}
  setColor(v:string){if(v!==this.textColor){this.textColor=v;this.renderText();}return this;}
  setText(v:string){if(v!==this.text){this.text=v||'';this.renderText();}return this;}
  renderText(){const size=parseInt(this.style.fontSize||'11'),font=`${size}px ${this.style.fontFamily||'sans-serif'}`,measure=canvas(1,1).getContext('2d')!;measure.font=font;const rows=this.text.split('\n'),pad=(this.style.strokeThickness||0)+2,c=canvas(Math.max(1,...rows.map(r=>measure.measureText(r).width))+pad*2,rows.length*(size+3)+pad*2),ctx=c.getContext('2d')!;ctx.font=font;ctx.textBaseline='top';ctx.fillStyle=this.textColor;ctx.strokeStyle=this.style.stroke||'transparent';ctx.lineWidth=this.style.strokeThickness||0;rows.forEach((r,i)=>{if(ctx.lineWidth)ctx.strokeText(r,pad,pad+i*(size+3));ctx.fillText(r,pad,pad+i*(size+3));});this.width=c.width;this.height=c.height;this.useCanvas(c);}
}
class Graphics extends Surface {
  commands:((ctx:CanvasRenderingContext2D)=>void)[]=[];bounds=[Infinity,Infinity,-Infinity,-Infinity];fill='#fff';fillAlpha=1;stroke='#fff';strokeAlpha=1;lineWidth=1;gradient?:string[];dirty=true;path:number[][]=[];paintKey:string[]=[];lastPaintKey='';
  clear(){this.commands=[];this.paintKey=[];this.bounds=[Infinity,Infinity,-Infinity,-Infinity];this.dirty=true;return this;}
  extent(x:number,y:number,w=0,h=0){this.paintKey.push([x,y,w,h,this.fill,this.fillAlpha,this.stroke,this.strokeAlpha,this.lineWidth,this.gradient].join(','));const p=this.lineWidth+2,b=this.bounds;b[0]=Math.min(b[0],x-p);b[1]=Math.min(b[1],y-p);b[2]=Math.max(b[2],x+w+p);b[3]=Math.max(b[3],y+h+p);this.dirty=true;}
  fillStyle(n:number,a=1){this.fill=color(n);this.fillAlpha=a;this.gradient=undefined;return this;}
  fillGradientStyle(a:number,b:number,c:number,d:number,alpha=1){this.gradient=[color(a),color(c)];this.fillAlpha=alpha;return this;}
  lineStyle(w:number,n:number,a=1){this.lineWidth=w;this.stroke=color(n);this.strokeAlpha=a;return this;}
  push(fn:(c:CanvasRenderingContext2D)=>void,stroke=false){const fill=this.fill,alpha=stroke?this.strokeAlpha:this.fillAlpha,line=this.stroke,width=this.lineWidth;this.commands.push(c=>{c.globalAlpha=alpha;c.fillStyle=fill;c.strokeStyle=line;c.lineWidth=width;fn(c);});return this;}
  fillRect(x:number,y:number,w:number,h:number){this.extent(x,y,w,h);const gradient=this.gradient;return this.push(c=>{if(gradient){const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,gradient[0]);g.addColorStop(1,gradient[1]);c.fillStyle=g;}c.fillRect(x,y,w,h);});}
  strokeRect(x:number,y:number,w:number,h:number){this.extent(x,y,w,h);return this.push(c=>c.strokeRect(x,y,w,h),true);}
  ellipse(x:number,y:number,w:number,h:number,stroke=false){this.extent(x-w/2,y-h/2,w,h);return this.push(c=>{c.beginPath();c.ellipse(x,y,w/2,h/2,0,0,Math.PI*2);stroke?c.stroke():c.fill();},stroke);}
  fillEllipse(x:number,y:number,w:number,h:number){return this.ellipse(x,y,w,h);}strokeEllipse(x:number,y:number,w:number,h:number){return this.ellipse(x,y,w,h,true);}fillCircle(x:number,y:number,r:number){return this.fillEllipse(x,y,r*2,r*2);}
  lineBetween(x:number,y:number,x2:number,y2:number){this.extent(Math.min(x,x2),Math.min(y,y2),Math.abs(x2-x),Math.abs(y2-y));return this.push(c=>{c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();},true);}
  beginPath(){this.path=[];return this;}moveTo(x:number,y:number){this.path.push([x,y]);return this;}lineTo(x:number,y:number){return this.moveTo(x,y);}closePath(){return this;}
  fillPath(){const path=this.path.map(p=>[...p]);path.forEach(p=>this.extent(p[0],p[1]));return this.push(c=>{c.beginPath();path.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fill();});}
  override flush(){if(this.dirty){this.dirty=false;const key=this.paintKey.join(';');if(this.commands.length){if(key!==this.lastPaintKey){const [x,y,r,b]=this.bounds,c=canvas(r-x,b-y),ctx=c.getContext('2d')!;ctx.translate(-x,-y);this.commands.forEach(fn=>fn(ctx));this.useCanvas(c);this.x=x;this.y=y;this.width=c.width;this.height=c.height;this.setOrigin(0);this.lastPaintKey=key;}this.visible=true;}else{this.visible=false;this.lastPaintKey='';}}super.flush();}
}
export class SpriteScene {
  engine:any;scene:any;camera:any;objects=new Set<Surface>();atlases=new Map<string,Atlas>();game:any;region='';scale:any;input:any;cameras:any;textures:any;add:any;make:any;tweens:any;resizeCallbacks:Function[]=[];pointerCallbacks=new Map<string,Function>();activePointer:any;tweenList:any[]=[];cleanupEvents:(()=>void)[]=[];
  constructor(public host:HTMLDivElement){const c=document.createElement('canvas');c.tabIndex=0;c.setAttribute('aria-label','Playable Babylon world');c.dataset.renderer='babylon';c.style.width=c.style.height='100%';c.style.display='block';host.appendChild(c);this.game={canvas:c};this.engine=new B.Engine(c,true,{preserveDrawingBuffer:true,stencil:true});this.scene=B.createGameScene(this.engine);this.scene.setRenderingOrder(0,undefined,undefined,(a:any,b:any)=>{const am=a.getMesh(),bm=b.getMesh();return am.alphaIndex-bm.alphaIndex||am.uniqueId-bm.uniqueId;});this.scene.clearColor=B.Color4.FromHexString('#507758ff');this.camera=new B.FreeCamera('orthographic',new B.Vector3(0,0,-10000),this.scene);this.camera.setTarget(B.Vector3.Zero());this.camera.mode=B.Camera.ORTHOGRAPHIC_CAMERA;this.camera.minZ=1;this.camera.maxZ=20000;
    const cam={zoom:1,midPoint:{x:0,y:0},worldView:{x:0,y:0},bounds:null as any,setZoom:(v:number)=>{cam.zoom=v;return cam;},setBackgroundColor:(v:string)=>{this.scene.clearColor=B.Color4.FromHexString(v+'ff');return cam;},setBounds:(x:number,y:number,w:number,h:number)=>{cam.bounds={x,y,w,h};return cam;},centerOn:(x:number,y:number)=>{const b=cam.bounds,hw=this.scale.width/(2*cam.zoom),hh=this.scale.height/(2*cam.zoom);cam.midPoint={x:b&&b.w>hw*2?Math.max(b.x+hw,Math.min(b.x+b.w-hw,x)):x,y:b&&b.h>hh*2?Math.max(b.y+hh,Math.min(b.y+b.h-hh,y)):y};this.syncCamera();return cam;}};this.cameras={main:cam};this.scale={width:host.clientWidth||innerWidth,height:host.clientHeight||innerHeight,on:(_k:string,fn:Function)=>this.resizeCallbacks.push(fn)};
    this.textures={get:(key:string)=>{const a=this.atlases.get(key);if(!a)throw Error('Missing sprite resource: '+key);return a;},exists:(key:string)=>this.atlases.has(key),getPixelAlpha:(x:number,y:number,key:string,id:number)=>{const f=this.textures.get(key).frame(id).canvas;if(x<0||y<0||x>=f.width||y>=f.height)return 0;return f.getContext('2d',{willReadFrequently:true})!.getImageData(x,y,1,1).data[3];}};
    const image=(x:number,y:number,key:string,id=0)=>new Surface(this,x,y).setTexture(key,id),tile=(x:number,y:number,w:number,h:number,key:string,id=0,add=true)=>new TiledSurface(this,x,y,add).setTexture(key,id).setDisplaySize(w,h);
    this.add={image,sprite:image,tileSprite:tile,graphics:()=>new Graphics(this),text:(x:number,y:number,t:string,style:any)=>new TextSurface(this,x,y,t,style),renderTexture:(x:number,y:number,w:number,h:number)=>new RenderSurface(this,x,y,w,h),circle:(x:number,y:number,r:number,n:number,a:number)=>{const g=new Graphics(this);g.fillStyle(n,a).fillCircle(0,0,r);g.flush();g.setPosition(x-r-3,y-r-3);return g;}};this.make={tileSprite:(p:any)=>tile(p.x,p.y,p.width,p.height,p.key,p.frame,p.add)};
    this.tweens={add:(t:any)=>{const start=performance.now(),initial:any={};for(const k of ['x','y','alpha','scale'])if(t[k]!==undefined)initial[k]=t.targets[k];this.tweenList.push({...t,start,initial});}};
    this.activePointer={positionToCamera:()=>({x:cam.worldView.x,y:cam.worldView.y})};this.input={on:(k:string,fn:Function)=>this.pointerCallbacks.set(k,fn),get activePointer(){return (this as any).owner.activePointer;},owner:this};
    const pointer=(e:PointerEvent)=>{const rect=c.getBoundingClientRect(),x=(e.clientX-rect.left)*this.scale.width/rect.width,y=(e.clientY-rect.top)*this.scale.height/rect.height;this.activePointer={event:e,positionToCamera:()=>({x:cam.worldView.x+x/cam.zoom,y:cam.worldView.y+y/cam.zoom})};return this.activePointer;};
    const move=(e:PointerEvent)=>this.pointerCallbacks.get('pointermove')?.(pointer(e)),out=()=>this.pointerCallbacks.get('gameout')?.(),down=(e:PointerEvent)=>{if(e.button!==0)return;const p=pointer(e);move(e);const pt=p.positionToCamera();let stopped=false;for(const s of [...this.objects].sort((a,b)=>b.depth-a.depth||b.mesh.uniqueId-a.mesh.uniqueId)){if(!s.visible||!s.listeners.has('pointerdown'))continue;const b=s.getBounds();if(pt.x<b.left||pt.x>b.right||pt.y<b.top||pt.y>b.bottom)continue;const u=(pt.x-b.left)/b.width,v=(pt.y-b.top)/b.height;if(s.getData('hitArea')!=='bounds'){const f=this.textures.get(s.texture.key).frame(s.frame.name).canvas;if(this.textures.getPixelAlpha(Math.floor((s.flipX?1-u:u)*f.width),Math.floor(v*f.height),s.texture.key,s.frame.name)<20)continue;}s.listeners.get('pointerdown')!(p,null,null,{stopPropagation:()=>{stopped=true;}});break;}if(!stopped)this.pointerCallbacks.get('pointerdown')?.(p);};
    c.addEventListener('pointermove',move);c.addEventListener('pointerleave',out);c.addEventListener('pointerdown',down);this.cleanupEvents.push(()=>{c.removeEventListener('pointermove',move);c.removeEventListener('pointerleave',out);c.removeEventListener('pointerdown',down);});
    const resize=()=>{this.scale.width=host.clientWidth||innerWidth;this.scale.height=host.clientHeight||innerHeight;this.engine.resize();this.syncCamera();this.resizeCallbacks.forEach(fn=>fn());};window.addEventListener('resize',resize);this.cleanupEvents.push(()=>window.removeEventListener('resize',resize));this.syncCamera();
  }
  upload(name:string,c:HTMLCanvasElement){const t=new B.DynamicTexture(name,c,this.scene,false,B.Texture.NEAREST_SAMPLINGMODE);t.hasAlpha=true;t.update();return t;}
  async load(files:{r:any;url:string}[]){await Promise.all(files.map(async f=>{const i=await new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Could not decode '+f.r.slot));image.src=f.url;});this.atlases.set(f.r.slot||f.r.role,new Atlas(this,f.r.slot||f.r.role,i));}));}
  syncCamera(){const c=this.cameras.main,w=this.scale.width/c.zoom,h=this.scale.height/c.zoom;c.worldView.x=c.midPoint.x-w/2;c.worldView.y=c.midPoint.y-h/2;this.camera.position.x=c.midPoint.x;this.camera.position.y=-c.midPoint.y;this.camera.orthoLeft=-w/2;this.camera.orthoRight=w/2;this.camera.orthoTop=h/2;this.camera.orthoBottom=-h/2;}
  start(update:(time:number,delta:number)=>void){let last=performance.now();this.engine.runRenderLoop(()=>{const now=performance.now(),delta=now-last;last=now;update(now,delta);this.syncCamera();this.tweenList=this.tweenList.filter(t=>{const f=Math.min(1,(now-t.start)/t.duration);for(const k of Object.keys(t.initial))t.targets[k]=t.initial[k]+(t[k]-t.initial[k])*f;if(f===1){t.onComplete?.();return false;}return true;});this.objects.forEach(o=>o.flush());this.scene.render();});}
  destroy(){this.engine.stopRenderLoop();this.cleanupEvents.forEach(fn=>fn());this.objects.forEach(o=>o.destroy());this.atlases.forEach(a=>a.frames.forEach(f=>f.texture?.dispose()));this.scene.dispose();this.engine.dispose();this.game.canvas.remove();}
}
