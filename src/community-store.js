import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { requireRule as rule } from './core.js';
import { validateMedia } from './media.js';

export const CHUNK_FORMAT = 'infinite-games-chunk';
export const MAX_PACKAGE_BYTES = 48 * 1024 * 1024;
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => JSON.stringify(key)+':'+canonical(value[key])).join(',') + '}';
}
export const packageId = payload => createHash('sha256').update(canonical(payload)).digest('hex');
const text = (v,min,max) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
export async function validateChunkPackage(bundle) {
  rule(bundle && bundle.format === CHUNK_FORMAT && bundle.version === 1 && bundle.payload && typeof bundle.id === 'string', 'Unsupported chunk package');
  rule(Object.keys(bundle).every(key=>['format','version','id','payload'].includes(key)),'Package envelope contains unsupported fields');
  rule(/^[a-f0-9]{64}$/.test(bundle.id) && packageId(bundle.payload) === bundle.id, 'Chunk package integrity mismatch');
  rule(Buffer.byteLength(JSON.stringify(bundle)) <= MAX_PACKAGE_BYTES, 'Chunk package too large');
  const p = bundle.payload, allowed = ['metadata','compatibility','content','assets','story'];
  const forbidden=new Set(['token','apiKey','password','credentials','players','receipts','jobs','worldId','sessions','save','code','script']);
  function inspect(value,depth=0){rule(depth<=24,'Package nesting exceeds limit');if(value&&typeof value==='object')for(const [key,child]of Object.entries(value)){rule(!forbidden.has(key)&&!['__proto__','prototype','constructor'].includes(key),'Package contains private state or executable fields');inspect(child,depth+1);}}
  inspect(p);
  rule(Object.keys(p).every(key => allowed.includes(key)), 'Package contains unsupported fields');
  const m = p.metadata, c = p.compatibility;
  rule(m && text(m.title,3,100) && text(m.description,0,1000) && text(m.author,1,60) && ['CC0-1.0','CC-BY-4.0','MIT'].includes(m.license), 'Provide title, author, description and reuse license');
  rule(Array.isArray(m.tags) && m.tags.length <= 8 && m.tags.every(t => text(t,1,30)), 'Invalid tags');
  rule(c && /^[a-z0-9-]{1,80}$/.test(c.gameId) && Number.isInteger(c.rulesVersion) && c.rulesVersion > 0 && text(c.contentContract,1,160) && /^[a-f0-9]{64}$/.test(c.gameplayHash), 'Invalid compatibility metadata');
  rule(p.content || p.assets, 'A chunk must contain reusable content or assets');
  if (p.content) rule(typeof p.content === 'object' && !Array.isArray(p.content) && Buffer.byteLength(JSON.stringify(p.content)) <= 128 * 1024, 'Invalid content');
  if (p.story) rule(text(p.story.summary,0,2000) && Array.isArray(p.story.notes) && p.story.notes.length <= 20 && p.story.notes.every(n => text(n,0,600)), 'Invalid playthrough notes');
  if (p.assets) {
    rule(text(p.assets.style,1,60) && Array.isArray(p.assets.palette) && p.assets.palette.length === 4 && p.assets.palette.every(v => /^#[a-f0-9]{6}$/i.test(v)), 'Invalid asset style');
    rule(Array.isArray(p.assets.resources) && p.assets.resources.length > 0 && p.assets.resources.length <= 32, 'Invalid resource list');
    let total = 0; const slots = new Set();
    for (const resource of p.assets.resources) {
      rule(text(resource.slot,1,40) && /^[a-z0-9-]+$/.test(resource.slot) && !slots.has(resource.slot), 'Duplicate or invalid asset slot'); slots.add(resource.slot);
      rule(Array.isArray(resource.views) && resource.views.length > 0 && resource.views.length<=3 && resource.views.every(v => ['2d','2.5d','3d'].includes(v)), 'Invalid view compatibility');
      const decoded = await validateMedia(resource); total += decoded.bytes.length;
      rule(decoded.hash === resource.hash && decoded.format === resource.format && decoded.bytes.length === resource.bytes, 'Resource integrity mismatch');
      rule(total <= 32 * 1024 * 1024, 'Decoded assets exceed package budget');
    }
  }
  return bundle;
}
export const contentContract = definition => definition.contentContract || `${definition.id}/rules-${definition.rulesVersion}`;
export function compatibility(bundle, definition) {
  const c = bundle.payload.compatibility;
  if (c.gameId !== definition.id) return {compatible:false,reason:'Different gameplay project'};
  if (c.rulesVersion !== definition.rulesVersion) return {compatible:false,reason:'Different rules version'};
  if (c.contentContract !== contentContract(definition)) return {compatible:false,reason:'Different chunk contract'};
  return {compatible:true,reason:null};
}
export function createCommunityStore(root) {
  mkdirSync(join(root,'packages'),{recursive:true});
  const db = new DatabaseSync(join(root,'library.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS packages(id TEXT PRIMARY KEY,game TEXT NOT NULL,title TEXT NOT NULL,author TEXT NOT NULL,created TEXT NOT NULL,metadata TEXT NOT NULL); CREATE TABLE IF NOT EXISTS downloads(id TEXT PRIMARY KEY,count INTEGER NOT NULL DEFAULT 0)');
  return {
    async put(bundle) {
      await validateChunkPackage(bundle); const file = join(root,'packages',bundle.id+'.json'), temp = file+'.'+randomUUID()+'.tmp';
      // Integrity-addressed packages are immutable. Metadata changes create a new ID.
      if (!db.prepare('SELECT id FROM packages WHERE id=?').get(bundle.id)) {
        writeFileSync(temp,JSON.stringify(bundle)); renameSync(temp,file);
        const m=bundle.payload.metadata;
        db.prepare('INSERT OR IGNORE INTO packages VALUES(?,?,?,?,?,?)').run(bundle.id,bundle.payload.compatibility.gameId,m.title,m.author,new Date().toISOString(),JSON.stringify({metadata:m,compatibility:bundle.payload.compatibility,hasContent:!!bundle.payload.content,hasAssets:!!bundle.payload.assets,bytes:Buffer.byteLength(JSON.stringify(bundle))}));
      }
      return bundle.id;
    },
    list({game='',query=''}={}) { rule(typeof query==='string' && query.length<=200,'Search too long');return db.prepare('SELECT p.id,p.created,p.metadata,COALESCE(d.count,0) AS downloads FROM packages p LEFT JOIN downloads d ON p.id=d.id WHERE (?=\'\' OR p.game=?) AND (?=\'\' OR p.title LIKE ? ESCAPE \'\\\' OR p.author LIKE ? ESCAPE \'\\\') ORDER BY p.created DESC LIMIT 200').all(game,game,query,'%'+query.replace(/[\\%_]/g,'\\$&')+'%','%'+query.replace(/[\\%_]/g,'\\$&')+'%').map(row=>({id:row.id,created:row.created,downloads:row.downloads,...JSON.parse(row.metadata)})); },
    async get(id,{count=false}={}) { rule(/^[a-f0-9]{64}$/.test(id),'Invalid package ID');let bundle;try{bundle=JSON.parse(readFileSync(join(root,'packages',id+'.json'),'utf8'));}catch(error){if(error.code==='ENOENT')throw new Error('Chunk package not found');throw error;}await validateChunkPackage(bundle);if(count)db.prepare('INSERT INTO downloads VALUES(?,1) ON CONFLICT(id) DO UPDATE SET count=count+1').run(id);return bundle; },
    close(){db.close();},
  };
}
