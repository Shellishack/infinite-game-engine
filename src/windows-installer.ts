import * as standardFs from 'node:fs/promises';
import {resolve,join,dirname,relative,sep,parse,isAbsolute} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

export interface InstallerFile {path:string;sha256:string;bytes:number}
export interface InstallerManifest {format:'infinite-games-atlas-setup';version:1;appId:string;name:string;appVersion:string;executable:string;files:InstallerFile[]}
export interface InstallRecord {appId:string;location:string;version:string;owner:string;startMenu:boolean;desktop:boolean;files?:InstallerFile[]}
export interface InstalledMarker extends InstallRecord {files:InstallerFile[]}
export interface InstallerProgress {operation:'install'|'repair'|'uninstall';stage:'checking'|'files'|'finishing'|'rollback';phase:string;completed:number;total:number;file?:string}
export interface InstallerIntegration {
  register(record:InstallRecord,cachedSetup:string):Promise<void>;
  unregister(record:InstallRecord):Promise<void>;
  shortcuts(record:InstallRecord,executable:string,remove:boolean):Promise<void>;
  isRunning(executable:string):Promise<boolean>;
  legacy?():Promise<{location:string;uninstaller:string}|null>;
  removeLegacy?(location:string):Promise<void>;
}
export interface InstallerOptions {source:string;management:string;defaultTarget:string;protectedPaths:string[];protectedRoots?:string[];manifest:InstallerManifest;setupExecutable?:string;integration:InstallerIntegration;filesystem?:typeof standardFs;progress?:(message:InstallerProgress)=>void}
function check(condition:unknown,message:string):asserts condition {if(!condition)throw Error(message);}
const normalize=(path:string)=>resolve(path).toLowerCase();
const same=(a:string,b:string)=>normalize(a)===normalize(b);
const within=(root:string,path:string)=>same(root,path)||normalize(path).startsWith(normalize(root)+sep);
const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const markerName='.infinite-install.json';
export function packagePath(root:string,path:string){check(typeof path==='string'&&path.length>0&&!isAbsolute(path)&&!path.split(/[\\/]/).some(part=>['..','.',''].includes(part))&&!path.includes(':'),'Invalid installer file path');const result=resolve(root,path);check(within(root,result)&&!same(root,result),'Installer file escapes package');return result;}
export function compareVersions(left:string,right:string){const parseVersion=(input:string)=>{check(/^\d+\.\d+\.\d+$/.test(input),'Invalid application version');return input.split('.').map(Number);};const a=parseVersion(left),b=parseVersion(right);for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i]?1:-1;return 0;}

