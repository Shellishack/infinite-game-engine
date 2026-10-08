import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {initializePackaging,collectPackageFiles,readPackagingConfig,checkPackagingEnvironment,validateBundledResources,upgradeWindowsInstaller} from '../src/packaging.js';
import {verificationFingerprint} from '../src/verification.js';
async function project(){const root=await mkdtemp(join(tmpdir(),'ig-package-'));await writeFile(join(root,'package.json'),JSON.stringify({name:'packaging-test',version:'1.2.3'}));return root;}
test('missing or corrupt bootstrap media cannot become an offline release',async()=>{
  const root=await project();try{const bytes=Buffer.from('immutable-resource'),hash=createHash('sha256').update(bytes).digest('hex'),assets={resources:[{url:`/assets/${hash}.png`,hash,bytes:bytes.length}]};await assert.rejects(validateBundledResources(root,assets),/Missing/);await mkdir(join(root,'assets'));await writeFile(join(root,assets.resources[0].url.slice(1)),bytes);await validateBundledResources(root,assets);await writeFile(join(root,assets.resources[0].url.slice(1)),'corrupted');await assert.rejects(validateBundledResources(root,assets),/mismatch/);}finally{await rm(root,{recursive:true,force:true});}
});
test('acceptance fingerprints the configured client output rather than a stale dist directory',async()=>{
  const root=await project();try{await mkdir(join(root,'web-build'));await writeFile(join(root,'infinite-package.config.json'),JSON.stringify({clientOutput:'web-build'}));const before=verificationFingerprint(root,{});await writeFile(join(root,'web-build/index.html'),'changed compiled client');assert.notEqual(verificationFingerprint(root,{}),before);}finally{await rm(root,{recursive:true,force:true});}
});
test('initialization is repeatable and preserves native extensions/configuration',async()=>{
  const root=await project();try{
    await initializePackaging({projectDir:root,target:'electron',install:false});
    const config=await readPackagingConfig(root);assert.equal(config.appVersion,'1.2.3');
    const entry=join(root,'.infinite-native/electron/main.cjs');await writeFile(entry,'// developer extension');
    await initializePackaging({projectDir:root,target:'electron',install:false});assert.equal(await readFile(entry,'utf8'),'// developer extension');
    assert.match(await readFile(join(root,'.gitignore'),'utf8'),/\.infinite-private/);
    await initializePackaging({projectDir:root,target:'android',install:false});assert.equal((await readPackagingConfig(root)).appId,config.appId);
    const doctor=await checkPackagingEnvironment({projectDir:root,target:'electron'});assert.equal(doctor.passed,false);assert.match(doctor.checks.find(c=>c.name==='dependencies').detail,/init/);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('package collection rejects private paths, traversal and symlinks',async()=>{
  const root=await project();try{
    await mkdir(join(root,'assets'));await writeFile(join(root,'assets/sprite.png'),'asset');
    assert.equal((await collectPackageFiles(root,['assets'])).size,1);
    await assert.rejects(collectPackageFiles(root,['../outside']),/inside/);
    await assert.rejects(collectPackageFiles(root,['.infinite-private']),/Private/);
    await writeFile(join(root,'assets/key.pem'),'private');await assert.rejects(collectPackageFiles(root,['assets']),/Private/);
    await rm(join(root,'assets/key.pem'));
    // Directory junctions exercise the same rejection on Windows without symlink privilege.
    await symlink(join(root,'assets'),join(root,'linked'),process.platform==='win32'?'junction':'dir');
    await assert.rejects(collectPackageFiles(root,['linked']),/symlink/);
    await assert.rejects(collectPackageFiles(root,['linked/sprite.png']),/symlink/);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('Atlas upgrade adds the new maker without removing native developer additions',async()=>{
  const root=await project();try{await initializePackaging({projectDir:root,target:'electron',install:false});const file=join(root,'.infinite-native/electron/main.cjs');await writeFile(file,(await readFile(file,'utf8'))+'\n// game-owned addition\n');await upgradeWindowsInstaller({projectDir:root,install:false});assert.match(await readFile(file,'utf8'),/game-owned addition/);assert.match(await readFile(join(root,'.infinite-native/electron/forge.config.cjs'),'utf8'),/AtlasMaker/);}finally{await rm(root,{recursive:true,force:true});}
});
