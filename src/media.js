import { createHash } from 'node:crypto';
import { requireRule } from './core.js';
export const MEDIA_ROLES = ['content', 'image', 'sprite', 'model', 'animation', 'music', 'sound'];
export async function validateMedia(resource) {
  requireRule(resource && MEDIA_ROLES.includes(resource.role) && resource.role !== 'content', 'Invalid media role');
  requireRule(typeof resource.base64 === 'string' && resource.base64.length < 24 * 1024 * 1024, 'Media too large');
  const bytes = Buffer.from(resource.base64, 'base64'); requireRule(bytes.length > 0 && bytes.length <= 16 * 1024 * 1024, 'Invalid media size');
  let format;
  if (['image', 'sprite'].includes(resource.role)) {
    requireRule(bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])), 'Images must be decodable PNG');
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    requireRule(width > 0 && height > 0 && width <= 4096 && height <= 4096 && width * height <= 16777216, 'Image dimensions exceed budget');
    const { PNG } = await import('pngjs'); let png;
    try { png = PNG.sync.read(bytes, { checkCRC: true }); } catch { throw new Error('Images must be decodable PNG'); }
    requireRule(png.width <= 4096 && png.height <= 4096 && png.width * png.height <= 16777216, 'Image dimensions exceed budget');
    if(resource.crop){const c=resource.crop;requireRule(resource.role==='sprite'&&resource.layout?.columns===1&&resource.layout?.rows===1&&[c.x,c.y,c.width,c.height].every(Number.isInteger)&&c.x>=0&&c.y>=0&&c.width>0&&c.height>0&&c.x+c.width<=png.width&&c.y+c.height<=png.height,'Invalid sprite crop');}
    if (resource.role === 'sprite') { const columns=resource.layout?.columns||resource.frames,rows=resource.layout?.rows||1;requireRule(Number.isInteger(resource.frames)&&resource.frames>0&&resource.frames<=128&&Number.isInteger(columns)&&Number.isInteger(rows)&&columns>0&&rows>0&&columns*rows===resource.frames&&png.width>=columns&&png.height>=rows,'Invalid sprite frame layout');if(!resource.layout)requireRule(png.width%resource.frames===0,'Invalid sprite frame layout'); }
    format = 'png';
  } else if (['model', 'animation'].includes(resource.role)) {
    requireRule(bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'glTF' && bytes.readUInt32LE(4) === 2 && bytes.readUInt32LE(8) === bytes.length && bytes.readUInt32LE(16) === 0x4e4f534a, 'Models must be GLB 2');
    const end = 20 + bytes.readUInt32LE(12); requireRule(end <= bytes.length, 'Invalid GLB JSON chunk');
    const gltf = JSON.parse(bytes.toString('utf8', 20, end).trim());
    requireRule(gltf.asset?.version === '2.0' && Array.isArray(gltf.meshes) && gltf.meshes.length > 0, 'Model has no supported mesh');
    requireRule(end + 8 <= bytes.length && bytes.readUInt32LE(end + 4) === 0x004e4942 && end + 8 + bytes.readUInt32LE(end) === bytes.length, 'Invalid GLB binary chunk');
    const binaryLength = bytes.readUInt32LE(end);
    requireRule(gltf.buffers?.length === 1 && Number.isInteger(gltf.buffers[0].byteLength) && gltf.buffers[0].byteLength <= binaryLength, 'Invalid model buffer');
    requireRule((gltf.bufferViews || []).every(v => v.buffer === 0 && Number.isInteger(v.byteLength) && v.byteLength > 0 && Number.isInteger(v.byteOffset || 0) && (v.byteOffset || 0) >= 0 && (v.byteOffset || 0) + v.byteLength <= gltf.buffers[0].byteLength), 'Invalid model buffer view');
    requireRule(gltf.meshes.every(m => Array.isArray(m.primitives) && m.primitives.length > 0 && m.primitives.every(p => gltf.accessors?.[p.attributes?.POSITION] && (p.indices === undefined || gltf.accessors?.[p.indices]))), 'Invalid mesh accessors');
    requireRule(!gltf.extensionsRequired?.length && (gltf.nodes?.length || 0) <= 256 && (gltf.accessors || []).every(a => Number.isInteger(a.count) && a.count > 0 && a.count <= 100000), 'Model complexity exceeds budget');
    requireRule(Array.isArray(gltf.nodes), 'Model nodes required');
    const marks = new Uint8Array(gltf.nodes.length);
    function visit(i) { requireRule(Number.isInteger(i) && i >= 0 && i < gltf.nodes.length && marks[i] !== 1, 'Invalid or cyclic model graph'); if (marks[i] === 2) return; marks[i] = 1; const children = gltf.nodes[i].children || []; requireRule(Array.isArray(children) && children.length <= 32, 'Invalid model children'); for (const child of children) visit(child); marks[i] = 2; }
    gltf.nodes.forEach((node, i) => { for (const key of ['translation', 'rotation', 'scale', 'matrix']) if (node[key]) requireRule(Array.isArray(node[key]) && node[key].every(n => Number.isFinite(n) && Math.abs(n) <= 10000), 'Invalid model transform'); visit(i); });
    requireRule([...(gltf.buffers || []), ...(gltf.images || [])].every(r => !r.uri), 'External model references forbidden');
    requireRule((gltf.meshes || []).reduce((sum, mesh) => sum + mesh.primitives.length, 0) <= 128, 'Too many mesh primitives');
    if (resource.role === 'animation') {
      const names = new Set((gltf.skins || []).flatMap(skin => (skin.joints || []).map(i => gltf.nodes?.[i]?.name)));
      requireRule(gltf.animations?.length > 0 && resource.rig === 'infinite-humanoid-v1' && ['hips', 'spine', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'].every(name => names.has(name)), 'Animation must target supported rig');
      requireRule(gltf.animations.every(a => Array.isArray(a.channels) && a.channels.length > 0 && a.channels.length <= 100 && a.channels.every(c => gltf.nodes?.[c.target?.node] && ['translation', 'rotation', 'scale'].includes(c.target.path) && a.samplers?.[c.sampler] && gltf.accessors?.[a.samplers[c.sampler].input]?.type === 'SCALAR' && gltf.accessors?.[a.samplers[c.sampler].output])), 'Invalid animation channels');
    }
    format = 'glb';
  } else {
    requireRule(bytes.length >= 44 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE' && bytes.readUInt32LE(4) + 8 === bytes.length, 'Audio must be WAV');
    let pos = 12, fmt, samples;
    while (pos + 8 <= bytes.length) { const type = bytes.toString('ascii', pos, pos + 4), length = bytes.readUInt32LE(pos + 4); requireRule(pos + 8 + length <= bytes.length, 'Invalid WAV chunk'); if (type === 'fmt ') fmt = bytes.subarray(pos + 8, pos + 8 + length); if (type === 'data') samples = length; pos += 8 + length + (length % 2); }
    requireRule(fmt?.length >= 16 && fmt.readUInt16LE(0) === 1 && [1, 2].includes(fmt.readUInt16LE(2)) && [8, 16].includes(fmt.readUInt16LE(14)) && fmt.readUInt32LE(4) >= 8000 && fmt.readUInt32LE(4) <= 48000 && samples > 0, 'Unsupported WAV encoding');
    requireRule(fmt.readUInt16LE(12) === fmt.readUInt16LE(2) * fmt.readUInt16LE(14) / 8 && fmt.readUInt32LE(8) === fmt.readUInt32LE(4) * fmt.readUInt16LE(12) && samples % fmt.readUInt16LE(12) === 0, 'Invalid WAV sample layout');
    requireRule(samples / fmt.readUInt32LE(8) <= (resource.role === 'music' ? 180 : 30), 'Audio duration exceeds budget'); format = 'wav';
  }
  return { bytes, format, hash: createHash('sha256').update(bytes).digest('hex') };
}


