import test from 'node:test';
import assert from 'node:assert/strict';
import { submitAppleRelease } from '../src/apple-publishing.js';

const app = { id: 'app', attributes: { bundleId: 'games.example.test' } };
const build = { id: 'build', attributes: { version: '41', processingState: 'VALID' } };
const version = { id: 'version', attributes: { versionString: '1.2.3', appVersionState: 'PREPARE_FOR_SUBMISSION', releaseType: 'AFTER_APPROVAL' } };

test('Apple production release attaches the exact build and submits a review with automatic release', async () => {
  const calls = [];
  const request = async (method, path, body) => {
    calls.push({ method, path, body });
    if (path.startsWith('/apps?')) return { data: [app] };
    if (path.startsWith('/apps/app/appStoreVersions')) return { data: [version] };
    if (path.startsWith('/builds?')) return { data: [build] };
    if (path === '/appStoreVersions/version/relationships/build') return { data: null };
    if (path.startsWith('/reviewSubmissions?')) return { data: [] };
    if (method === 'POST' && path === '/reviewSubmissions') return { data: { id: 'submission' } };
    if (path === '/reviewSubmissions/submission/items?limit=200') return { data: [] };
    if (method === 'POST' && path === '/reviewSubmissionItems') return { data: { id: 'item' } };
    if (method === 'PATCH' && path === '/reviewSubmissions/submission') return { data: { id: 'submission' } };
    if (method === 'GET' && path === '/reviewSubmissions/submission') return { data: { attributes: { state: 'WAITING_FOR_REVIEW', submittedDate: '2026-12-20' } } };
    throw Error(`Unexpected ${method} ${path}`);
  };
  const result = await submitAppleRelease({ packageName: 'games.example.test', version: '1.2.3', buildNumber: '41' }, { request });
  assert.equal(result.state, 'WAITING_FOR_REVIEW');
  assert.equal(result.releaseType, 'AFTER_APPROVAL');
  assert.ok(calls.some(call => call.method === 'PATCH' && call.body?.data?.id === 'build'));
  assert.ok(calls.some(call => call.method === 'PATCH' && call.body?.data?.attributes?.submitted === true));
});

test('Apple refuses to replace a version already submitted with a different build', async () => {
  const request = async (method, path) => {
    assert.equal(method, 'GET');
    if (path.startsWith('/apps?')) return { data: [app] };
    if (path.startsWith('/apps/app/appStoreVersions')) return { data: [{ ...version, attributes: { ...version.attributes, appVersionState: 'IN_REVIEW' } }] };
    if (path.startsWith('/builds?')) return { data: [build] };
    if (path === '/appStoreVersions/version/relationships/build') return { data: { id: 'other-build' } };
    throw Error(`Unexpected ${method} ${path}`);
  };
  await assert.rejects(submitAppleRelease({ packageName: 'games.example.test', version: '1.2.3', buildNumber: '41' }, { request }), /different build/);
});
