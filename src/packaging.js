import {readFile, writeFile, mkdir, readdir, lstat, realpath, copyFile, chmod, access, rm, rename} from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import {resolve, join, relative, sep, dirname, basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {buildGamePackage} from './project.js';
import {engineAttribution} from './engine-attribution.js';
import {readProjectBranding, brandingWebPath, writeElectronBranding, writeAndroidBranding} from './branding.js';
import {verifyProjectBuild, requireVerification,runBrowserVerification} from './verification.js';
import {createWorldRuntime} from './core.js';
import {createMemoryWorldStore} from './local-store.js';
import {publishLocalContent,LOCAL_CONTENT_FORMAT} from './local-generation.js';

export const PACKAGING_TEMPLATE_VERSION = 1;
export const PACKAGING_TOOLS = Object.freeze({capacitor:'8.5.2', forge:'8.0.1', electron:'44.6.0', esbuild:'0.28.2',appBuilder:'26.15.3'});
const engineRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configName = 'infinite-package.config.json';
const rule = (ok, message) => {if(!ok) throw new Error(message);};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const writeJson = (path, value) => writeFile(path, JSON.stringify(value, null, 2)+'\n');
const engineMetadataPath = 'infinite-games/engine/attribution.json';
async function writeEngineAttribution(directory) {
  const path = join(directory, engineMetadataPath);
  await mkdir(dirname(path), {recursive:true});
  await writeFile(path, JSON.stringify(engineAttribution, null, 2)+'\n', {flag:'wx'});
}
export async function validateBundledResources(clientDirectory,assets) {
  for(const resource of assets?.resources || []) {
    rule(typeof resource.url==='string'&&/^\/(assets|resources)\/[a-f0-9]{64}\.(png|glb|wav)$/.test(resource.url),'Bootstrap assets require immutable local resource URLs');
    const file=inside(clientDirectory,resource.url.slice(1));
    rule(existsSync(file),'Missing bundled resource: '+resource.url);
    const bytes=await readFile(file);rule(hash(bytes)===resource.hash&&bytes.length===resource.bytes,'Bundled resource hash/size mismatch: '+resource.url);
  }
}
function inside(root, path) {const result = resolve(root, path); rule(result.startsWith(resolve(root)+sep), `Path must stay inside project: ${path}`); return result;}
const banned = /(^|\/)(\.env(?:\..*)?|\.git|\.data|\.infinite-private|node_modules|saves?|credentials\.json|provider-settings\.json|worlds?\.sqlite(?:-.*)?|.*\.(?:jks|keystore|p12|pfx|pem|key))($|\/)/i;
export async function collectPackageFiles(root, paths) {
  const result = new Map(); root = await realpath(root);
  async function visit(path) {
    rule(typeof path === 'string' && !banned.test(path.replaceAll('\\','/')), `Private or undeclared file cannot be packaged: ${path}`);
    const absolute = inside(root, path), stat = await lstat(absolute);
    rule(!stat.isSymbolicLink(), `Package inputs cannot be symlinks: ${path}`);
    rule((await realpath(absolute)).startsWith(root+sep),`Package input resolves outside project: ${path}`);
    let ancestor=dirname(absolute);while(ancestor!==root){rule(!(await lstat(ancestor)).isSymbolicLink(),`Package input crosses a symlink: ${path}`);ancestor=dirname(ancestor);}
    if(stat.isDirectory()) {for(const entry of (await readdir(absolute)).sort()) await visit(join(path,entry));}
    else {rule(stat.isFile(), `Unsupported package input: ${path}`); result.set(path.replaceAll('\\','/'), absolute);}
  }
  for(const path of paths) await visit(path); return result;
}
function run(executable, args, {cwd, env = process.env, capture = false} = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(executable, args, {cwd, env, shell:false, windowsHide:true, stdio:capture?['ignore','pipe','pipe']:'inherit'});
    let output = ''; if(capture) {child.stdout.on('data', bytes => {output += bytes.toString();}); child.stderr.on('data', bytes => {output += bytes.toString();});}
    child.on('error', reject); child.on('close', code => code === 0 ? resolvePromise(output.trim()) : reject(new Error(`${basename(executable)} failed (${code})${capture?': '+output.slice(-1500):''}`)));
  });
}
function npmPath() {
  const path = process.env.npm_execpath || join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
  rule(existsSync(path), 'Run through npm/npx, or set npm_execpath to npm-cli.js'); return path;
}
const npm = (args, options) => run(process.execPath, [npmPath(), ...args], options);
async function addIgnore(root, entries) {
  const path = join(root,'.gitignore'); let text = existsSync(path)?await readFile(path,'utf8'):'';
  for(const entry of entries) if(!text.split(/\r?\n/).includes(entry)) text += '\n'+entry+'\n';
  await writeFile(path,text);
}
export async function readPackagingConfig(projectDir) {
  const root = resolve(projectDir), config = await json(join(root,configName));
  rule(config.version === 1, 'Unsupported packaging config');
  rule(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(config.appId), 'Use a stable reverse-domain application ID');
  rule(typeof config.name === 'string' && config.name.trim() && config.name.length <= 80, 'Application name required');
  rule(/^\d+\.\d+\.\d+$/.test(config.appVersion), 'Application version must be major.minor.patch');
  rule(Number.isInteger(config.androidVersionCode) && config.androidVersionCode > 0 && config.androidVersionCode <= 2100000000, 'Invalid Android version code');
  rule(Array.isArray(config.buildCommand) && config.buildCommand.length && config.buildCommand.every(a => typeof a === 'string'), 'buildCommand must be an argv array');
  rule(Array.isArray(config.content) && Array.isArray(config.serverFiles), 'Declare content and serverFiles explicitly');
  rule(config.clientRunsLocal===undefined||typeof config.clientRunsLocal==='boolean','clientRunsLocal must be true or false');
  for(const path of [config.clientOutput,config.rulesEntry,...config.content,...config.serverFiles,...Object.values(config.icons || {})]) inside(root,path);
  if(config.engineEndpoint) {const endpoint = new URL(config.engineEndpoint); rule(endpoint.protocol === 'https:' && !endpoint.username && !endpoint.password && !endpoint.search && !endpoint.hash, 'Default engine endpoint must be HTTPS without credentials');}
  return config;
}
async function nativePackage(root, target, config) {
  const directory = inside(root, `.infinite-native/${target}`); await mkdir(directory,{recursive:true});
  const tools = target === 'android' ? {'@capacitor/core':PACKAGING_TOOLS.capacitor,'@capacitor/android':PACKAGING_TOOLS.capacitor,'@capacitor/cli':PACKAGING_TOOLS.capacitor, esbuild:PACKAGING_TOOLS.esbuild} :
    {'@electron-forge/cli':PACKAGING_TOOLS.forge,'@electron-forge/maker-base':PACKAGING_TOOLS.forge,'@electron-forge/maker-squirrel':PACKAGING_TOOLS.forge,'@electron-forge/maker-dmg':PACKAGING_TOOLS.forge,'@electron-forge/maker-deb':PACKAGING_TOOLS.forge,'@electron-forge/maker-rpm':PACKAGING_TOOLS.forge,'app-builder-lib':PACKAGING_TOOLS.appBuilder,electron:PACKAGING_TOOLS.electron,esbuild:PACKAGING_TOOLS.esbuild};
  const path = join(directory,'package.json');
  if(!existsSync(path)) await writeJson(path,{name:config.appId.replaceAll('.','-'),productName:config.name,version:config.appVersion,description:config.name,author:config.author || 'Game developer',private:true,type:'module',main:'main.cjs',...(target==='electron'?{dependencies:{'@playwright/test':'1.56.1'}}:{}),devDependencies:tools});
  return directory;
}
export async function initializePackaging({projectDir = process.cwd(), target, install = true} = {}) {
  rule(['android','electron'].includes(target), 'Target must be android or electron');
  const root = resolve(projectDir), packageInfo = await json(join(root,'package.json'));
  if(!existsSync(join(root,configName))) {
    const project = existsSync(join(root,'engine.project.json'))?await json(join(root,'engine.project.json')):{};
    const slug = packageInfo.name.replace(/^@/,'').replace(/[^a-z0-9_]/g,'_');
    await writeJson(join(root,configName), {version:1, appId:`games.infinite.${slug}`,name:packageInfo.productName || packageInfo.name,appVersion:packageInfo.version || '0.1.0',androidVersionCode:1,
      buildCommand:['npm','run','build'],clientOutput:'dist',rulesEntry:project.entrypoints?.rules || 'game/definition.js',
      content:['gameplay.md','engine.project.json','.bootstrap/game-package.json',...(project.bootstrapChunks||[]).map(item=>item.file),...['.bootstrap/logic.json',project.logicSource].filter(path=>path&&existsSync(join(root,path)))],serverFiles:[...new Set([...['app','game','src','skills','server.mjs','server.js'].filter(path=>existsSync(join(root,path))),...Object.values(project.entrypoints||{}),...(project.gameSkills||[])])],icons:{},engineEndpoint:'',android:{format:'apk'},electron:{}});
  }
  const config = await readPackagingConfig(root);
  await addIgnore(root,['/.infinite-private/','/.infinite-native/*/node_modules/','/.infinite-native/*/out/','/.infinite-native/*/payload/','/.infinite-native/android/www/','/.infinite-native/android/android/.gradle/','/.infinite-native/android/android/app/build/','/.infinite-native/android/android/build/','/.infinite-native/android/android/local.properties','/release/']);
  const directory = await nativePackage(root,target,config), metadataPath = join(directory,'template.json');
  if(existsSync(metadataPath)) rule((await json(metadataPath)).version === PACKAGING_TEMPLATE_VERSION, 'Native template upgrade required; preserve extensions and upgrade explicitly');
  else {
    for(const file of target === 'electron'?['main.cjs','server.mjs','forge.config.cjs']:['capacitor.config.json']) {
      const destination = join(directory,file); rule(!existsSync(destination), `Refusing to overwrite existing native file: ${file}`);
      if(file === 'capacitor.config.json') await writeJson(destination,{appId:config.appId, appName:config.name, webDir:'www', android:{allowMixedContent:false}});
      else await copyFile(join(engineRoot,'templates/packaging/electron',file),destination);
    }
    if(target==='electron')await copyFile(join(engineRoot,'templates/packaging/windows/atlas-maker.cjs'),join(directory,'atlas-maker.cjs'));
    await writeJson(metadataPath,{version:PACKAGING_TEMPLATE_VERSION,target,...(target==='electron'?{windowsInstaller:'infinity-atlas-v1'}:{})});
  }
  if(install) {
    await npm(['install','--no-audit','--no-fund'],{cwd:directory});
    if(target === 'android' && !existsSync(join(directory,'android'))) {await mkdir(join(directory,'www'),{recursive:true});await writeFile(join(directory,'www/index.html'),'<!doctype html><title>Build required</title>');await run(process.execPath,[join(directory,'node_modules/@capacitor/cli/bin/capacitor'),'add','android'],{cwd:directory});}
  }
  return {configPath:join(root,configName),nativeDirectory:directory,templateVersion:PACKAGING_TEMPLATE_VERSION,installed:install};
}

