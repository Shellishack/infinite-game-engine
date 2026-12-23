import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, copyFile, readdir, stat, cp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const capacitorVersion = '8.5.2';

function run(executable, args, cwd) {
  const result = spawnSync(executable, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(executable + ' exited with code ' + result.status);
}

const escapeXml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function plist(values) {
  function encode(value) {
    if (typeof value === 'boolean') return value ? '<true/>' : '<false/>';
    if (typeof value === 'object') return '<dict>' + Object.entries(value).map(([key, item]) =>
      '<key>' + escapeXml(key) + '</key>' + encode(item)).join('') + '</dict>';
    return '<string>' + escapeXml(value) + '</string>';
  }
  return '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0">' + encode(values) + '</plist>\n';
}

export async function buildIosWebApp({ gameCenterPlugin, localNotifications=false, webBuild, icon, packageName, appName, version, buildNumber, teamId, profileName, outputDir, backgroundColor='#1a1218', usesNonExemptEncryption }) {
  if (process.platform !== 'darwin') throw Error('iOS packaging requires a macOS host with Xcode.');
  if (!teamId || !profileName) throw Error('An Apple team ID and installed distribution provisioning profile are required.');
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(version) || !/^\d+$/.test(String(buildNumber))) throw Error('Invalid iOS version or build number.');
  if (!/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(packageName)) throw Error('Invalid iOS bundle identifier.');
  const webFile = resolve(webBuild);
  const iconFile = resolve(icon);
  const output = resolve(outputDir);
  const workspace = await mkdtemp(join(tmpdir(), 'infinite-ios-'));
  const webDir = join(workspace, 'www');
  await mkdir(webDir);
  await mkdir(output, { recursive: true });
  if ((await stat(webFile)).isDirectory()) {
    if (!(await stat(join(webFile, 'index.html'))).isFile()) throw Error('The iOS web build must contain index.html.');
    await cp(webFile, webDir, { recursive: true });
  } else await copyFile(webFile, join(webDir, 'index.html'));
  await writeFile(join(workspace, 'package.json'), JSON.stringify({
    name: 'infinite-ios-build', private: true, version: '1.0.0',
    dependencies: { '@capacitor/core': capacitorVersion, '@capacitor/ios': capacitorVersion, '@capacitor/cli': capacitorVersion, ...(localNotifications?{'@capacitor/local-notifications':'8.3.2'}:{}) },
  }));
  await writeFile(join(workspace, 'capacitor.config.json'), JSON.stringify({
    appId: packageName, appName, webDir: 'www',
    backgroundColor, ios: { contentInset: 'never', backgroundColor, scrollEnabled: false },
  }, null, 2));
  run('npm', ['install', '--no-audit', '--no-fund'], workspace);
  const capacitor = join(workspace, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
  run(process.execPath, [capacitor, 'add', 'ios', '--packagemanager', 'SPM'], workspace);
  run(process.execPath, [capacitor, 'sync', 'ios'], workspace);

  const native = join(workspace, 'ios', 'App');
  if(typeof usesNonExemptEncryption==='boolean'){
    const infoPlist=join(native,'App','Info.plist');
    run('/usr/bin/plutil',['-insert','ITSAppUsesNonExemptEncryption','-bool',String(usesNonExemptEncryption),infoPlist],workspace);
  }
  const appIcon = join(native, 'App', 'Assets.xcassets', 'AppIcon.appiconset');
  await mkdir(appIcon, { recursive: true });
  // Convert through an opaque high-quality JPEG to ensure Apple's required RGB icon.
  const jpeg = join(workspace, 'icon.jpg');
  run('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', 'best', '-z', '1024', '1024', iconFile, '--out', jpeg], workspace);
  run('sips', ['-s', 'format', 'png', jpeg, '--out', join(appIcon, 'AppIcon.png')], workspace);
  await writeFile(join(appIcon, 'Contents.json'), JSON.stringify({
    images: [{ filename: 'AppIcon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
    info: { author: 'xcode', version: 1 },
  }, null, 2));

  // Pin signing and version settings on the app target in the generated Xcode project.
  const project = join(native, 'App.xcodeproj');
  const pbxPath = join(project, 'project.pbxproj');
  let settings = await readFile(pbxPath, 'utf8');
  if (gameCenterPlugin) {
    const app = join(native, 'App');
    const storyboard = join(app, 'Base.lproj', 'Main.storyboard');
    const xml = await readFile(storyboard, 'utf8');
    const updated = xml.replace(/customClass="CAPBridgeViewController"(?: customModule="Capacitor")?/, 'customClass="PlushyBridgeController"');
    if (updated === xml) throw Error('Cannot locate Capacitor bridge controller');
    await writeFile(storyboard, updated);
    // AppDelegate already belongs to the generated target.
    const delegate = join(app, 'AppDelegate.swift');
    await writeFile(delegate, (await readFile(delegate, 'utf8')) + '\n' + gameCenterPlugin);
    await writeFile(join(app, 'App.entitlements'), plist({'com.apple.developer.game-center':true}));
    settings = settings.replaceAll('CODE_SIGN_STYLE = Automatic;', 'CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\nCODE_SIGN_STYLE = Automatic;');
  }
  if (!settings.includes('CODE_SIGN_STYLE = Automatic;')) throw Error('Capacitor template signing settings changed.');
  await writeFile(pbxPath, settings.replaceAll('CODE_SIGN_STYLE = Automatic;',
    'CODE_SIGN_STYLE = Manual;\n\t\t\t\tDEVELOPMENT_TEAM = "' + teamId + '";\n\t\t\t\tCODE_SIGN_IDENTITY = "Apple Distribution";\n\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "' + profileName.replaceAll('"', '\\"') + '";'));
  const archive = join(workspace, 'Game.xcarchive');
  const exportFolder = join(workspace, 'export');
  const exportOptions = join(workspace, 'ExportOptions.plist');
  await writeFile(exportOptions, plist({
    method: 'app-store-connect', destination: 'export', teamID: teamId,
    signingStyle: 'manual', signingCertificate: 'Apple Distribution',
    provisioningProfiles: { [packageName]: profileName }, manageAppVersionAndBuildNumber: false,
    stripSwiftSymbols: true,
  }));
  run('xcodebuild', ['-project', project, '-scheme', 'App', '-configuration', 'Release',
    '-destination', 'generic/platform=iOS', '-archivePath', archive,
    'MARKETING_VERSION=' + version, 'CURRENT_PROJECT_VERSION=' + buildNumber,
    'PRODUCT_BUNDLE_IDENTIFIER=' + packageName, 'archive'], native);
  run('xcodebuild', ['-exportArchive', '-archivePath', archive, '-exportPath', exportFolder,
    '-exportOptionsPlist', exportOptions], native);
  const ipaName = (await readdir(exportFolder)).find(name => name.endsWith('.ipa'));
  if (!ipaName) throw Error('Xcode did not export an IPA.');
  const destination = join(output, packageName + '-' + version + '-' + buildNumber + '.ipa');
  await copyFile(join(exportFolder, ipaName), destination);
  console.log('Signed IPA written to ' + destination);
  return destination;
}
