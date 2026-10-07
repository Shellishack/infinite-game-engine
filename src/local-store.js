import {copy, requireRule} from './core.js';

/** Synchronous reducer store. The enclosing transport commits its snapshot atomically. */
export function createMemoryWorldStore(initial = []) {
  let worlds = new Map(initial.map(w => [w.id, copy(w)]));
  return {
    load: id => worlds.has(id) ? copy(worlds.get(id)) : null,
    save: world => worlds.set(world.id, copy(world)),
    list: () => [...worlds.values()].map(w => ({id:w.id, game:w.game})),
    snapshot: () => [...worlds.values()].map(copy),
    replace: snapshot => { worlds = new Map(snapshot.map(w => [w.id, copy(w)])); },
    transaction(work) {
      const previous = this.snapshot();
      try { const result = work(); requireRule(!result?.then, 'Reducer transactions must be synchronous'); return result; }
      catch (error) { this.replace(previous); throw error; }
    },
  };
}

/** One IndexedDB transaction persists a complete world plus receipts and pending jobs. */
export async function openLocalWorldStore(name, {indexedDB = globalThis.indexedDB} = {}) {
  requireRule(indexedDB, 'IndexedDB is required for durable offline play');
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('infinite-games:' + name, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('worlds')) database.createObjectStore('worlds', {keyPath:'id'});
      if (!database.objectStoreNames.contains('resources')) database.createObjectStore('resources', {keyPath:'hash'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close another game window to upgrade the save database'));
  });
  db.onversionchange = () => db.close();
  function transaction(names, mode, work) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(names, mode); let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Offline save transaction aborted'));
      try { work(tx, value => {result = value;}); } catch (error) {tx.abort(); reject(error);}
    });
  }
  return {
    list: () => transaction(['worlds'], 'readonly', (tx, done) => {const request = tx.objectStore('worlds').getAll(); request.onsuccess = () => done(request.result);}),
    async commit(worlds) {
      await transaction(['worlds'], 'readwrite', tx => {
        const store = tx.objectStore('worlds');
        for (const world of worlds) {requireRule(world.version === 1, 'Unsupported save schema; migration required'); store.put(copy(world));}
      });
    },
    resource: hash => transaction(['resources'], 'readonly', (tx, done) => {const request = tx.objectStore('resources').get(hash); request.onsuccess = () => done(request.result?.blob || null);}),
    saveResource: (hash, blob) => transaction(['resources'], 'readwrite', tx => tx.objectStore('resources').put({hash, blob})),
    close: () => db.close(),
  };
}
