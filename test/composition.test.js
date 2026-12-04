import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompositionCatalog, listCompositionCatalog, checkGameComposition, composeGameDefinition, resolveGameComposition } from '../src/composition.js';
import { createWorldRuntime } from '../src/core.js';
import { createClientRuntime } from '../src/client-runtime.js';

const automation = {
  id: 'automation', version: '1', requires: ['placement'], provides: ['production'], owns: ['power'], actions: ['automation:build'],
  initial: () => ({ machines: 0, output: 0 }),
  act({ state, value, ports, emit }) { ports.place(value.location); state.machines++; state.output++; emit('produced', { amount: 1 }); },
  tick({ state }) { state.output += state.machines; },
  validate(candidate) { assert.equal(candidate.item, 'ore'); },
  publish(state, candidate) { state.output += candidate.amount; },
};
const survival = {
  id: 'survival', version: '1', requires: ['production'], owns: ['needs'], actions: ['survival:eat'], events: ['factory-feeds-survival:delivered'],
  initial: () => ({ supplies: 0, meals: 0 }),
  act({ state }) { assert.ok(state.supplies > 0); state.supplies--; state.meals++; },
  onEvent({ state, event }) { state.supplies += event.payload.amount; },
};
const feedsSurvival = {
  id: 'factory-feeds-survival', version: '1', connects: ['automation', 'survival'], initial: () => ({ deliveries: 0 }),
  onEvent({ state, event, emit }) { if (event.type === 'produced') { state.deliveries += event.payload.amount; emit('delivered', { amount: event.payload.amount }); } },
};
const style = (id, viewMode) => ({
  id, version: '1', viewMode, provides: ['placement'],
  initial: () => ({ regions: [{ id: 'start', name: 'Start' }], entities: [], spatial: { placed: [] } }),
  ports: { place({ spatial }, location) { assert.equal(typeof location, 'string'); spatial.placed.push(location); } },
});
const catalog = createCompositionCatalog({ gameplay: [automation, survival], styles: [style('2d-sideview-tiles', '2d'), style('3d-first-person', '3d')], integrations: [feedsSurvival] });
const manifest = styleId => ({ id: 'frontier', version: '1', gameplay: [
  { id: 'automation', version: '1', role: 'primary' }, { id: 'survival', version: '1', role: 'supporting' },
], style: { id: styleId, version: '1' }, integrations: [{ id: 'factory-feeds-survival', version: '1' }] });
const memoryStore = () => { const worlds = new Map(); return {
  transaction: fn => fn(), load: id => structuredClone(worlds.get(id)), save: world => worlds.set(world.id, structuredClone(world)),
}; };

test('the same gameplay modules run with either spatial style', () => {
  for (const [styleId, view] of [['2d-sideview-tiles', '2d'], ['3d-first-person', '3d']]) {
    const definition = composeGameDefinition(manifest(styleId), catalog);
    const runtime = createWorldRuntime({ definition, store: memoryStore() });
    const world = runtime.create('A mineral world with factory survival');
    const player = runtime.join(world.id, 'Host');
    runtime.act(world.id, player.token, 'build-1', { kind: 'automation:build', location: 'ridge' });
    const current = runtime.view(world.id);
    assert.equal(definition.defaultView, view);
    assert.match(definition.contentContract, /^frontier\/composition-[a-f0-9]{16}$/);
    assert.equal(current.state.modules.automation.machines, 1);
    assert.equal(current.state.integrations['factory-feeds-survival'].deliveries, 1);
    assert.equal(current.state.modules.survival.supplies, 1);
    assert.deepEqual(current.state.spatial.placed, ['ridge']);
    assert.equal(current.composition.style.id, styleId);
    runtime.act(world.id, player.token, 'eat-1', { kind: 'survival:eat' });
    assert.equal(runtime.view(world.id).state.modules.survival.meals, 1);
    runtime.online.set(world.id, new Set([player.id]));
    runtime.tick(world.id, .1);
    assert.equal(runtime.view(world.id).state.modules.automation.output, 2);
  }
});

