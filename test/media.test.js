import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { validateMedia } from '../src/jobs.js';
test('sprite layouts, PCM audio and embedded GLB pass codec validation', async () => {
  const png = PNG.sync.write(new PNG({width:16,height:4})); const sprite = await validateMedia({role:'sprite',frames:4,base64:png.toString('base64')}); assert.equal(sprite.format,'png');
  await assert.rejects(validateMedia({role:'sprite',frames:3,base64:png.toString('base64')}),/layout/);
  const wav = Buffer.alloc(44+1600); wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVE',8); wav.write('fmt ',12); wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22); wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(1600,40);
  assert.equal((await validateMedia({role:'music',base64:wav.toString('base64')})).format,'wav');
  const json = Buffer.from(JSON.stringify({asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}]})); const padded = Buffer.alloc(Math.ceil(json.length/4)*4,32); json.copy(padded); const glb = Buffer.alloc(20+padded.length+8+36); glb.write('glTF'); glb.writeUInt32LE(2,4); glb.writeUInt32LE(glb.length,8); glb.writeUInt32LE(padded.length,12); glb.writeUInt32LE(0x4e4f534a,16); padded.copy(glb,20); const bin = 20+padded.length; glb.writeUInt32LE(36,bin); glb.writeUInt32LE(0x004e4942,bin+4); [0,0,0,1,0,0,0,1,0].forEach((n,i)=>glb.writeFloatLE(n,bin+8+i*4));
  assert.equal((await validateMedia({role:'model',base64:glb.toString('base64')})).format,'glb');
  await assert.rejects(validateMedia({role:'animation',rig:'infinite-humanoid-v1',base64:glb.toString('base64')}),/rig/);
});
test('single sprite crop bounds reject malformed publication',async()=>{const png=PNG.sync.write(new PNG({width:8,height:8})),r={role:'sprite',frames:1,layout:{columns:1,rows:1},base64:png.toString('base64'),crop:{x:1,y:1,width:6,height:6}};await validateMedia(r);await assert.rejects(validateMedia({...r,crop:{x:7,y:1,width:6,height:6}}),/crop/);await assert.rejects(validateMedia({...r,crop:{x:-1,y:0,width:2,height:2}}),/crop/);});
