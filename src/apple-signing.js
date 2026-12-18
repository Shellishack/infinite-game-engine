import { sign, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const base = 'https://api.appstoreconnect.apple.com/v1';

export async function appleRequest({ keyId, issuerId, keyPath }) {
  const key = await readFile(keyPath);
  return async (method, path, body) => {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const unsigned = encode({ alg: 'ES256', kid: keyId, typ: 'JWT' }) + '.' +
      encode({ iss: issuerId, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
    const token = unsigned + '.' + sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    const response = await fetch(base + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const message = result?.errors?.map(error => error.code + ': ' + error.detail).join('; ') || response.statusText;
      throw Error('Apple API ' + method + ' ' + path + ' (' + response.status + '): ' + message);
    }
    return result;
  };
}

const exists = path => access(path).then(() => true, () => false);
function openssl(args, options = {}) {
  const result = spawnSync('openssl', args, { ...options, encoding: 'utf8', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('OpenSSL failed: ' + result.stderr);
  return result.stdout;
}

export async function prepareIosSigning({ packageName, appName, outputDir, keyId, issuerId, keyPath }) {
  const directory = resolve(outputDir);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const request = await appleRequest({ keyId, issuerId, keyPath });
  const bundleList = await request('GET', '/bundleIds?filter%5Bidentifier%5D=' + encodeURIComponent(packageName));
  let bundle = bundleList.data.find(item => item.attributes.identifier === packageName);
  if (!bundle) {
    bundle = (await request('POST', '/bundleIds', { data: { type: 'bundleIds',
      attributes: { identifier: packageName, name: appName, platform: 'IOS' },
    } })).data;
  }
  console.log('Registered bundle ID ' + bundle.attributes.identifier);

  const privateKey = join(directory, 'distribution-key.pem');
  const csr = join(directory, 'distribution.csr');
  const certPath = join(directory, 'distribution.cer');
  const certMeta = join(directory, 'certificate.json');
  const profilePath = join(directory, 'distribution.mobileprovision');
  const p12Path = join(directory, 'distribution.p12');
  const passwordPath = join(directory, 'distribution-password.txt');
  if (!await exists(privateKey)) {
    if (await exists(certMeta)) throw Error('Signing private key is missing for the existing certificate.');
    openssl(['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', privateKey]);
  }
  if (!await exists(csr)) openssl(['req', '-new', '-key', privateKey, '-subj', '/CN=' + appName + ' CI', '-out', csr]);

  let certificate;
  if (await exists(certMeta)) {
    const { id } = JSON.parse(await readFile(certMeta, 'utf8'));
    certificate = (await request('GET', '/certificates/' + encodeURIComponent(id))).data;
  } else {
    certificate = (await request('POST', '/certificates', { data: { type: 'certificates',
      attributes: { certificateType: 'DISTRIBUTION', csrContent: await readFile(csr, 'utf8') },
    } })).data;
    await writeFile(certMeta, JSON.stringify({ id: certificate.id }, null, 2), { mode: 0o600 });
  }
  await writeFile(certPath, Buffer.from(certificate.attributes.certificateContent, 'base64'), { mode: 0o600 });
  console.log('Distribution certificate is ready.');

  const profileName = appName + ' GitHub CI';
  const profileList = await request('GET', '/profiles?filter%5Bname%5D=' + encodeURIComponent(profileName));
  let profile;
  for (const item of profileList.data) {
    if (item.attributes.profileState !== 'ACTIVE' || item.attributes.profileType !== 'IOS_APP_STORE' ||
        item.attributes.name !== profileName) continue;
    const linkedBundle = await request('GET', '/profiles/' + item.id + '/bundleId');
    const linkedCerts = await request('GET', '/profiles/' + item.id + '/certificates');
    if (linkedBundle.data.id === bundle.id && linkedCerts.data.some(cert => cert.id === certificate.id)) {
      profile = (await request('GET', '/profiles/' + item.id)).data;
      break;
    }
  }
  if (!profile) {
    profile = (await request('POST', '/profiles', { data: { type: 'profiles',
      attributes: { name: profileName, profileType: 'IOS_APP_STORE' },
      relationships: {
        bundleId: { data: { type: 'bundleIds', id: bundle.id } },
        certificates: { data: [{ type: 'certificates', id: certificate.id }] },
      },
    } })).data;
  }
  await writeFile(profilePath, Buffer.from(profile.attributes.profileContent, 'base64'), { mode: 0o600 });
  const password = await exists(passwordPath) ? await readFile(passwordPath, 'utf8') : randomBytes(32).toString('base64url');
  if (!await exists(passwordPath)) await writeFile(passwordPath, password, { mode: 0o600 });
  const pemPath = join(directory, 'distribution.pem');
  openssl(['x509', '-inform', 'DER', '-in', certPath, '-out', pemPath]);
  openssl(['pkcs12', '-export', '-inkey', privateKey, '-in', pemPath, '-out', p12Path,
    '-certpbe', 'PBE-SHA1-3DES', '-keypbe', 'PBE-SHA1-3DES', '-macalg', 'sha1', '-passout', 'env:INFINITE_P12_PASSWORD'],
    { env: { ...process.env, INFINITE_P12_PASSWORD: password } });
  return { bundleId: bundle.attributes.identifier, profileName: profile.attributes.name, profileUuid: profile.attributes.uuid,
    certificateExpiration: certificate.attributes.expirationDate, profileExpiration: profile.attributes.expirationDate, directory };
}