test('composition checks capabilities, ownership, integrations, and stable versions', () => {
  const choices = listCompositionCatalog(catalog);
  assert.deepEqual(choices.gameplay.map(item => item.id), ['automation', 'survival']);
  assert.deepEqual(choices.styles.map(item => item.id), ['2d-sideview-tiles', '3d-first-person']);
  assert.equal(checkGameComposition(manifest('2d-sideview-tiles'), catalog).status, 'supported');
  assert.match(checkGameComposition({ ...manifest('2d-sideview-tiles'), integrations: [] }, catalog).reason, /unselected event source/);
  assert.throws(() => resolveGameComposition({ ...manifest('2d-sideview-tiles'), integrations: [] }, catalog), /unselected event source/);
  const disconnected = createCompositionCatalog({ gameplay: [automation, { ...survival, events: [] }], styles: [style('2d-sideview-tiles', '2d')] });
  assert.throws(() => resolveGameComposition({ ...manifest('2d-sideview-tiles'), integrations: [] }, disconnected), /integration contracts/);
  const noPlacement = createCompositionCatalog({ gameplay: [automation], styles: [{ ...style('plain', '2d'), provides: [] }] });
  assert.throws(() => resolveGameComposition({ id: 'test', version: '1', gameplay: [{ id: 'automation', version: '1', role: 'primary' }], style: { id: 'plain', version: '1' } }, noPlacement), /missing capability placement/);
  const duplicateOwner = createCompositionCatalog({ gameplay: [automation, { ...survival, owns: ['power'] }], styles: [style('2d-sideview-tiles', '2d')], integrations: [feedsSurvival] });
  assert.throws(() => resolveGameComposition(manifest('2d-sideview-tiles'), duplicateOwner), /multiple owners/);
  assert.throws(() => resolveGameComposition({ ...manifest('2d-sideview-tiles'), style: { id: '2d-sideview-tiles', version: '2' } }, catalog), /Unknown style/);
});

test('failed actions do not commit partial module or spatial changes', () => {
  const broken = { ...automation, act({ state, ports }) { state.machines++; ports.place('ridge'); throw Error('invalid build'); } };
  const local = createCompositionCatalog({ gameplay: [broken], styles: [style('2d-sideview-tiles', '2d')] });
  const definition = composeGameDefinition({ id: 'atomic', version: '1', gameplay: [{ id: 'automation', version: '1', role: 'primary' }], style: { id: '2d-sideview-tiles', version: '1' } }, local);
  const world = { state: definition.adapter.initial('seed'), players: {} }, player = { id: 'host', inventory: {} };
  assert.throws(() => definition.adapter.act(world, player, { kind: 'automation:build' }), /invalid build/);
  assert.equal(world.state.modules.automation.machines, 0);
  assert.deepEqual(world.state.spatial.placed, []);
});

test('generated content is validated and published in its module namespace', () => {
  const definition = composeGameDefinition(manifest('2d-sideview-tiles'), catalog);
  const world = { state: definition.adapter.initial('seed') };
  assert.throws(() => definition.adapter.validate({ modules: { automation: { item: 'free-gold' } } }, world));
  definition.adapter.publish(world, { modules: { automation: { item: 'ore', amount: 3 } } });
  assert.equal(world.state.modules.automation.output, 3);
});

test('saved worlds and clients reject a different style version or selection', () => {
  const store = memoryStore(), twoD = composeGameDefinition(manifest('2d-sideview-tiles'), catalog);
  const worldRuntime = createWorldRuntime({ definition: twoD, store });
  const world = worldRuntime.create('A persistent frontier world'), player = worldRuntime.join(world.id, 'Host');
  const threeD = composeGameDefinition(manifest('3d-first-person'), catalog);
  assert.notEqual(twoD.contentContract, threeD.contentContract);
  const mismatchedRuntime = createWorldRuntime({ definition: threeD, store });
  assert.throws(() => mismatchedRuntime.act(world.id, player.token, 'build', { kind: 'automation:build', location: 'ridge' }), /composition changed/);
  assert.throws(() => createClientRuntime(threeD).receive(worldRuntime.view(world.id)), /Client composition changed/);
});
