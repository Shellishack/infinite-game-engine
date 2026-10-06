import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createCoopServer } from '../src/co-op-server.js';
import { spend, give } from '../src/core.js';
const definition = { id: 'test', name: 'Test', rulesVersion: 1, defaultView: '2d', supportedViews: ['2d'], adapter: { initial: () => ({ regions: [{ id: 'home', tier: 0 }], entities: [], storage: { ore: 1 } }), act(w, p, a) { if (a.kind === 'take') { spend(w.state.storage, { ore: 1 }); give(p.inventory, { ore: 1 }); } else throw new Error('Bad action'); } } };
function connected(url, session) { return new Promise((resolve, reject) => { const ws = new WebSocket(url); ws.on('open', () => ws.send(JSON.stringify({ type: 'hello', ...session }))); ws.on('error', reject); ws.once('message', data => { const value = JSON.parse(data.toString()); value.type === 'world' ? resolve(ws) : reject(new Error(value.message)); }); }); }
test('four-client authority, contested inventory, receipts, reconnect and durable state', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ig-coop-')); let server;
  try {
    server = createCoopServer({ definition, root, publicDir: root, host: '127.0.0.1', port: 0 }); const address = await server.start();
    const world = server.runtime.create('A shared test frontier'); const players = Array.from({ length: 4 }, (_, i) => server.runtime.join(world.id, `P${i}`));
    assert.throws(() => server.runtime.join(world.id, 'P5'), /four/);
    const clients = []; for (const p of players) clients.push(await connected(`ws://127.0.0.1:${address.port}/play`, { worldId: world.id, token: p.token }));
    server.runtime.act(world.id, players[0].token, 'take-1', { kind: 'take' }); server.runtime.act(world.id, players[0].token, 'take-1', { kind: 'take' });
    assert.throws(() => server.runtime.act(world.id, players[1].token, 'take-2', { kind: 'take' }), /Need/);
    assert.equal(server.runtime.store.load(world.id).players[players[0].id].inventory.ore, 1);
    const view = server.runtime.view(world.id); assert.equal(Object.values(view.players).some(p => p.token), false); assert.equal(view.receipts, undefined);
    assert.throws(() => server.runtime.act(world.id, players[1].token, 'settings', { kind: 'settings', style: 'pixel', enabled: true }), /host/);
    assert.equal(server.runtime.join(world.id, '', players[0].token).id, players[0].id);
    for (const client of clients) client.close(); await server.close();
    server = createCoopServer({ definition, root, publicDir: root, host: '127.0.0.1', port: 0 }); await server.start();
    assert.equal(server.runtime.store.load(world.id).state.storage.ore, 0); assert.equal(Object.keys(server.runtime.store.load(world.id).players).length, 4);
  } finally { await server?.close(); await rm(root, { recursive: true, force: true }); }
});
