#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {SceneLoader} from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/index.js';

const folders=process.argv.slice(2);
if (!folders.length) throw new Error('Provide conversion output directories');
for (const folder of folders) {
  const root=resolve(folder), manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
  const results=[];
  for (const asset of manifest.assets) {
    const data=await readFile(join(root,asset.file));
    if (data.length!==asset.bytes || createHash('sha256').update(data).digest('hex')!==asset.hash) throw new Error('Manifest integrity mismatch');
    const engine=new NullEngine(), scene=new Scene(engine);
    try {
      const loaded=await SceneLoader.ImportMeshAsync('','','data:;base64,'+data.toString('base64'),scene,undefined,'.glb');
      const vertices=loaded.meshes.reduce((sum,mesh)=>sum+mesh.getTotalVertices(),0);
      if (!vertices) throw new Error('Model contains no mesh vertices');
      const jsonSize=data.readUInt32LE(12), document=JSON.parse(data.subarray(20,20+jsonSize).toString());
      const result={file:asset.file,bytes:data.length,meshes:loaded.meshes.filter(mesh=>mesh.getTotalVertices()>0).length,vertices,
        skeletons:loaded.skeletons.length,bones:loaded.skeletons.reduce((sum,skeleton)=>sum+skeleton.bones.length,0),
        animations:loaded.animationGroups.length,animationTargets:loaded.animationGroups.reduce((sum,group)=>sum+group.targetedAnimations.length,0),
        materials:document.materials?.length||0,embeddedImages:document.images?.length||0};
      results.push(result); console.log(JSON.stringify(result));
    } finally { scene.dispose(); engine.dispose(); }
  }
  await writeFile(join(root,'inspection.json'),JSON.stringify({loader:'Babylon.js NullEngine',assets:results},null,2));
}
