import { resolve } from 'node:path';
import { loadGameProject } from './project.js';
import { createContentHarness, createProcessHarness } from './jobs.js';
import { createChunkLibrary } from './chunk-library.js';

/** Shared Node bootstrap: Markdown/skills supply generation intent; code owns chunk lifecycle. */
export async function bootstrapGameEngine({ definition, projectDir = process.cwd(), dataDir, harness, validateContent, validationWorld, verifyCandidate } = {}) {
  if (!definition?.adapter) throw new Error('A game definition and adapter are required');
  const loaded = loadGameProject({ ...definition }, { projectDir });
  const connected = harness || (process.env.INFINITE_HARNESS_EXECUTABLE
    ? createProcessHarness({ executable: process.env.INFINITE_HARNESS_EXECUTABLE, args: JSON.parse(process.env.INFINITE_HARNESS_ARGS || '[]'), capabilities: (process.env.INFINITE_HARNESS_CAPABILITIES || 'content').split(',').map(value => value.trim()) })
    : createContentHarness());
  const validator = validateContent || (loaded.adapter.validateChunk
    ? (content, context) => loaded.adapter.validateChunk(content, context)
    : (content) => {
      if (validationWorld === undefined) throw new Error('Chunk authoring requires validateContent, adapter.validateChunk, or an entry validationWorld');
      return loaded.adapter.validate(content, structuredClone(validationWorld));
    });
  const chunks = await createChunkLibrary({ root: resolve(dataDir || resolve(projectDir, '.data'), 'chunks'), game: loaded.id, gameplay: loaded.gameplay, rulesVersion: loaded.rulesVersion, contentContract: loaded.contentContract, skill: loaded.skill || '', harness: connected, validateContent: validator, verifyCandidate });
  return { definition: loaded, harness: connected, chunks };
}
