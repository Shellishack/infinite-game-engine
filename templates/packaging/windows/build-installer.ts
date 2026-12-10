import {readFile,writeFile,readdir,lstat,mkdir} from 'node:fs/promises';
import {resolve,join,relative,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {PNG} from 'pngjs';
import type {InstallerManifest} from '../../../src/windows-installer.ts';
const execute=promisify(execFile);
const require=createRequire(__filename);
const quoted=(text:string)=>text.replaceAll('$','$$').replaceAll('"','$\\"').replaceAll("'","$\\'");

export async function writeAtlasIcon(file:string){
  const image=new PNG({width:256,height:256}),points:Array<[number,number]>=[];
  for(let i=0;i<800;i++){const t=i/800*Math.PI*2,d=1+Math.cos(t)**2;points.push([128+133*Math.sin(t)/d,128+100*Math.sin(t)*Math.cos(t)/d]);}
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const index=(y*256+x)*4,dx=Math.max(22-x,0,x-233),dy=Math.max(22-y,0,y-233),inside=dx*dx+dy*dy<=22*22;
    image.data.set([9,13,16,inside?255:0],index);
  }
  for(const [px,py] of points)for(let y=Math.max(0,Math.floor(py-10));y<Math.min(256,Math.ceil(py+10));y++)for(let x=Math.max(0,Math.floor(px-10));x<Math.min(256,Math.ceil(px+10));x++)if(Math.hypot(x-px,y-py)<8)image.data.set([155,247,213,255],(y*256+x)*4);
  const png=PNG.sync.write(image),header=Buffer.alloc(22);header.writeUInt16LE(1,2);header.writeUInt16LE(1,4);header[6]=0;header[7]=0;header.writeUInt16LE(1,10);header.writeUInt16LE(32,12);header.writeUInt32LE(png.length,14);header.writeUInt32LE(22,18);
  await mkdir(dirname(file),{recursive:true});await writeFile(file,Buffer.concat([header,png]));
}

export async function buildAtlasInstaller({appDirectory,outputDirectory,config}: {appDirectory:string;outputDirectory:string;config:{appId:string;name:string;appVersion:string;icons?:{desktop?:string}}}){
  const root=resolve(appDirectory),files:InstallerManifest['files']=[];
  async function visit(directory:string){for(const name of (await readdir(directory)).sort()){const path=join(directory,name),info=await lstat(path);if(info.isSymbolicLink())throw Error('Installer payload cannot include links');if(info.isDirectory())await visit(path);else{const rel=relative(root,path).replaceAll('\\','/');if(rel==='setup-manifest.json')continue;const bytes=await readFile(path);files.push({path:rel,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length});}}}
  await visit(root);const executable=config.name+'.exe';if(!files.some(file=>file.path===executable))throw Error('Packaged application executable missing');
  const manifest:InstallerManifest={format:'infinite-games-atlas-setup',version:1,appId:config.appId,name:config.name,appVersion:config.appVersion,executable,files};
  await writeFile(join(root,'setup-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  const outputRoot=resolve(outputDirectory);await mkdir(outputRoot,{recursive:true});
  const filename=`${config.appId}-${config.appVersion}-Infinity-Atlas-Setup.exe`,output=join(outputRoot,filename);
  const icon=config.icons?.desktop?.endsWith('.ico')?join(__dirname,'payload',config.icons.desktop):join(__dirname,'windows-ui/assets/atlas.ico');
  const script=join(__dirname,'atlas-installer.nsi');
  const getParameters='$'+'{GetParameters}';
  const text=`Unicode true\n!include "FileFunc.nsh"\nName "${quoted(config.name)} — Infinite Games"\nOutFile "${quoted(output)}"\nIcon "${quoted(icon)}"\nRequestExecutionLevel user\nSilentInstall silent\nSetCompressor /SOLID lzma\nVIProductVersion "${config.appVersion}.0"\nVIAddVersionKey "ProductName" "${quoted(config.name)} — Infinity Atlas Setup"\nVIAddVersionKey "CompanyName" "Infinite Games"\nVIAddVersionKey "FileDescription" "Manual install, repair and uninstall"\nVIAddVersionKey "FileVersion" "${config.appVersion}"\nVar Arguments\nSection\n InitPluginsDir\n SetOutPath "$PLUGINSDIR\\payload"\n File /r "${quoted(root)}\\*.*"\n ${getParameters} $Arguments\n ExecWait '"$PLUGINSDIR\\payload\\${quoted(executable)}" --infinite-setup --setup-exe="$EXEPATH" $Arguments' $0\n SetErrorLevel $0\nSectionEnd\n`;
  await writeFile(script,'\ufeff'+text,'utf8');
  const {getMakeNsisPath}=require('app-builder-lib/out/toolsets/windows');
  const tool=await getMakeNsisPath('1.2.1');
  const nsisDir=tool.path.endsWith('.cmd')?join(dirname(tool.path),'windows'):undefined;
  await execute(nsisDir?join(nsisDir,'makensis.exe'):tool.path,['/V2',script],{windowsHide:true,env:{...process.env,...tool.env,...(nsisDir?{NSISDIR:nsisDir}:{})},maxBuffer:4*1024*1024});
  if(process.env.INFINITE_WINDOWS_CERTIFICATE){
    const {sign}=require('@electron/windows-sign');
    try{await sign({files:[output],certificateFile:process.env.INFINITE_WINDOWS_CERTIFICATE,certificatePassword:process.env.INFINITE_WINDOWS_CERTIFICATE_PASSWORD});}
    catch{throw Error('Windows setup signing failed; check the configured certificate and signing service');}
  }
  return {path:output,sha256:createHash('sha256').update(await readFile(output)).digest('hex'),installer:'infinity-atlas',engine:'NSIS + sandboxed Electron',files:files.length};
}

if(process.argv.includes('--icon'))writeAtlasIcon(join(__dirname,'windows-ui/assets/atlas.ico')).catch(error=>{console.error(error.message);process.exitCode=1;});
else if(process.argv.includes('--build')){
  const index=process.argv.indexOf('--build');
  const [appDirectory,outputDirectory,configFile]=process.argv.slice(index+1);
  readFile(configFile,'utf8').then(text=>buildAtlasInstaller({appDirectory,outputDirectory,config:JSON.parse(text)})).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(error.message);process.exitCode=1;});
}
