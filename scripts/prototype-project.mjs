import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function prototypeProject(name) {
  const workspace = resolve(import.meta.dirname, '../../infinite-games');
  const game = resolve(workspace, 'games', name);
  const adjacentGame = resolve(import.meta.dirname, '../../games', name);
  const sibling = resolve(import.meta.dirname, '../..', name);
  const legacy = resolve(workspace, name);
  return [game, adjacentGame, sibling, legacy].find(existsSync) ?? game;
}
