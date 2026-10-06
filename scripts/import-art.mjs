import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { PNG } from 'pngjs';
const game=JSON.parse(readFileSync('package.json','utf8')).name;
if (!['infinite-homestead','infinite-automation','infinite-zombie-survival'].includes(game)) throw new Error('Run from the owning game project.');
const root=resolve('public/assets'), resources=[];
for (const [name,columns,rows,role] of [['actors',4,4,'sprite'],['terrain',2,2,'image'],...(existsSync(resolve(root,'player.png'))?[['player',3,4,'sprite']]:[]),...(existsSync(resolve(root,'crops.png'))?[['crops',4,3,'sprite']]:[])]) {
  const bytes=readFileSync(resolve(root,`${name}.png`)),png=PNG.sync.read(bytes), hash=createHash('sha256').update(bytes).digest('hex');
  if (png.width<512||png.height<512||png.width>4096||png.height>4096||(['actors','terrain'].includes(name)&&png.width!==png.height)) throw new Error('Unexpected generated atlas size');
  if (name==='actors'&&!png.data.some((v,i)=>i%4===3&&v===0)) throw new Error('Actor atlas needs alpha transparency');
  const frames=Array.from({length:columns*rows},(_,i)=>{const x=i%columns,y=Math.floor(i/columns),left=Math.round(x*png.width/columns),top=Math.round(y*png.height/rows);return {id:i,x:left,y:top,width:Math.round((x+1)*png.width/columns)-left,height:Math.round((y+1)*png.height/rows)-top};});
  copyFileSync(resolve(root,`${name}.png`),resolve(root,`${hash}.png`));
  resources.push({id:name,slot:name,role,format:'png',url:`/assets/${hash}.png`,hash,bytes:bytes.length,width:png.width,height:png.height,layout:{columns,rows},frames,views:['2d','2.5d','3d']});
}
const manifest={version:1,id:`${game}-generated-art-v2`,style:'original-generated',resources,provenance:{source:'built-in-image-generation',date:'2026-10-02',ownership:'Original game art generated for this project; no Pokémon assets used.'},collision:'Authored runtime footprints; never inferred from image pixels.'};
writeFileSync(resolve(root,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`${game}: imported ${resources.length} validated atlases with immutable hashes`);
