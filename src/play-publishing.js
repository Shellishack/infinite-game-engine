import { createHash, createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const api = 'https://androidpublisher.googleapis.com';
const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const scope = 'https://www.googleapis.com/auth/androidpublisher';

async function accessToken(credentialsPath) {
  if (!credentialsPath) throw Error('Set GOOGLE_APPLICATION_CREDENTIALS to a Play-authorized service account key file.');
  const credentials = JSON.parse(await readFile(credentialsPath, 'utf8'));
  if (credentials.type !== 'service_account' || !credentials.client_email || !credentials.private_key) {
    throw Error('Google Play publishing requires a service account credential file.');
  }
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT', ...(credentials.private_key_id ? { kid: credentials.private_key_id } : {}) })}.${encode({
    iss: credentials.client_email, scope, aud: tokenEndpoint, iat: now, exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(credentials.private_key, 'base64url');
  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(30000),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw Error(`Google OAuth failed (${response.status}): ${result.error || 'Missing access token'}`);
  return result.access_token;
}

function playRequest(token) {
  return async (method, path, body) => {
    const binary = Buffer.isBuffer(body);
    const response = await fetch(api + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': binary ? 'application/octet-stream' : 'application/json' }),
      },
      body: body === undefined || binary ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(binary ? 300000 : 60000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw Error(`Google Play ${method} failed (${response.status}): ${result?.error?.message || response.statusText}`);
    return result;
  };
}

export async function publishPlayBundle({ packageName, bundle, track, versionCode, name, notes, credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS }, { request } = {}) {
  if (!/^[A-Za-z][\w]*(?:\.[A-Za-z][\w]*)+$/.test(packageName ?? '')) throw Error('Provide an Android package name.');
  if (!track?.trim()) throw Error('Specify the intended release track.');
  if (!Number.isSafeInteger(versionCode) || versionCode <= 0) throw Error('Provide a positive integer version code.');
  if (typeof bundle !== 'string' || !bundle.toLowerCase().endsWith('.aab')) throw Error('Provide a signed Android App Bundle (.aab).');
  const bytes = await readFile(bundle);
  const digest = createHash('sha256').update(bytes).digest('hex');
  request ??= playRequest(await accessToken(credentialsPath));
  const base = `/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/edits`;
  const edit = await request('POST', base, {});
  const path = `${base}/${encodeURIComponent(edit.id)}`;
  const trackPath = `/tracks/${encodeURIComponent(track)}`;
  let committed = false;
  try {
    const current = await request('GET', `${path}/bundles`);
    const existing = current.bundles?.find(item => Number(item.versionCode) === versionCode);
    if (existing) {
      if (existing.sha256?.toLowerCase() !== digest) throw Error('The version code already belongs to a different bundle. Increment the version code and rebuild.');
    } else {
      const upload = await request('POST', `/upload${path}/bundles?uploadType=media`, bytes);
      if (Number(upload.versionCode) !== versionCode) throw Error(`Uploaded version code ${upload.versionCode} differs from expected ${versionCode}.`);
    }
    const release = { versionCodes: [String(versionCode)], status: 'completed' };
    if (name) release.name = name;
    if (notes) release.releaseNotes = [{ language: 'en-US', text: notes }];
    await request('PUT', path + trackPath, { track, releases: [release] });
    await request('POST', `${path}:validate`);
    await request('POST', `${path}:commit${track === 'production' ? '?changesInReviewBehavior=ERROR_IF_IN_REVIEW' : ''}`);
    committed = true;
    console.log(`Committed ${packageName} version ${versionCode} to ${track}.`);
  } finally {
    if (!committed) {
      try { await request('DELETE', path); } catch (error) { console.warn(`Could not close uncommitted edit: ${error.message}`); }
    }
  }

  const verifyEdit = await request('POST', base, {});
  const verifyPath = `${base}/${encodeURIComponent(verifyEdit.id)}`;
  try {
    const current = await request('GET', verifyPath + trackPath);
    const release = current.releases?.find(item => item.versionCodes?.includes(String(versionCode)));
    if (!release) throw Error('Commit succeeded, but the requested version is not yet listed on the track.');
    return { packageName, track, versionCode, status: release.status, sha256: digest };
  } finally {
    await request('DELETE', verifyPath);
  }
}

export async function inspectPlayTracks({ packageName, credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS }, { request } = {}) {
  if (!/^[A-Za-z][\w]*(?:\.[A-Za-z][\w]*)+$/.test(packageName ?? '')) throw Error('Provide an Android package name.');
  request ??= playRequest(await accessToken(credentialsPath));
  const base = `/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/edits`;
  const edit = await request('POST', base, {});
  const path = `${base}/${encodeURIComponent(edit.id)}`;
  try {
    const result = await request('GET', `${path}/tracks`);
    return { packageName, tracks: (result.tracks ?? []).map(track => ({ track: track.track, releases: track.releases?.map(release => ({ name: release.name, versionCodes: release.versionCodes, status: release.status })) ?? [] })) };
  } finally {
    await request('DELETE', path);
  }
}
export async function runPlayPublishingCli(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    'package': { type: 'string' }, track: { type: 'string' }, 'version-code': { type: 'string' },
    name: { type: 'string' }, notes: { type: 'string' }, credentials: { type: 'string' }, check: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log('Usage: infinite-games publish play <signed.aab> --package <android-package> --track <track> --version-code <code> [--name <name>] [--notes <notes>] [--credentials <service-account.json>]');
    return;
  }
  if (values.check) {
    if (positionals.length) throw Error('Do not supply a bundle when checking tracks.');
    const result = await inspectPlayTracks({ packageName: values.package, credentialsPath: values.credentials });
    console.log(JSON.stringify(result, null, 2));
    return result;
  }
  if (positionals.length !== 1) throw Error('Expected exactly one signed .aab file.');
  const result = await publishPlayBundle({ packageName: values.package, bundle: positionals[0], track: values.track,
    versionCode: Number(values['version-code']), name: values.name, notes: values.notes, credentialsPath: values.credentials });
  console.log(JSON.stringify(result, null, 2));
  return result;
}
