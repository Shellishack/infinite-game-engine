import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { appleRequest } from './apple-signing.js';

const query = filters => '?' + new URLSearchParams(filters);
const relation = (type, id) => ({ data: { type, id } });
const record = (type, attributes, relationships) => ({ data: { type, attributes, relationships } });
const patch = (type, id, attributes) => ({ data: { type, id, attributes } });
const editableStates = new Set(['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY']);
const submittedStates = new Set(['WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_DEVELOPER_RELEASE', 'PENDING_APPLE_RELEASE', 'PROCESSING_FOR_APP_STORE', 'READY_FOR_SALE', 'READY_FOR_DISTRIBUTION']);
const stateOf = version => version.attributes.appVersionState ?? version.attributes.appStoreState;

export async function inspectAppleRelease(request, packageName, version, buildNumber) {
  const apps = await request('GET', '/apps' + query({ 'filter[bundleId]': packageName }));
  const app = apps.data.find(item => item.attributes.bundleId === packageName);
  if (!app) throw Error('App Store Connect app not found for ' + packageName);
  const versions = (await request('GET', `/apps/${app.id}/appStoreVersions` + query({ 'filter[platform]': 'IOS', limit: '200' }))).data;
  const builds = (await request('GET', '/builds' + query({ 'filter[app]': app.id, 'filter[version]': buildNumber,
    'filter[preReleaseVersion.version]': version, include: 'preReleaseVersion', limit: '200' }))).data;
  return { app, versions, build: builds.find(item => !item.attributes.expired && item.attributes.version === buildNumber) };
}

export async function submitAppleRelease({ packageName, version, buildNumber, notes, waitMinutes = 45 }, { request, sleep = delay }) {
  let { app, versions, build } = await inspectAppleRelease(request, packageName, version, buildNumber);
  const deadline = Date.now() + waitMinutes * 60_000;
  while (!build || build.attributes.processingState === 'PROCESSING') {
    if (Date.now() >= deadline) throw Error('Timed out waiting for Apple to process the uploaded build. Resume the release using the existing build.');
    await sleep(30_000);
    ({ app, versions, build } = await inspectAppleRelease(request, packageName, version, buildNumber));
  }
  if (build.attributes.processingState !== 'VALID') throw Error('Apple build processing failed: ' + build.attributes.processingState);
  let target = versions.find(item => item.attributes.versionString === version);
  if (target && submittedStates.has(stateOf(target))) {
    const existing = (await request('GET', `/appStoreVersions/${target.id}/relationships/build`)).data;
    if (existing?.id !== build.id) throw Error('This version is already submitted with a different build.');
    if (target.attributes.releaseType !== 'AFTER_APPROVAL') throw Error('This version is already submitted with a different release schedule.');
    return { appId: app.id, versionId: target.id, buildId: build.id, state: stateOf(target), alreadySubmitted: true };
  }
  if (!target) {
    const drafts = versions.filter(item => editableStates.has(stateOf(item)));
    if (drafts.length > 1) throw Error('Multiple editable iOS versions exist. Resolve them in App Store Connect before releasing.');
    if (drafts.length) {
      // Keep first-release metadata, screenshots, and reviewer details on its existing draft.
      target = (await request('PATCH', `/appStoreVersions/${drafts[0].id}`, patch('appStoreVersions', drafts[0].id, { versionString: version, releaseType: 'AFTER_APPROVAL' }))).data;
    } else {
      const latest = versions[0];
      const attributes = { platform: 'IOS', versionString: version, releaseType: 'AFTER_APPROVAL' };
      if (latest?.attributes.copyright) attributes.copyright = latest.attributes.copyright;
      target = (await request('POST', '/appStoreVersions', record('appStoreVersions', attributes, { app: relation('apps', app.id) }))).data;
    }
  }
  if (!editableStates.has(stateOf(target)) && stateOf(target) !== 'READY_FOR_REVIEW') throw Error('iOS version is not editable: ' + stateOf(target));
  if (target.attributes.releaseType !== 'AFTER_APPROVAL') {
    await request('PATCH', `/appStoreVersions/${target.id}`, patch('appStoreVersions', target.id, { releaseType: 'AFTER_APPROVAL' }));
  }
  const linked = (await request('GET', `/appStoreVersions/${target.id}/relationships/build`)).data;
  if (linked?.id !== build.id) await request('PATCH', `/appStoreVersions/${target.id}/relationships/build`, relation('builds', build.id));
  // Apple requires What's New for updates, while the first release carries the existing description.
  const hasReleasedVersion = versions.some(item => item.id !== target.id && ['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION', 'REMOVED_FROM_SALE', 'DEVELOPER_REMOVED_FROM_SALE'].includes(stateOf(item)));
  if (hasReleasedVersion && notes) {
    const localizations = (await request('GET', `/appStoreVersions/${target.id}/appStoreVersionLocalizations?limit=200`)).data;
    if (!localizations.length) throw Error('The new version is missing App Store localization metadata. Complete the listing in App Store Connect.');
    for (const localization of localizations) await request('PATCH', `/appStoreVersionLocalizations/${localization.id}`, patch('appStoreVersionLocalizations', localization.id, { whatsNew: notes }));
  }
  const drafts = (await request('GET', '/reviewSubmissions' + query({ 'filter[app]': app.id, 'filter[platform]': 'IOS', 'filter[state]': 'READY_FOR_REVIEW', limit: '200' }))).data;
  let submission;
  for (const draft of drafts) {
    const items = (await request('GET', `/reviewSubmissions/${draft.id}/items?limit=200`)).data;
    if (items.some(item => item.relationships?.appStoreVersion?.data?.id === target.id)) { submission = draft; break; }
    if (!items.length && !submission) submission = draft;
  }
  if (!submission) submission = (await request('POST', '/reviewSubmissions', record('reviewSubmissions', { platform: 'IOS' }, { app: relation('apps', app.id) }))).data;
  const items = (await request('GET', `/reviewSubmissions/${submission.id}/items?limit=200`)).data;
  if (items.some(item => item.relationships?.appStoreVersion?.data?.id !== target.id)) throw Error('Existing review submission has other items. Review them in App Store Connect.');
  if (!items.length) await request('POST', '/reviewSubmissionItems', record('reviewSubmissionItems', undefined, {
    reviewSubmission: relation('reviewSubmissions', submission.id), appStoreVersion: relation('appStoreVersions', target.id)
  }));
  await request('PATCH', `/reviewSubmissions/${submission.id}`, patch('reviewSubmissions', submission.id, { submitted: true }));
  const verified = (await request('GET', `/reviewSubmissions/${submission.id}`)).data;
  if (!verified.attributes.submittedDate && !['WAITING_FOR_REVIEW', 'IN_REVIEW', 'COMPLETE'].includes(verified.attributes.state)) throw Error('Apple has not confirmed review submission: ' + verified.attributes.state);
  return { appId: app.id, versionId: target.id, buildId: build.id, submissionId: submission.id, state: verified.attributes.state, releaseType: 'AFTER_APPROVAL' };
}

