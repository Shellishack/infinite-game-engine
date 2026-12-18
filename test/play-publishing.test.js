import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishPlayBundle } from '../src/play-publishing.js';

test('Play publishing validates and commits only the requested track, then verifies the version', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'play-publish-'));
  try {
    const bundle = join(dir, 'release.aab');
    await writeFile(bundle, 'test bundle');
    const calls = [];
    const request = async (method, path, body) => {
      calls.push([method, path, body]);
      if (method === 'POST' && path.endsWith('/edits')) return { id: `edit-${calls.length}` };
      if (method === 'GET' && path.endsWith('/bundles')) return { bundles: [] };
      if (path.startsWith('/upload/')) return { versionCode: 40 };
      if (method === 'GET' && path.endsWith('/tracks/internal')) return { releases: [{ versionCodes: ['40'], status: 'completed' }] };
      return {};
    };
    const result = await publishPlayBundle({ packageName: 'games.test.example', bundle, track: 'internal', versionCode: 40 }, { request });
    const update = calls.find(([method]) => method === 'PUT');
    assert.ok(update[1].endsWith('/tracks/internal'));
    assert.deepEqual(update[2], { track: 'internal', releases: [{ versionCodes: ['40'], status: 'completed' }] });
    assert.ok(calls.findIndex(([, path]) => path.endsWith(':validate')) < calls.findIndex(([, path]) => path.endsWith(':commit')));
    assert.equal(result.status, 'completed');
    assert.equal(calls.at(-1)[0], 'DELETE');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a version mismatch abandons the upload edit before a track update', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'play-publish-'));
  try {
    const bundle = join(dir, 'release.aab');
    await writeFile(bundle, 'test bundle');
    const calls = [];
    const request = async (method, path) => {
      calls.push([method, path]);
      if (path.endsWith('/edits')) return { id: 'edit' };
      if (path.endsWith('/bundles')) return { bundles: [] };
      if (path.startsWith('/upload/')) return { versionCode: 39 };
      return {};
    };
    await assert.rejects(publishPlayBundle({ packageName: 'games.test.example', bundle, track: 'internal', versionCode: 40 }, { request }), /differs from expected/);
    assert.ok(!calls.some(([method]) => method === 'PUT'));
    assert.equal(calls.at(-1)[0], 'DELETE');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
