#!/usr/bin/env node
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {resolve,relative,join} from 'node:path';

const folders=process.argv.slice(2).map(folder=>resolve(folder));
if (!folders.length) throw new Error('Provide conversion output directories');
console.log('Starting browser inspection');
const {createServer}=await import('vite');
const {chromium}=await import('@playwright/test');
const checks=[];
for (const root of folders) {
  const manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
  for (const asset of manifest.assets) checks.push({root,file:asset.file,url:'/'+relative(process.cwd(),join(root,asset.file)).replaceAll('\\','/')});
}
const work=await mkdtemp(resolve('.cache/asset-preview-'));
await writeFile(join(work,'index.html'),`<!DOCTYPE html><html><head><title>Converted asset inspection</title></head><body style="margin:0;background:#171d28;color:white;font:16px sans-serif"><div id="label" style="position:absolute;top:20px;left:24px;z-index:1"></div><canvas id="view" style="width:100vw;height:100vh;display:block"></canvas><script type="module">
import {Engine,Scene,ArcRotateCamera,Vector3,HemisphericLight,SceneLoader,Color4} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
const canvas=document.getElementById('view'),engine=new Engine(canvas,true);let scene;
window.loadAsset=async function(url,label){
 if(scene)scene.dispose();scene=new Scene(engine);scene.clearColor=new Color4(.07,.09,.13,1);
 const camera=new ArcRotateCamera('camera',-.85,1.1,10,Vector3.Zero(),scene);camera.attachControl(canvas,true);
 new HemisphericLight('light',new Vector3(.4,1,.5),scene).intensity=1.5;
 const loaded=await SceneLoader.ImportMeshAsync('','',url,scene,undefined,'.glb');
 const meshes=loaded.meshes.filter(m=>m.getTotalVertices()>0);if(!meshes.length)throw Error('No geometry');
 let low=new Vector3(Infinity,Infinity,Infinity),high=new Vector3(-Infinity,-Infinity,-Infinity);
 for(const mesh of meshes){mesh.computeWorldMatrix(true);const b=mesh.getBoundingInfo().boundingBox;low=Vector3.Minimize(low,b.minimumWorld);high=Vector3.Maximize(high,b.maximumWorld);}
 camera.target=low.add(high).scale(.5);camera.radius=Math.max(high.subtract(low).length()*1.1,.1);camera.minZ=camera.radius/1000;camera.maxZ=camera.radius*100;
 for(const animation of loaded.animationGroups)animation.start(true);
 await scene.whenReadyAsync();scene.render();document.getElementById('label').textContent=label;
 return {file:label,meshes:meshes.length,vertices:meshes.reduce((n,m)=>n+m.getTotalVertices(),0),materials:scene.materials.length,textures:scene.textures.map(t=>({name:t.name,ready:t.isReady()})),skeletons:loaded.skeletons.length,bones:loaded.skeletons.reduce((n,s)=>n+s.bones.length,0),animations:loaded.animationGroups.length,animationTargets:loaded.animationGroups.reduce((n,a)=>n+a.targetedAnimations.length,0)};
};engine.runRenderLoop(()=>scene?.render());window.ready=true;
</script></body></html>`);
const server=await createServer({root:process.cwd(),cacheDir:join(work,'vite-cache'),optimizeDeps:{include:['@babylonjs/core','@babylonjs/loaders/glTF'],noDiscovery:true},server:{host:'127.0.0.1',port:5187,strictPort:true},logLevel:'warn'});
let browser;
try {
 await server.listen();const address=server.httpServer.address();console.log('Preview server ready');
 browser=await chromium.launch({headless:true,timeout:60000});console.log('Chromium ready');const page=await browser.newPage({viewport:{width:1000,height:700}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${address.port}/`+relative(process.cwd(),join(work,'index.html')).replaceAll('\\','/'),{waitUntil:'commit',timeout:60000});console.log('Preview page opened');
 await page.waitForFunction(()=>window.ready,{},{timeout:120000});
 const reports=new Map();
 for(const check of checks){
  const report=await page.evaluate(async ({url,file})=>window.loadAsset(url,file),check);
  await page.waitForTimeout(500);await page.screenshot({path:join(check.root,check.file+'.png')});
  if(!reports.has(check.root))reports.set(check.root,[]);reports.get(check.root).push(report);console.log(JSON.stringify(report));
 }
 if(errors.length)throw Error(errors.join('\n'));
 for(const [root,assets] of reports)await writeFile(join(root,'browser-inspection.json'),JSON.stringify({renderer:'Babylon.js WebGL Chromium',errors,assets},null,2));
} finally {await browser?.close();await server.close();}
