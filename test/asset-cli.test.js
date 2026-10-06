import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {SceneLoader} from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/index.js';

function triangleGlb() {
  const binary = Buffer.alloc(36);
  [0,0,0, 1,0,0, 0,1,0].forEach((value, index) => binary.writeFloatLE(value, index * 4));
  const document = {asset:{version:'2.0'}, scene:0, scenes:[{nodes:[0]}], nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}], buffers:[{byteLength:36}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}]};
  let json = Buffer.from(JSON.stringify(document));
  json = Buffer.concat([json, Buffer.alloc((4-json.length%4)%4, 32)]);
  const bytes = Buffer.alloc(28 + json.length + binary.length);
  bytes.write('glTF'); bytes.writeUInt32LE(2,4); bytes.writeUInt32LE(bytes.length,8);
  bytes.writeUInt32LE(json.length,12); bytes.writeUInt32LE(0x4e4f534a,16); json.copy(bytes,20);
  const offset=20+json.length;
  bytes.writeUInt32LE(binary.length,offset); bytes.writeUInt32LE(0x004e4942,offset+4); binary.copy(bytes,offset+8);
  return bytes;
}

test('both asset CLIs preserve a mesh, hash it and produce Babylon-loadable GLB for every target', async () => {
  const temp=await mkdtemp(join(tmpdir(),'infinite-asset-cli-'));
  const fixture=triangleGlb();
  try {
    const source=join(temp,'triangle.glb'); await writeFile(source, fixture);
    for (const sourceEngine of ['unity','unreal']) {
      for (const target of ['threejs','babylonjs','playcanvas']) {
        const output=join(temp,`${sourceEngine}-${target}`);
        const result=spawnSync(process.execPath,[`bin/convert-${sourceEngine}-assets.mjs`, source,'--output',output,'--target',target],{encoding:'utf8'});
        assert.equal(result.status,0,result.stderr);
        const manifest=JSON.parse(await readFile(join(output,'manifest.json'),'utf8'));
        assert.equal(manifest.sourceEngine,sourceEngine); assert.equal(manifest.target,target);
        assert.equal(manifest.assets[0].hash,createHash('sha256').update(fixture).digest('hex'));
        const exported=await readFile(join(output,manifest.assets[0].file));
        assert.deepEqual(exported,fixture);
        const engine=new NullEngine(); const scene=new Scene(engine);
        try {
          const loaded=await SceneLoader.ImportMeshAsync('', '', `data:;base64,${exported.toString('base64')}`,scene,undefined,'.glb');
          assert.equal(loaded.meshes.reduce((count,mesh)=>count+mesh.getTotalVertices(),0),3);
        } finally { scene.dispose(); engine.dispose(); }
        const duplicate=spawnSync(process.execPath,[`bin/convert-${sourceEngine}-assets.mjs`,source,'--output',output],{encoding:'utf8'});
        assert.equal(duplicate.status,1); assert.match(duplicate.stderr,/new directory/);
      }
    }
  } finally { await rm(temp,{recursive:true,force:true}); }
});
