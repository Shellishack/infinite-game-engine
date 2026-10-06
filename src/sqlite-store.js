import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function createSqliteStore(root) {
  mkdirSync(root, { recursive: true });
  const db = new DatabaseSync(join(root, 'worlds.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS worlds(id TEXT PRIMARY KEY, game TEXT NOT NULL, updated TEXT NOT NULL, data TEXT NOT NULL)');
  let inTransaction = false;
  return {
    load(id) { const row = db.prepare('SELECT data FROM worlds WHERE id=?').get(id); return row ? JSON.parse(row.data) : null; },
    save(world) { db.prepare('INSERT INTO worlds VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,data=excluded.data').run(world.id, world.game, new Date().toISOString(), JSON.stringify(world)); },
    list() { return db.prepare('SELECT id,game,updated FROM worlds ORDER BY updated DESC').all(); },
    transaction(work) { if (inTransaction) return work(); db.exec('BEGIN IMMEDIATE'); inTransaction = true; try { const result = work(); if (result?.then) throw new Error('Transactions must be synchronous'); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } finally { inTransaction = false; } },
    close() { db.close(); },
  };
}
