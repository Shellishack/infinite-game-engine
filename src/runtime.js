import { randomUUID } from 'node:crypto';
import { stableHash, seededRandom } from './random.js';

export function createGameEngine({ adapter, store, harness, skill,gameplay }) {
  if (!adapter || !store || !harness || !skill) throw new Error('Engine requires an adapter, store, harness, and skill');
  const locks = new Map();
  async function locked(id, work) {
    const prior = locks.get(id) || Promise.resolve();
    const next = prior.catch(() => {}).then(work);
    locks.set(id, next);
    try { return await next; } finally { if (locks.get(id) === next) locks.delete(id); }
  }
  async function generate(run) {
    const context = {...adapter.generationContext(run),...(gameplay?{gameplay}:{})};
    const procedural = () => adapter.procedural(run, seededRandom(`${run.id}:${run.revision}:${JSON.stringify(context)}`));
    let candidate, source = 'procedural', issue = null;
    if (harness.generationAvailable) {
      try {
        candidate = await harness.generate({ skill, context });
        adapter.validate(candidate, run);
        source = 'model';
      } catch (error) { issue = error.message; candidate = null; }
    }
    if (!candidate) candidate = procedural();
    adapter.validate(candidate, run);
    run.content = candidate;
    run.contentSource = source;
    run.contentIssue = issue;
    run.contentKey = stableHash(`${run.id}:${run.revision}:${JSON.stringify(context)}`);
    run.revision++;
    run.updatedAt = new Date().toISOString();
    await store.save(run);
    return run;
  }
  return {
    async start({ seed, vibe = 'balanced' }) {
      if (typeof seed !== 'string' || seed.trim().length < 8 || seed.length > 700) throw new Error('Write a seed prompt between 8 and 700 characters.');
      if (typeof vibe !== 'string' || vibe.length > 40) throw new Error('Invalid vibe');
      const run = { id: randomUUID(), game: adapter.id, seed: seed.trim(), vibe, revision: 0, createdAt: new Date().toISOString(), state: adapter.initial({ seed: seed.trim(), vibe }) };
      return generate(run);
    },
    async get(id) { const run = await store.load(id); return run?.game === adapter.id ? run : null; },
    async act(id, action) {
      return locked(id, async () => {
        const run = await store.load(id);
        if (!run || run.game !== adapter.id) throw new Error('Run not found');
        if (!action || typeof action !== 'object') throw new Error('Invalid action');
        const result = await adapter.act(run, action, { decide: input => harness.decide(input) });
        if (result.generate) return generate(run);
        run.revision++;
        run.updatedAt = new Date().toISOString();
        await store.save(run);
        return run;
      });
    },
    status() { return { game: adapter.id, generation: harness.generationAvailable ? 'model-enabled' : 'procedural', decisions: harness.decisionAvailable ? 'jev-enabled' : 'rules-only' }; },
  };
}