/** Explicit migration; preserve developer additions and change only the recognized default maker. */
export async function upgradeWindowsInstaller({projectDir=process.cwd(),install=true}={}){
  const root=resolve(projectDir),directory=join(root,'.infinite-native/electron');
  await readPackagingConfig(root);const metadata=await json(join(directory,'template.json'));
  rule(metadata.version===PACKAGING_TEMPLATE_VERSION,'Native wrapper template is incompatible');
  const mainPath=join(directory,'main.cjs'),forgePath=join(directory,'forge.config.cjs');
  let main=await readFile(mainPath,'utf8'),forge=await readFile(forgePath,'utf8');
  if(!main.includes("process.argv.includes('--infinite-setup')"))main=`if(process.argv.includes('--infinite-setup')){require('./installer-main.cjs').startInstaller().catch(error=>{const {app,dialog}=require('electron');app.whenReady().then(()=>{dialog.showErrorBox('Setup could not start',error.message);app.quit();});});}else{\n${main}\n}\n`;
  if(!forge.includes('new AtlasMaker(')){
    const lines=forge.split(/\r?\n/),at=lines.findIndex(line=>line.includes("name:'@electron-forge/maker-squirrel'")&&line.includes("platforms:['win32']"));
    rule(at>=0,'Custom Windows maker detected. Update forge.config.cjs to AtlasMaker manually; developer configuration was not overwritten.');
    lines[at]="    new AtlasMaker({},['win32']),";forge="const {AtlasMaker}=require('./atlas-maker.cjs');\n"+lines.join('\n');
  }
  if(!forge.includes('windows-builder'))forge=forge.replace('ignore:[','ignore:[/^\\/windows-builder\\.cjs$/,/^\\/atlas-maker\\.cjs$/,/^\\/atlas-installer\\.nsi$/,');
  if(!forge.includes('windows-ui/assets/atlas.ico'))forge=forge.replace('packagerConfig:{','packagerConfig:{...(process.platform===\'win32\'?{icon:path.join(__dirname,\'windows-ui/assets/atlas.ico\')}:{ }),');
  if(!forge.includes('windowsSign:'))forge=forge.replace('packagerConfig:{',"packagerConfig:{...(process.env.INFINITE_WINDOWS_CERTIFICATE?{windowsSign:{certificateFile:process.env.INFINITE_WINDOWS_CERTIFICATE,certificatePassword:process.env.INFINITE_WINDOWS_CERTIFICATE_PASSWORD}}:{}),");
  await writeFile(mainPath,main);await writeFile(forgePath,forge);await copyFile(join(engineRoot,'templates/packaging/windows/atlas-maker.cjs'),join(directory,'atlas-maker.cjs'));
  const path=join(directory,'package.json'),pkg=await json(path);pkg.devDependencies['app-builder-lib']=PACKAGING_TOOLS.appBuilder;pkg.devDependencies['@electron-forge/maker-base']=PACKAGING_TOOLS.forge;await writeJson(path,pkg);
  metadata.windowsInstaller='infinity-atlas-v1';await writeJson(join(directory,'template.json'),metadata);
  if(install)await npm(['install','--no-audit','--no-fund'],{cwd:directory});
  return {target:'electron',windowsInstaller:metadata.windowsInstaller,nativeDirectory:directory};
}
export async function checkPackagingEnvironment({projectDir = process.cwd(),target} = {}) {
  rule(['android','electron'].includes(target), 'Target must be android or electron');
  const root = resolve(projectDir), directory = join(root,'.infinite-native',target), checks = [];
  async function check(name, work) {try {checks.push({name,passed:true,detail:await work()});} catch(error) {checks.push({name,passed:false,detail:error.message});}}
  await check('config',async()=>{const config = await readPackagingConfig(root);return config.appId;});
  await check('node',async()=>{rule(Number(process.versions.node.split('.')[0]) >= 22,'Node 22+ required');return process.version;});
  await check('dependencies',async()=>{rule(existsSync(join(directory,'package-lock.json')), 'Run package init to install and lock target tools');const tools=await json(join(directory,'package.json'));for(const [name,version] of Object.entries(tools.devDependencies)){const installed=await json(join(directory,'node_modules',name,'package.json'));rule(installed.version===version,`${name} version mismatch; run npm ci in native directory`);}return 'Pinned target tools installed';});
  if(target==='android'&&existsSync(join(directory,'node_modules/esbuild/lib/main.js')))await check('portable-rules',async()=>{
    const config=await readPackagingConfig(root),esbuild=await import(pathToFileURL(join(directory,'node_modules/esbuild/lib/main.js')).href);
    const result=await esbuild.build({entryPoints:[inside(root,config.rulesEntry)],bundle:true,platform:'browser',format:'esm',target:'es2022',nodePaths:[join(root,'node_modules'),join(engineRoot,'node_modules')],write:false,logLevel:'silent'});
    rule(!result.warnings.length,'Rules contain unresolved/dynamic dependencies; make the adapter browser-portable');
    return 'Rules dependency graph bundles for browsers without Node polyfills';
  });
  if(target === 'android') {
    await check('java', async()=>{const output = await run(javaTool('java'),['-version'],{capture:true});rule(/version "(?:21|2[2-9]|[3-9]\d)(?:\.|"|\s)/.test(output),'Capacitor 8 needs JDK 21+');return output.split('\n')[0];});
    await check('android-sdk',async()=>{const sdk = sdkRoot();rule(existsSync(join(sdk,'platforms/android-36/android.jar')),'Install Android SDK platform 36');rule(existsSync(join(sdk,'build-tools/36.0.0')),'Install Android build-tools 36.0.0');return sdk;});
    await check('gradle-wrapper',async()=>{rule(existsSync(join(directory,'android/gradlew')), 'Run package init to create Android project');return 'Native Gradle wrapper present';});
  } else {
    if(process.platform === 'linux') for(const tool of ['dpkg','rpmbuild']) await check(tool,()=>run(tool,['--version'],{capture:true}));
    if(process.platform === 'darwin') await check('xcode',()=>run('xcodebuild',['-version'],{capture:true}));
  }
  return {target,platform:process.platform,passed:checks.every(c=>c.passed),checks};
}
function sdkRoot() {const path = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;rule(path && existsSync(path),'Set ANDROID_HOME to the Android SDK directory');return path;}
function javaTool(name) {return process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name;}
async function restrict(path, directory=false) {
  if(process.platform==='win32') {
    const identity=(await run('whoami',[],{capture:true})).trim();
    await run('icacls',[path,'/inheritance:r','/grant:r',`${identity}:${directory?'(OI)(CI)F':'F'}`],{capture:true});
  } else await chmod(path,directory?0o700:0o600);
}
async function assertSigningIgnored(root) {
  // Git's index must not contain anything under this path, even if now ignored.
  await run('git',['rev-parse','--show-toplevel'],{cwd:root,capture:true});
  const tracked = await run('git',['ls-files','--','.infinite-private'],{cwd:root,capture:true});rule(!tracked,'Signing path is tracked by Git; remove it from the index before signing');
  await run('git',['check-ignore','--no-index','.infinite-private/signing/credentials.json'],{cwd:root,capture:true});
}
export async function ensureAndroidSigning(projectDir, config) {
  const root = resolve(projectDir);await assertSigningIgnored(root);
  const directory = join(root,'.infinite-private/signing'), path = join(directory,'credentials.json'), key = join(directory,'release.jks');
  const marker = join(root,'.infinite-native/android/signing-identity.json');
  if(existsSync(path)) {const credentials = await json(path);rule(credentials.appId === config.appId && existsSync(key),'Signing identity missing or changed; restore backup');if(existsSync(marker)){const identity=await json(marker);rule(identity.appId===config.appId&&identity.keystoreHash===hash(await readFile(key)),'Signing keystore identity changed; restore the original backup');}return {...credentials,key};}
  rule(!existsSync(marker) && !existsSync(key), 'Existing signing identity; restore its credentials instead of replacing the key');
  await mkdir(directory,{recursive:true});await restrict(directory,true);
  const password = randomBytes(32).toString('base64url'), credentials={appId:config.appId,alias:'infinite-release',password};
  const temporary = join(directory,'new-release.jks');rule(!existsSync(temporary),'Interrupted signing setup; inspect and recover new-release.jks');
  // Preserve the password before keytool runs, so interrupted creation remains recoverable.
  await writeJson(join(directory,'pending-credentials.json'),credentials);await restrict(join(directory,'pending-credentials.json'));
  await run(javaTool('keytool'),['-genkeypair','-keystore',temporary,'-storetype','JKS','-alias',credentials.alias,'-storepass:env','INFINITE_SIGN_PASSWORD','-keypass:env','INFINITE_SIGN_PASSWORD','-keyalg','RSA','-keysize','3072','-validity','10000','-dname',`CN=${config.appId}`],{env:{...process.env,INFINITE_SIGN_PASSWORD:password},capture:true});
  await rename(temporary,key);await restrict(key);await writeJson(path,credentials);await restrict(path);
  await mkdir(dirname(marker),{recursive:true});await writeJson(marker,{appId:config.appId,keystoreHash:hash(await readFile(key)),createdAt:new Date().toISOString()});
  await rm(join(directory,'pending-credentials.json'),{force:true});
  return {...credentials,key};
}
export async function exportAndroidSigning({projectDir=process.cwd(), destination} = {}) {
  rule(destination,'Provide --destination outside the game project');const root = resolve(projectDir), output=resolve(destination);
  rule(output!==root&&!output.startsWith(root+sep),'Signing backup must be outside the game project');
  await assertSigningIgnored(root);const source=join(root,'.infinite-private/signing');rule(existsSync(join(source,'credentials.json')),'No Android signing credentials to export');
  rule(!existsSync(output),'Backup destination already exists');await mkdir(output,{recursive:true});await restrict(output,true);
  for(const file of ['credentials.json','release.jks']) {await copyFile(join(source,file),join(output,file));await restrict(join(output,file));}
  return {destination:output,containsSecrets:true};
}
async function preparePayload(root, config, destination, target) {
  const manifest = buildGamePackage(root,{verifyOnly:true});
  rule(resolve(root,config.rulesEntry)===resolve(root,manifest.entrypoints.rules),'Packaging rulesEntry must match the engine acceptance rules entry');
  const project = await json(join(root,'engine.project.json'));rule(project.e2e,'Packaging requires an engine acceptance profile');
  try {manifest.endToEnd=requireVerification(root,manifest,project.e2e);}
  catch {
    await verifyProjectBuild(root,manifest);
    manifest.endToEnd=requireVerification(root,manifest,project.e2e);
  }
  await mkdir(join(root,'.bootstrap'),{recursive:true});await writeJson(join(root,'.bootstrap/game-package.json'),manifest);
  const files = await collectPackageFiles(root,[config.clientOutput,...config.content,...config.serverFiles,...Object.values(config.icons||{})]);
  // All bootstrap inputs must survive relocation or loadGameProject will reject them.
  for(const path of Object.keys(manifest.sourceHashes)) rule(files.has(path),`Declare bootstrap source in content/serverFiles: ${path}`);
  for(const item of manifest.bootstrapChunks) rule(files.has(item.file),`Missing bootstrap chunk: ${item.file}`);
  const fingerprint=hash(JSON.stringify(await Promise.all([...files].map(async([path,file])=>[path,hash(await readFile(file))]))));
  await mkdir(destination,{recursive:true});
  // Clear only this known engine-owned payload, after verifying its resolved path.
  rule(destination.startsWith(join(root,'.infinite-native')+sep),'Invalid staging directory');
  for(const entry of await readdir(destination)) await rm(join(destination,entry),{recursive:true,force:true});
  for(const [path,file] of files) {const out=inside(destination,path);await mkdir(dirname(out),{recursive:true});await copyFile(file,out);}
  const sourcePackage=await json(join(root,'package.json'));
  await writeJson(join(destination,'package.json'),{name:sourcePackage.name,version:sourcePackage.version,type:'module',private:true});
  const packaging = join(root,'.infinite-native',target), esbuild = await import(pathToFileURL(join(packaging,'node_modules/esbuild/lib/main.js')).href);
  const nodePaths=[join(root,'node_modules'),join(engineRoot,'node_modules')];
  const bootstrapCandidates=Object.fromEntries(await Promise.all(manifest.bootstrapChunks.map(async item=>[item.target,{...await json(join(root,item.file)),id:item.target}])));
  const art=join(root,'public/assets/manifest.json');
  const metadata={logicModules:manifest.logicModules,rulesVersion:manifest.rulesVersion,contentContract:manifest.contentContract,bootstrapCandidates,gameplay:{text:await readFile(join(root,'gameplay.md'),'utf8'),hash:manifest.gameplayHash},verificationProfile:{...project.e2e,clientOutput:config.clientOutput},...(existsSync(art)?{assets:await json(art)}:{})};
  await validateBundledResources(join(root,config.clientOutput),metadata.assets);
  const loaded=await import(pathToFileURL(join(root,config.rulesEntry)).href);rule(loaded.definition?.adapter,'Rules entry must export definition');
  metadata.bootstrapCandidateVerification={};
  if(Object.keys(bootstrapCandidates).length) {
    const definition={...loaded.definition,...metadata,projectDir:root},runtime=createWorldRuntime({definition,store:createMemoryWorldStore()});
    const world=runtime.create('Packaging bootstrap acceptance world');
    for(const [target,content] of Object.entries(bootstrapCandidates)) {
      publishLocalContent(definition,world,{format:LOCAL_CONTENT_FORMAT,version:1,game:definition.id,rulesVersion:definition.rulesVersion,contentContract:definition.contentContract,target,content,hash:hash(JSON.stringify(content))});
      const result=await runBrowserVerification({projectDir:root,definition,world,target});rule(result?.passed===true,'Bootstrap candidate acceptance failed: '+target);
      metadata.bootstrapCandidateVerification[target]={passed:true,suite:project.e2e.suite,hash:hash(JSON.stringify(content))};
    }
  }
  if(target==='electron') {
    await writeEngineAttribution(destination);
    await copyTree(join(engineRoot,'templates/packaging/windows'),join(packaging,'windows-ui'));
    await esbuild.build({entryPoints:[join(engineRoot,'templates/packaging/windows/installer-main.ts')],outfile:join(packaging,'installer-main.cjs'),bundle:true,platform:'node',format:'cjs',target:'node22',nodePaths,external:['electron','original-fs'],logLevel:'warning'});
    await esbuild.build({entryPoints:[join(engineRoot,'templates/packaging/windows/installer-preload.ts')],outfile:join(packaging,'installer-preload.cjs'),bundle:true,platform:'node',format:'cjs',target:'node22',nodePaths,external:['electron'],logLevel:'warning'});
    await esbuild.build({entryPoints:[join(engineRoot,'templates/packaging/windows/installer-renderer.ts')],outfile:join(packaging,'windows-ui/installer-renderer.js'),bundle:true,platform:'browser',format:'iife',target:'es2022',nodePaths,logLevel:'warning'});
    await esbuild.build({entryPoints:[join(engineRoot,'templates/packaging/windows/build-installer.ts')],outfile:join(packaging,'windows-builder.cjs'),bundle:true,platform:'node',format:'cjs',target:'node22',nodePaths,external:['app-builder-lib/*'],logLevel:'warning'});
    await run(process.execPath,[join(packaging,'windows-builder.cjs'),'--icon'],{cwd:packaging});
    if(config.clientRunsLocal)await rm(join(packaging,'server.bundle.cjs'),{force:true});
    else {
      await esbuild.build({entryPoints:[join(root,config.rulesEntry)],outfile:join(destination,'rules.bundle.mjs'),bundle:true,platform:'node',format:'esm',target:'node22',nodePaths,logLevel:'warning'});
      await esbuild.build({entryPoints:[join(packaging,'server.mjs')],outfile:join(packaging,'server.bundle.cjs'),bundle:true,platform:'node',format:'cjs',target:'node22',nodePaths,alias:{'@infinite-games/engine/packaged-server':join(engineRoot,'src/packaged-server.js')},external:['electron','@playwright/test'],define:{'import.meta.dirname':'__dirname'},logLevel:'warning'});
    }
    const staged=await collectPackageFiles(destination,await readdir(destination));
    const digests=Object.fromEntries(await Promise.all([...staged].map(async([path,file])=>[path,hash(await readFile(file))])));
    await writeJson(join(destination,'packaged-manifest.json'),{version:1,appId:config.appId,clientOutput:config.clientOutput,engine:engineAttribution,acceptance:manifest.endToEnd,files:digests,definition:metadata});
  } else if(config.clientRunsLocal) {
    await writeEngineAttribution(join(packaging,'www'));
  } else {
    const entry=join(packaging,'offline-entry.mjs');
    await writeFile(entry,`import {definition} from ${JSON.stringify(join(root,config.rulesEntry).replaceAll('\\','/'))};\nimport {configurePackagedRuntime} from ${JSON.stringify(join(engineRoot,'client/packaged-runtime.js').replaceAll('\\','/'))};\nconst metadata = await fetch('./infinite-bootstrap.json').then(r=>r.json());\nawait configurePackagedRuntime({definition:{...definition,...metadata},engineEndpoint:${JSON.stringify(config.engineEndpoint)}});\n`);
    await esbuild.build({entryPoints:[entry],outfile:join(packaging,'www/infinite-offline.js'),bundle:true,platform:'browser',format:'esm',target:'es2022',nodePaths,logLevel:'warning'});
    await writeEngineAttribution(join(packaging,'www'));
    await writeJson(join(packaging,'www/infinite-bootstrap.json'),{...metadata,engineAttribution});
    const index=join(packaging,'www/index.html');let html=await readFile(index,'utf8');rule(html.includes('</head>'),'Client output must include an HTML head');
    // A classic bootstrap gates all module entrypoints until local storage is ready.
    await writeFile(join(packaging,'www/infinite-loader.js'),'window.INFINITE_PACKAGED_READY = import("./infinite-offline.js");');
    html=html.replace('</head>','<script src="./infinite-loader.js"></script></head>');
    let moduleIndex=0;const bridges=[];
    html=html.replace(/<script\b([^>]*type=["']module["'][^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/g,(_all,before,url,after)=>{
      const file=`infinite-client-${moduleIndex++}.js`;bridges.push(writeFile(join(packaging,'www',file),`await window.INFINITE_PACKAGED_READY; await import(${JSON.stringify(url)});`));return `<script type="module" src="./${file}"></script>`;
    });
    rule(moduleIndex>0,'Offline packaging requires a module-based client entry');await Promise.all(bridges);
    await writeFile(index,html);
    if(project.e2e.suite==='packaging-fixture') {
      const {verifyPackagingFixture}=await import('./packaging-verification.js');
      const result=await verifyPackagingFixture({projectDir:root,definition:{...loaded.definition,...metadata},publicDir:join(packaging,'www'),offline:true});
      await writeJson(join(packaging,'offline-verification.json'),result);
    }
  }
  return {manifest,fingerprint};
}
async function copyTree(source,destination) {await mkdir(destination,{recursive:true});for(const entry of await readdir(source,{withFileTypes:true})){rule(!entry.isSymbolicLink(),'Staging symlink rejected');if(entry.isDirectory()) await copyTree(join(source,entry.name),join(destination,entry.name));else await copyFile(join(source,entry.name),join(destination,entry.name));}}
export async function buildPackage({projectDir=process.cwd(),target,profile='release',arch=process.arch,format,verifyInstall=false} = {}) {
  rule(['android','electron'].includes(target),'Target must be android or electron');rule(['debug','release'].includes(profile),'Profile must be debug or release');
  rule(['x64','arm64'].includes(arch),'Supported architectures: x64, arm64');
  const root=resolve(projectDir), config=await readPackagingConfig(root), directory=join(root,'.infinite-native',target);
  const lock=join(directory,'.build-lock');await mkdir(directory,{recursive:true});
  try {await mkdir(lock);}catch {throw new Error('Another packaging build is running; inspect .build-lock if a build was interrupted');}
  const output=join(root,'release',target,config.appVersion);let report={format:'infinite-games-package-report',version:1,target,profile,platform:process.platform,arch:target==='android'?'universal':arch,appId:config.appId,appVersion:config.appVersion,artifacts:[],verification:{},tools:PACKAGING_TOOLS,completed:false};
  try {
    rule((await json(join(directory,'template.json'))).version===PACKAGING_TEMPLATE_VERSION,'Initialize or explicitly upgrade the native wrapper');
    const branding=readProjectBranding(root);
    const doctor=await checkPackagingEnvironment({projectDir:root,target});rule(doctor.passed,doctor.checks.filter(c=>!c.passed).map(c=>c.name+': '+c.detail).join('\n'));report.environment=doctor;
    const [command,...args]=config.buildCommand;
    if(command==='npm') await npm(args,{cwd:root});else await run(command,args,{cwd:root});
    if(branding) {
      const iconPath=brandingWebPath(branding,join(root,'public'));
      const builtIcon=inside(inside(root,config.clientOutput),iconPath);
      rule(existsSync(builtIcon) && branding.bytes.equals(await readFile(builtIcon)), 'Web build must include the configured game branding icon: '+iconPath);
    }
    if(target==='android') {const www=join(directory,'www');if(existsSync(www))await rm(www,{recursive:true,force:true});await copyTree(inside(root,config.clientOutput),www);}
    const prepared=await preparePayload(root,config,join(directory,'payload'),target);report.contentFingerprint=prepared.fingerprint;report.verification.acceptance=prepared.manifest.endToEnd;
    const nativePkg=await json(join(directory,'package.json'));nativePkg.version=config.appVersion;nativePkg.productName=config.name;nativePkg.engineAttribution=engineAttribution;await writeJson(join(directory,'package.json'),nativePkg);
    const icons=branding && target==='electron' ? await writeElectronBranding(branding,join(directory,'payload')) : config.icons || {};
    await writeJson(join(directory,'runtime-config.json'),{appId:config.appId,name:config.name,appVersion:config.appVersion,clientOutput:config.clientOutput,icons,engineEndpoint:config.engineEndpoint,engineAttribution,electron:config.electron || {}});
    await mkdir(output,{recursive:true});
    if(target==='electron') {
      if(process.platform==='win32')rule((await json(join(directory,'template.json'))).windowsInstaller==='infinity-atlas-v1','Run infinite-games package upgrade --target electron to replace the legacy Squirrel installer');
      rule(!config.electron?.platform || config.electron.platform===process.platform,'Build desktop artifacts on the matching operating system');
      await run(process.execPath,[join(directory,'node_modules/@electron-forge/cli/dist/electron-forge.js'),'make','--arch',arch],{cwd:directory});
      if(prepared.manifest.gameId==='packaging-fixture') {
        rule(arch===process.arch,'Native smoke requires matching host architecture');
        const app=join(directory,'out',`${config.name}-${process.platform}-${arch}`);
        const executablePath=process.platform==='darwin'?join(app,config.name+'.app','Contents/MacOS',config.name):join(app,config.name+(process.platform==='win32'?'.exe':''));
        report.verification.nativeSmoke=await (await import('./native-electron-verification.js')).verifyElectronFixture({executablePath});
      }
      report.signing={status:process.platform==='win32'&&process.env.INFINITE_WINDOWS_CERTIFICATE||process.platform==='darwin'&&process.env.INFINITE_APPLE_SIGN_IDENTITY?'configured':'unsigned',remaining:process.platform==='linux'?'': 'Public release signing requires externally issued credentials; inspect maker output'};
      if(report.signing.status==='configured'&&process.platform==='win32') {
        const executable=join(directory,'out',`${config.name}-win32-${arch}`,config.name+'.exe');
        const signature=JSON.parse(await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$signature = Get-AuthenticodeSignature -LiteralPath $env:INFINITE_VERIFY_FILE; [pscustomobject]@{status=$signature.Status.ToString();thumbprint=$signature.SignerCertificate.Thumbprint} | ConvertTo-Json -Compress"],{env:{...process.env,INFINITE_VERIFY_FILE:executable},capture:true}));
        rule(signature.status==='Valid','Configured Windows signing did not produce a valid application signature');report.signing={status:'signed',identityFingerprint:signature.thumbprint};
      }
      if(report.signing.status==='configured'&&process.platform==='darwin') {
        const application=join(directory,'out',`${config.name}-darwin-${arch}`,config.name+'.app');
        await run('codesign',['--verify','--deep','--strict',application],{capture:true});
        const identity=await run('codesign',['--display','--verbose=4',application],{capture:true});report.signing={status:'signed',identityFingerprint:hash(identity.split('\n').filter(line=>/^(Authority|TeamIdentifier)=/.test(line)).join('\n')),notarization:process.env.INFINITE_APPLE_ID?'configured':'not-configured'};
      }
      const artifacts=await collectPackageFiles(directory,['out/make']);
      for(const [path,file] of artifacts) {if(process.platform==='win32'&&!path.startsWith('out/make/infinity-atlas/'))continue;if(!/\.(exe|nupkg|dmg|deb|rpm|zip)$/.test(path)&&basename(path)!=='RELEASES')continue;const out=join(output,report.signing.status==='unsigned'?'unsigned':'artifacts',relative('out/make',path));await mkdir(dirname(out),{recursive:true});await copyFile(file,out);report.artifacts.push({path:out,sha256:hash(await readFile(out))});}
      report.verification.nativeSmoke??='not-run';
    } else {
      const capConfig=await json(join(directory,'capacitor.config.json'));rule(!capConfig.server?.url,'Remote application URLs cannot provide offline play');capConfig.appId=config.appId;capConfig.appName=config.name;await writeJson(join(directory,'capacitor.config.json'),capConfig);
      await run(process.execPath,[join(directory,'node_modules/@capacitor/cli/bin/capacitor'),'sync','android'],{cwd:directory});
      if(branding)await writeAndroidBranding(branding,join(directory,'android/app/build/generated/infinite-branding/res'));
      const gradle=join(directory,'android/app/build.gradle');let build=await readFile(gradle,'utf8');build=build.replace(/versionCode\s+\d+/,`versionCode ${config.androidVersionCode}`).replace(/versionName\s+"[^"]+"/,`versionName "${config.appVersion}"`);await writeFile(gradle,build);
      const requested=format || config.android?.format || 'apk';rule(['apk','aab'].includes(requested),'Android format must be apk or aab');rule(profile==='release'||requested==='apk','Debug output supports APK only');
      const task=profile==='debug'?'assembleDebug':requested==='apk'?'assembleRelease':'bundleRelease';
      const android=join(directory,'android');
      const gradleArgs=branding?['-I',join(engineRoot,'templates/packaging/android/branding.init.gradle'),task]:[task];
      if(process.platform==='win32') await run('cmd.exe',['/d','/c','gradlew.bat',...gradleArgs],{cwd:android});else await run('sh',['./gradlew',...gradleArgs],{cwd:android});
      const tools=join(sdkRoot(),'build-tools/36.0.0'), suffix=process.platform==='win32'?'.bat':'';
      const original=join(android,requested==='aab'?'app/build/outputs/bundle/release/app-release.aab':`app/build/outputs/apk/${profile}/app-${profile}${profile==='release'?'-unsigned':''}.apk`);
      const final=join(output,`${config.appId}-${config.appVersion}-${profile}.${requested}`);
      if(profile==='release') {
        const signing=await ensureAndroidSigning(root,config),env={...process.env,INFINITE_SIGN_PASSWORD:signing.password};
        if(requested==='apk') {
          const aligned=join(output,'.aligned.apk');await run(join(tools,'zipalign'+(process.platform==='win32'?'.exe':'')),['-f','-p','4',original,aligned]);
          const signArgs=['sign','--ks',signing.key,'--ks-key-alias',signing.alias,'--ks-pass','env:INFINITE_SIGN_PASSWORD','--key-pass','env:INFINITE_SIGN_PASSWORD','--out',final,aligned];
          if(process.platform==='win32')await run('cmd.exe',['/d','/c',join(tools,'apksigner.bat'),...signArgs],{env});else await run(join(tools,'apksigner'),signArgs,{env});await rm(aligned,{force:true});
        } else {await copyFile(original,final);await run(javaTool('jarsigner'),['-keystore',signing.key,'-storepass:env','INFINITE_SIGN_PASSWORD','-keypass:env','INFINITE_SIGN_PASSWORD',final,signing.alias],{env,capture:true});}
        const certificate=await run(javaTool('keytool'),['-exportcert','-keystore',signing.key,'-alias',signing.alias,'-storepass:env','INFINITE_SIGN_PASSWORD','-rfc'],{env,capture:true});const pem=certificate.match(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/);rule(pem,'Signing certificate unavailable');report.signing={status:'signed',identityFingerprint:hash(Buffer.from(pem[1].replace(/\s/g,''),'base64'))};
      } else {await copyFile(original,final);report.signing={status:'debug-signed'};}
      if(requested==='apk') {
        const verify=['verify','--verbose','--print-certs',final];
        const verified=process.platform==='win32'?await run('cmd.exe',['/d','/c',join(tools,'apksigner.bat'),...verify],{capture:true}):await run(join(tools,'apksigner'),verify,{capture:true});report.verification.signature=verified;
        const badging=await run(join(tools,'aapt'+(process.platform==='win32'?'.exe':'')),['dump','badging',final],{capture:true});rule(badging.includes(`name='${config.appId}'`)&&badging.includes(`versionCode='${config.androidVersionCode}'`)&&badging.includes(`versionName='${config.appVersion}'`),'APK identity/version mismatch');report.verification.identity=true;
        const listing=await run(join(tools,'aapt'+(process.platform==='win32'?'.exe':'')),['list',final],{capture:true});rule(listing.includes('assets/public/index.html')&&(config.clientRunsLocal||listing.includes('assets/public/infinite-offline.js')),'Offline assets missing from APK');report.verification.bundledResources=true;
        rule(listing.split(/\r?\n/).includes(`assets/public/${engineMetadataPath}`),'Engine attribution missing from APK');report.verification.engineAttribution=true;
        if(verifyInstall){await run(join(sdkRoot(),'platform-tools/adb'+(process.platform==='win32'?'.exe':'')),['install','-r',final]);report.verification.installation=true;}else report.verification.installation='not-run: use --verify-install with a connected device';
      } else {const verified=await run(javaTool('jarsigner'),['-J-Duser.language=en','-verify',final],{capture:true});rule(verified.includes('jar verified.'),'AAB signature verification failed');report.verification.signature=true;report.verification.installation='AAB requires device APK generation/store testing';}
      if(requested==='aab') {
        const listing=await run(javaTool('jar'),['tf',final],{capture:true});
        rule(listing.split(/\r?\n/).includes(`base/assets/public/${engineMetadataPath}`),'Engine attribution missing from AAB');report.verification.engineAttribution=true;
      }
      report.artifacts.push({path:final,sha256:hash(await readFile(final))});report.verification.nativeSmoke='not-run';
      const offlineReport=join(directory,'offline-verification.json');if(existsSync(offlineReport))report.verification.offlineBrowser=await json(offlineReport);
    }
    rule(report.artifacts.length,'No distributable artifacts produced');report.completed=true;return report;
  } catch(error) {report.error=error.message;throw error;}
  finally {await mkdir(output,{recursive:true});await writeJson(join(output,'build-report.json'),report);await rm(lock,{recursive:true,force:true});}
}
