import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';

export function createFileStore(directory) {
  const root = join(directory, 'runs');
  const pathFor = id => join(root, `${id}.json`);
  return {
    async load(id) {
      if (!/^[a-f0-9-]{36}$/.test(id)) return null;
      try { return JSON.parse(await readFile(pathFor(id), 'utf8')); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    },
    async save(run) {
      await mkdir(root, { recursive: true });
      const destination = pathFor(run.id);
      const temp = `${destination}.${process.pid}.tmp`;
      await writeFile(temp, JSON.stringify(run, null, 2));
      await rename(temp, destination);
    },
  };
}
