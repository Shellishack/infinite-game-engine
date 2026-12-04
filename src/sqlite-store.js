import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function createSqliteStore(root) {
  mkdirSync(root, { recursive: true });
  const db = new DatabaseSync(join(root, 'worlds.sqlite'));
  // WAL NORMAL keeps atomic/process-crash-safe transactions without an fsync
  // for every simulation frame. Power-loss durability is checkpoint bounded.
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; CREATE TABLE IF NOT EXISTS worlds(id TEXT PRIMARY KEY, game TEXT NOT NULL, updated TEXT NOT NULL, data TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS action_receipts(world TEXT NOT NULL, key TEXT NOT NULL, player TEXT NOT NULL, receipt TEXT NOT NULL, sequence INTEGER NOT NULL, PRIMARY KEY(world,key)); CREATE INDEX IF NOT EXISTS receipt_player_sequence ON action_receipts(world,player,sequence DESC)');
  const load=db.prepare('SELECT data FROM worlds WHERE id=?'),save=db.prepare('INSERT INTO worlds VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,data=excluded.data'),list=db.prepare('SELECT id,game,updated FROM worlds ORDER BY updated DESC');
  const receiptGet=db.prepare('SELECT 1 FROM action_receipts WHERE world=? AND key=?'),receiptPut=db.prepare('INSERT OR IGNORE INTO action_receipts(world,key,player,receipt,sequence) VALUES(?,?,?,?,?)'),receiptLatest=db.prepare('SELECT receipt FROM action_receipts WHERE world=? AND player=? ORDER BY sequence DESC LIMIT ?');
  function recordReceipt(world,key,sequence){const split=key.indexOf(':');receiptPut.run(world,key,key.slice(0,split),key.slice(split+1),sequence);}
  // Atomic legacy migration preserves every receipt. History no longer travels
  // through the simulation's JSON parse/copy/save path on every frame.
  db.exec('BEGIN IMMEDIATE');try{for(const row of db.prepare('SELECT id,data FROM worlds').all()){const world=JSON.parse(row.data),entries=Object.entries(world.receipts||{});if(!entries.length)continue;for(const [key,sequence]of entries)recordReceipt(world.id,key,sequence);world.receipts={};save.run(world.id,world.game,new Date().toISOString(),JSON.stringify(world));}db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');db.close();throw error;}
  let inTransaction = false,stagedWorlds=new Map(),stagedReceipts=new Map();
  const cache=new Map(),dirtyWorlds=new Set(),dirtyReceipts=new Map();
  const receiptKey=(world,key)=>world+'\0'+key,clone=value=>structuredClone(value);
  function persist(world){save.run(world.id,world.game,new Date().toISOString(),JSON.stringify(world));}
  function transaction(work,{defer=false}={}){
    if(inTransaction)return work();inTransaction=true;stagedWorlds=new Map();stagedReceipts=new Map();
    if(!defer)db.exec('BEGIN IMMEDIATE');
    try{const result=work();if(result?.then)throw Error('Transactions must be synchronous');
      if(!defer){for(const id of dirtyWorlds)if(!stagedWorlds.has(id))persist(cache.get(id));for(const world of stagedWorlds.values())persist(world);for(const r of [...dirtyReceipts.values(),...stagedReceipts.values()])recordReceipt(r.world,r.key,r.sequence);db.exec('COMMIT');dirtyWorlds.clear();dirtyReceipts.clear();}
      for(const [id,world]of stagedWorlds){cache.set(id,world);if(defer)dirtyWorlds.add(id);}if(defer)for(const [key,r]of stagedReceipts)dirtyReceipts.set(key,r);
      return result;
    }catch(error){if(!defer)db.exec('ROLLBACK');throw error;}finally{inTransaction=false;stagedWorlds=new Map();stagedReceipts=new Map();}
  }
  function flush(){if(dirtyWorlds.size||dirtyReceipts.size)transaction(()=>{});}
  const checkpoint=setInterval(()=>{try{flush();}catch(error){console.error('World checkpoint failed:',error.message);}},250);checkpoint.unref();
  return {
    load(id) { if(stagedWorlds.has(id))return clone(stagedWorlds.get(id));if(cache.has(id))return clone(cache.get(id));const row=load.get(id);if(!row)return null;const world=JSON.parse(row.data);cache.set(id,world);return clone(world); },
    save(world) { if(inTransaction)stagedWorlds.set(world.id,clone(world));else{persist(world);cache.set(world.id,clone(world));} },
    list() { return list.all(); },
    hasReceipt(world,key){const k=receiptKey(world,key);return stagedReceipts.has(k)||dirtyReceipts.has(k)||!!receiptGet.get(world,key);},
    recordReceipt(world,key,sequence){if(inTransaction)stagedReceipts.set(receiptKey(world,key),{world,key,sequence});else recordReceipt(world,key,sequence);},
    latestReceiptIds(world,player,limit=128){limit=Math.max(1,Math.min(128,limit));const rows=receiptLatest.all(world,player,limit),memory=[...dirtyReceipts.values(),...stagedReceipts.values()].filter(r=>r.world===world&&r.key.startsWith(player+':')).sort((a,b)=>b.sequence-a.sequence).map(r=>r.key.slice(player.length+1));return [...new Set([...memory,...rows.map(row=>row.receipt)])].slice(0,limit);},
    transaction,flush,
    close() { clearInterval(checkpoint);flush();db.close(); },
  };
}
