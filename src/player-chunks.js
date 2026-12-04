/** Create on the trusted server after authenticating the player; never accept owner from request JSON. */
export function createPlayerChunkLibrary(chunks, { owner } = {}) {
  if (typeof owner !== 'string' || !owner || owner.length > 100) throw new Error('Authenticated player owner is required');
  return Object.freeze({
    async options(slot) {
      return (await chunks.compare(slot)).filter(item => item.approved).map(({ revision, slot, content, hash }) => ({ revision, slot, content, hash }));
    },
    save: (name, selections) => chunks.saveSelection(name, { owner, selections }),
    list: () => chunks.listSelections(owner),
    async load(name) {
      const saved = await chunks.restoreSelection(name, { owner });
      const content = {};
      for (const [slot, revision] of Object.entries(saved.selections)) content[slot] = await chunks.loadChunk(slot, { revision });
      return { ...saved, chunks: content };
    },
    share: (name, metadata) => chunks.exportSelection(name, { owner, metadata }),
  });
}