export async function runApplePublishingCli(argv) {
  const { values } = parseArgs({ args: argv, options: { package: { type: 'string' }, version: { type: 'string' }, 'build-number': { type: 'string' },
    notes: { type: 'string' }, 'key-path': { type: 'string' }, check: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help) { console.log('Usage: infinite-games publish apple --package <bundle-id> --version <marketing-version> --build-number <number> --key-path <AuthKey.p8> [--notes <text>] [--check]'); return; }
  const packageName = values.package, version = values.version, buildNumber = values['build-number'];
  if (!packageName || !/^\d+\.\d+(?:\.\d+)?$/.test(version ?? '') || !/^\d+$/.test(buildNumber ?? '')) throw Error('Provide a bundle ID, numeric marketing version and build number.');
  const keyId = process.env.APPLE_KEY_ID, issuerId = process.env.APPLE_ISSUER_ID;
  if (!keyId || !issuerId || !values['key-path']) throw Error('Provide APPLE_KEY_ID, APPLE_ISSUER_ID and --key-path.');
  const request = await appleRequest({ keyId, issuerId, keyPath: values['key-path'] });
  if (values.check) {
    const { app, versions, build } = await inspectAppleRelease(request, packageName, version, buildNumber);
    console.log(JSON.stringify({ appId: app.id, versions: versions.map(item => ({ version: item.attributes.versionString, state: stateOf(item) })), build: build ? { id: build.id, state: build.attributes.processingState } : null }));
    return;
  }
  const result = await submitAppleRelease({ packageName, version, buildNumber, notes: values.notes }, { request });
  console.log(JSON.stringify(result, null, 2));
}
