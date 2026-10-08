import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {createWindowsInstaller,compareVersions,packagePath,type InstallerManifest,type InstallerIntegration,type InstallerProgress} from '../src/windows-installer.ts';

async function fixture(){
  const root=await mkdtemp(join(tmpdir(),'atlas-unit-')),source=join(root,'source'),target=join(root,'Programs','game'),management=join(root,'cache','game'),saves=join(root,'saved-worlds');
  await mkdir(source,{recursive:true});await mkdir(saves);await writeFile(join(saves,'world.json'),'persistent world');const bytes=Buffer.from('complete packaged app');await writeFile(join(source,'Game.exe'),bytes);await writeFile(join(source,'Setup.exe'),'MZ test setup');
  const manifest:InstallerManifest={format:'infinite-games-atlas-setup',version:1,appId:'games.infinite.test',name:'Test game',appVersion:'1.2.3',executable:'Game.exe',files:[{path:'Game.exe',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}]};
  const control={running:false,failRegistration:false,registered:false};
  const integration:InstallerIntegration={async register(){if(control.failRegistration){control.failRegistration=false;throw Error('Registry failure');}control.registered=true;},async unregister(){control.registered=false;},async shortcuts(){},async isRunning(){return control.running;}};
  const progress:InstallerProgress[]=[];
  const installer=createWindowsInstaller({source,management,defaultTarget:target,protectedPaths:[saves],protectedRoots:[root],manifest,setupExecutable:join(source,'Setup.exe'),integration,progress:event=>progress.push(event)});
  return {root,source,target,management,saves,manifest,control,installer,bytes,progress,cleanup:()=>rm(root,{recursive:true,force:true})};
}
test('manual install, repair and uninstall preserve saves and unmanaged files',async()=>{
  const f=await fixture();try{
    assert.equal((await f.installer.inspect()).installed,false);
    await f.installer.install({location:f.target,startMenu:true,desktop:false});assert.equal(f.control.registered,true);
    await rm(join(f.target,'Game.exe'));assert.equal((await f.installer.inspect()).installed,true);
    await writeFile(join(f.target,'user-note.txt'),'keep this');await f.installer.repair();assert.deepEqual(await readFile(join(f.target,'Game.exe')),f.bytes);
    assert.equal(await readFile(join(f.saves,'world.json'),'utf8'),'persistent world');
    await assert.rejects(f.installer.uninstall(false),/Confirm/);assert.equal(f.control.registered,true);
    await f.installer.uninstall(true);assert.equal(f.control.registered,false);assert.equal((await f.installer.inspect()).installed,false);
    assert.deepEqual(await readdir(f.target),['user-note.txt']);assert.equal(await readFile(join(f.saves,'world.json'),'utf8'),'persistent world');
  }finally{await f.cleanup();}
});
test('a running program, a corrupt package or an unowned directory cannot be overwritten',async()=>{
  const f=await fixture();try{
    await mkdir(f.target,{recursive:true});await writeFile(join(f.target,'personal.txt'),'private');await assert.rejects(f.installer.install({location:f.target,startMenu:true,desktop:false}),/not empty/);await rm(f.target,{recursive:true});
    f.control.running=true;await assert.rejects(f.installer.install({location:f.target,startMenu:true,desktop:false}),/Close/);f.control.running=false;
    await writeFile(join(f.source,'Game.exe'),'tampered');await assert.rejects(f.installer.install({location:f.target,startMenu:true,desktop:false}),/corrupt/);assert.equal(f.control.registered,false);
  }finally{await f.cleanup();}
});
test('failed registration rolls back the replacement and preserves the prior app',async()=>{
  const f=await fixture();try{
    await f.installer.install({location:f.target,startMenu:true,desktop:false});f.control.failRegistration=true;await assert.rejects(f.installer.repair(),/Registry failure/);
    assert.equal((await f.installer.inspect()).installed,true);assert.equal(f.control.registered,true);assert.deepEqual(await readFile(join(f.target,'Game.exe')),f.bytes);
  }finally{await f.cleanup();}
});
test('registered installation can be repaired when its entire application folder is missing',async()=>{
  const f=await fixture();try{await f.installer.install({location:f.target,startMenu:true,desktop:false});await rm(f.target,{recursive:true});assert.equal((await f.installer.inspect()).installed,true);await f.installer.repair();assert.deepEqual(await readFile(join(f.target,'Game.exe')),f.bytes);assert.equal(await readFile(join(f.saves,'world.json'),'utf8'),'persistent world');}finally{await f.cleanup();}
});
test('root, save, traversal and junction targets fail before writes',async()=>{
  const f=await fixture();try{
    await assert.rejects(f.installer.validateTarget(f.root),/root|dedicated/);await assert.rejects(f.installer.validateTarget(f.saves),/dedicated/);assert.throws(()=>packagePath(f.target,'../world.json'),/Invalid/);
    await symlink(f.saves,join(f.root,'linked'),process.platform==='win32'?'junction':'dir');await assert.rejects(f.installer.validateTarget(join(f.root,'linked','child')),/link|junction/);
    assert.equal(compareVersions('1.2.3','1.2.4'),-1);
  }finally{await f.cleanup();}
});
test('progress reports measured stages and completion only after registration succeeds',async()=>{
  const f=await fixture();try{await f.installer.install({location:f.target,startMenu:true,desktop:false});assert.deepEqual([...new Set(f.progress.map(event=>event.stage))],['checking','files','finishing']);assert.ok(f.progress.some(event=>event.stage==='files'&&event.file==='Game.exe'&&event.completed===1&&event.total===1));assert.equal(f.progress.at(-1)!.phase,'Setup complete');f.progress.length=0;f.control.failRegistration=true;await assert.rejects(f.installer.repair(),/Registry failure/);assert.equal(f.progress.at(-1)!.stage,'rollback');assert.ok(!f.progress.some(event=>event.phase==='Setup complete'));f.progress.length=0;await f.installer.uninstall(true);assert.equal(f.progress.at(-1)!.phase,'Uninstall complete');assert.ok(f.progress.every(event=>event.operation==='uninstall'));}finally{await f.cleanup();}
});