export function createWindowsInstaller(options:InstallerOptions){
  // Electron transparently treats app.asar as a directory. The installer must
  // copy/hash it as a physical file through original-fs, supplied by the host.
  const filesystem=options.filesystem||standardFs;
  const {readFile,writeFile,mkdir,readdir,lstat,copyFile,rename,rm,rmdir,unlink}=filesystem;
  async function exists(path:string){try{await lstat(path);return true;}catch(error:any){if(error.code==='ENOENT')return false;throw error;}}
  async function json<T>(path:string):Promise<T>{return JSON.parse(await readFile(path,'utf8'));}
  async function atomic(path:string,value:unknown){await mkdir(dirname(path),{recursive:true});const temporary=path+'.'+randomUUID()+'.tmp';await writeFile(temporary,JSON.stringify(value,null,2)+'\n');await rename(temporary,path);}
  async function rejectLinks(path:string){let cursor=resolve(path);while(cursor!==dirname(cursor)){if(await exists(cursor))check(!(await lstat(cursor)).isSymbolicLink(),'Installation paths cannot cross a symlink or junction');cursor=dirname(cursor);}}
  const {manifest,integration}=options,source=resolve(options.source),management=resolve(options.management),recordPath=join(management,'installation.json'),cachedSetup=join(management,'AtlasSetup.exe');
  check(manifest.format==='infinite-games-atlas-setup'&&manifest.version===1&&/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(manifest.appId),'Invalid installer manifest');
  check(manifest.files.length>0&&manifest.files.some(file=>file.path===manifest.executable),'Installer payload is missing its application executable');
  const paths=new Set<string>();for(const file of manifest.files){packagePath(source,file.path);check(/^[a-f0-9]{64}$/.test(file.sha256)&&Number.isSafeInteger(file.bytes)&&file.bytes>=0&&!paths.has(file.path),'Invalid or duplicate payload file');paths.add(file.path);}
  let busy=false;
  async function validateTarget(location:string){
    check(typeof location==='string'&&isAbsolute(location),'Choose an absolute installation folder');const target=resolve(location);
    check(target!==parse(target).root&&target.length>parse(target).root.length+3,'Cannot install into a drive root');
    for(const protectedPath of [source,management,...options.protectedPaths])check(!within(protectedPath,target)&&!within(target,protectedPath),'Choose a dedicated folder outside the source, saves, system folders and installer cache');
    for(const root of options.protectedRoots||[])check(!within(target,root),'Cannot install directly into a user or application-data root');
    await rejectLinks(target);return target;
  }
  async function inspect(){
    if(!await exists(recordPath)){const legacy=await integration.legacy?.();return {installed:false,name:manifest.name,appVersion:manifest.appVersion,defaultTarget:options.defaultTarget,legacy:legacy||null};}
    const record=await json<InstallRecord>(recordPath);check(record.appId===manifest.appId&&typeof record.owner==='string','Installer registration belongs to another application');
    const target=await validateTarget(record.location);
    if(!await exists(target))return {installed:true,name:manifest.name,appVersion:manifest.appVersion,location:target,installedVersion:record.version,downgrade:compareVersions(manifest.appVersion,record.version)<0,startMenu:record.startMenu,desktop:record.desktop,record,marker:{...record,files:record.files||[]},missing:true};
    check(await exists(join(target,markerName)),'Installation ownership record is missing. Restore the marker before maintenance; setup will not delete an unverified folder.');
    const marker=await json<InstalledMarker>(join(target,markerName));check(marker.appId===manifest.appId&&marker.owner===record.owner&&same(marker.location,target),'Installation ownership mismatch');
    for(const file of marker.files)packagePath(target,file.path);
    return {installed:true,name:manifest.name,appVersion:manifest.appVersion,location:target,installedVersion:marker.version,downgrade:compareVersions(manifest.appVersion,marker.version)<0,startMenu:record.startMenu,desktop:record.desktop,record,marker};
  }
  async function operation<T>(work:()=>Promise<T>){
    check(!busy,'A setup operation is already in progress');busy=true;await mkdir(management,{recursive:true});const lock=join(management,'operation.lock');let handle;
    try{try{handle=await filesystem.open(lock,'wx');}catch(error:any){if(error.code==='EEXIST')throw Error('Another setup operation is running, or an interrupted operation needs recovery.');throw error;}await handle.writeFile(String(process.pid));return await work();}
    finally{if(handle){await handle.close();await unlink(lock);}busy=false;}
  }
  async function install(input:{location:string;startMenu:boolean;desktop:boolean;replaceLegacy?:boolean}){
    return operation(async()=>{
      const state=await inspect();check(!state.installed||!state.downgrade,'This installer is older than the installed application. Use a newer installer for repair.');
      const kind=state.installed?'repair':'install';
      const emit=(stage:InstallerProgress['stage'],phase:string,completed:number,total:number,file?:string)=>options.progress?.({operation:kind,stage,phase,completed,total,...(file?{file}:{})});
      emit('checking','Checking your installation',0,0);
      const target=await validateTarget(state.installed?state.location!:input.location);
      check(!await integration.isRunning(join(target,manifest.executable)),'Close the installed application before continuing, then retry.');
      if(!state.installed&&await exists(target))check((await readdir(target)).length===0,'The installation folder is not empty or owned by this application');
      if(state.legacy){check(input.replaceLegacy===true,'Confirm replacement of the legacy Squirrel installation before continuing');check(!await integration.isRunning(join(state.legacy.location,manifest.executable)),'Close the legacy application before replacing it');}
      // Validate the entire trusted payload before changing any installed files.
      emit('checking','Checking installer files',0,manifest.files.length);
      let validated=0;for(const file of manifest.files){const path=packagePath(source,file.path);await rejectLinks(path);const bytes=await readFile(path);check(bytes.length===file.bytes&&sha(bytes)===file.sha256,'Installer payload is corrupt: '+file.path);emit('checking','Checking installer files',++validated,manifest.files.length,file.path);}
      const stage=target+'.atlas-stage-'+randomUUID(),backup=target+'.atlas-backup-'+randomUUID();await mkdir(stage,{recursive:true});
      const record:InstallRecord={appId:manifest.appId,location:target,version:manifest.appVersion,owner:state.installed?state.record!.owner:randomUUID(),startMenu:!!input.startMenu,desktop:!!input.desktop,files:manifest.files};
      let backedUp=false,activated=false;
      try{
        emit('files',state.installed?'Restoring program files':'Installing program files',0,manifest.files.length);
        if(state.installed&&await exists(target)){
          // Carry forward unexpected user files; repair/update replaces only package-owned files.
          const previous=new Set(state.marker!.files.map(file=>file.path));
          async function preserve(dir:string){for(const item of await readdir(dir,{withFileTypes:true})){const path=join(dir,item.name),rel=relative(target,path).replaceAll('\\','/');check(!item.isSymbolicLink(),'Installed application contains a link; maintenance stopped');if(item.isDirectory())await preserve(path);else if(rel!==markerName&&!previous.has(rel)){const out=packagePath(stage,rel);await mkdir(dirname(out),{recursive:true});await copyFile(path,out);}}}
          await preserve(target);
        }
        let completed=0;for(const file of manifest.files){const out=packagePath(stage,file.path);await mkdir(dirname(out),{recursive:true});await copyFile(packagePath(source,file.path),out);emit('files',state.installed?'Restoring program files':'Installing program files',++completed,manifest.files.length,file.path);}
        emit('finishing','Saving installation records',0,3);
        await atomic(join(stage,markerName),{...record,files:manifest.files});
        if(options.setupExecutable&&await exists(options.setupExecutable)&&!same(options.setupExecutable,cachedSetup)){const temp=cachedSetup+'.new';await copyFile(options.setupExecutable,temp);await rename(temp,cachedSetup);}
        check(await exists(cachedSetup),'The original Setup executable is required to register repair and uninstall');
        if(state.legacy)await integration.removeLegacy?.(state.legacy.location);
        if(await exists(target)){if(!state.installed)check((await readdir(target)).length===0,'Installation folder changed during setup');await rename(target,backup);backedUp=true;}await rename(stage,target);activated=true;
        await integration.shortcuts(record,join(target,manifest.executable),false);emit('finishing','Creating your shortcuts',1,3);
        await integration.register(record,cachedSetup);emit('finishing','Registering the application',2,3);await atomic(recordPath,record);
        if(backedUp){check(await exists(join(backup,markerName))||!state.installed,'Backup ownership lost');await rm(backup,{recursive:true,force:true});}
        emit('finishing','Setup complete',3,3);
        return {operation:state.installed?'repair':'install',location:target,version:manifest.appVersion,savesPreserved:true};
      }catch(error){
        emit('rollback','Restoring the previous installation',0,0);
        if(activated){check((await json<InstalledMarker>(join(target,markerName))).owner===record.owner,'Cannot roll back an unowned installation');await rm(target,{recursive:true,force:true});}
        if(backedUp)await rename(backup,target);
        if(state.installed){await integration.register(state.record!,cachedSetup);await integration.shortcuts(state.record!,join(target,manifest.executable),false);await atomic(recordPath,state.record);}else{await integration.unregister(record);await integration.shortcuts(record,join(target,manifest.executable),true);}
        throw error;
      }finally{if(await exists(stage)){check(stage.startsWith(target+'.atlas-stage-'),'Invalid staging cleanup');await rm(stage,{recursive:true,force:true});}}
    });
  }
  async function uninstall(confirmed:boolean){return operation(async()=>{
    const emit=(stage:InstallerProgress['stage'],phase:string,completed:number,total:number,file?:string)=>options.progress?.({operation:'uninstall',stage,phase,completed,total,...(file?{file}:{})});
    emit('checking','Checking your installation',0,0);
    check(confirmed===true,'Confirm uninstall before continuing');const state=await inspect();check(state.installed,'Application is not installed');const target=await validateTarget(state.location!);
    check(!await integration.isRunning(join(target,manifest.executable)),'Close the installed application before uninstalling, then retry.');
    emit('checking','Installation checked',1,1);
    emit('files','Removing program files',0,state.marker!.files.length);
    await integration.unregister(state.record!);await integration.shortcuts(state.record!,join(target,manifest.executable),true);
    let completed=0;for(const file of state.marker!.files){const path=packagePath(target,file.path);await rejectLinks(dirname(path));if(await exists(path)){check(!(await lstat(path)).isSymbolicLink(),'Uninstall refused a replacement link');await unlink(path);}emit('files','Removing program files',++completed,state.marker!.files.length,file.path);}
    emit('finishing','Finishing cleanup',0,1);
    await rm(join(target,markerName),{force:true});await unlink(recordPath);
    async function emptyDirectories(dir:string){for(const item of await readdir(dir,{withFileTypes:true}))if(item.isDirectory()&&!item.isSymbolicLink())await emptyDirectories(join(dir,item.name));if((await readdir(dir)).length===0)await rmdir(dir);}
    if(await exists(target))await emptyDirectories(target);emit('finishing','Uninstall complete',1,1);return {operation:'uninstall',location:target,savesPreserved:true};
  });}
  return {inspect,install,repair:async()=>{const state=await inspect();check(state.installed,'Application is not installed');return install({location:state.location!,startMenu:state.record!.startMenu,desktop:state.record!.desktop});},uninstall,validateTarget,get busy(){return busy;},cachedSetup};
}
