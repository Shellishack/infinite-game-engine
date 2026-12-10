import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {PNG} from 'pngjs';
import {initializePackaging,collectPackageFiles,readPackagingConfig,checkPackagingEnvironment,validateBundledResources,upgradeWindowsInstaller} from '../src/packaging.js';
import {gameBrandingPlugin,readProjectBranding,writeAndroidBranding,writeElectronBranding} from '../src/branding.js';
import {verificationFingerprint} from '../src/verification.js';
async function project(){const root=await mkdtemp(join(tmpdir(),'ig-package-'));await writeFile(join(root,'package.json'),JSON.stringify({name:'packaging-test',version:'1.2.3'}));return root;}
test('one configured logo drives the favicon, Electron images and Android launcher resources',async()=>{
  const root=await project();
  try {
    const publicDir=join(root,'public'),folder=join(publicDir,'brands');
    await mkdir(folder,{recursive:true});
    const image=new PNG({width:256,height:256});
    for(let pixel=0;pixel<image.data.length;pixel+=4)image.data.set([235,130,79,255],pixel);
    const bytes=PNG.sync.write(image);
    await writeFile(join(folder,'shop.png'),bytes);
    const configFile=join(root,'engine.project.json');
    await writeFile(configFile,JSON.stringify({branding:{directory:'public/brands',icon:'shop.png',androidBackground:'#f1cabe'}}));
    const plugin=gameBrandingPlugin();
    plugin.configResolved({root,publicDir,base:'/game/'});
    const html=plugin.transformIndexHtml('<img src="%GAME_BRAND_ICON%">');
    assert.match(html.html,/src="\/game\/brands\/shop\.png"/);
    assert.equal(html.tags[0].attrs.href,'/game/brands/shop.png');

    const branding=readProjectBranding(root),payload=join(root,'payload'),resources=join(root,'android');
    const [icons]=await Promise.all([writeElectronBranding(branding,payload,'win32'),writeAndroidBranding(branding,resources)]);
    assert.deepEqual(await readFile(join(payload,icons.window)),bytes);
    const ico=await readFile(join(payload,icons.desktop));
    assert.equal(ico.readUInt16LE(2),1);
    assert.equal(ico.readUInt16LE(4),7);
    assert.equal(PNG.sync.read(ico.subarray(ico.readUInt32LE(18),ico.readUInt32LE(18)+ico.readUInt32LE(14))).width,16);

    const standard=PNG.sync.read(await readFile(join(resources,'mipmap-mdpi/ic_launcher.png')));
    const adaptive=PNG.sync.read(await readFile(join(resources,'mipmap-mdpi/ic_launcher_foreground.png')));
    assert.equal(standard.width,48);
    assert.deepEqual([...standard.data.subarray(0,4)],[235,130,79,255]);
    assert.equal(adaptive.width,108);
    assert.equal(adaptive.data[3],0);
    assert.match(await readFile(join(resources,'mipmap-anydpi-v26/ic_launcher.xml'),'utf8'),/@mipmap\/ic_launcher_foreground/);
    assert.match(await readFile(join(resources,'values/ic_launcher_background.xml'),'utf8'),/#f1cabe/);
    const mac=await writeElectronBranding(branding,payload,'darwin');
    assert.equal((await readFile(join(payload,mac.desktop))).subarray(0,4).toString(),'icns');
    await writeFile(configFile,JSON.stringify({branding:{directory:'../brands',icon:'shop.png'}}));
    assert.throws(()=>readProjectBranding(root),/project-relative/);
    await writeFile(configFile,'{}');
    assert.equal(readProjectBranding(root),undefined);
  } finally { await rm(root,{recursive:true,force:true}); }
});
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
