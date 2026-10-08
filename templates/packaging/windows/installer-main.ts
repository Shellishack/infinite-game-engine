import {app,BrowserWindow,ipcMain,dialog,Menu,screen} from 'electron';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {existsSync,writeFileSync} from 'node:fs';
import {join,resolve,dirname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {promises as originalFs} from 'original-fs';
import {createWindowsInstaller,type InstallerManifest,type InstallRecord,type InstallerIntegration} from '../../../src/windows-installer.ts';
const execute=promisify(execFile);
const argument=(name:string)=>process.argv.find(value=>value.startsWith(name+'='))?.slice(name.length+1);
const system=join(process.env.SystemRoot||'C:/Windows','System32');
const powershell=join(system,'WindowsPowerShell/v1.0/powershell.exe');
const command=(file:string,args:string[],env:NodeJS.ProcessEnv=process.env)=>execute(file==='powershell.exe'?powershell:file==='reg.exe'?join(system,'reg.exe'):file,args,{windowsHide:true,env,encoding:'utf8',maxBuffer:4*1024*1024});
const ps=(code:string,env:NodeJS.ProcessEnv)=>command('powershell.exe',['-NoProfile','-NonInteractive','-Command',code],env);

export async function startInstaller(){
  const source=dirname(process.execPath),manifestPath=join(source,'setup-manifest.json');
  if(!existsSync(manifestPath)){await app.whenReady();dialog.showErrorBox('Run the Setup executable','Use the downloaded Infinity Atlas Setup.exe to install, repair or uninstall.');app.quit();return;}
  const manifest=JSON.parse(await readFile(manifestPath,'utf8')) as InstallerManifest;
  const testRoot=manifest.appId==='games.infinite.packaging_fixture'?process.env.INFINITE_INSTALLER_TEST_ROOT:undefined;
  const local=testRoot?resolve(testRoot):process.env.LOCALAPPDATA!;
  if(!local)throw Error('LOCALAPPDATA is unavailable');
  const management=join(local,'InfiniteGames','Installers',manifest.appId),defaultTarget=join(local,'Programs',manifest.appId);
  const registrationId=manifest.appId+(testRoot?'.atlas-test':'');
  const key='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\'+registrationId;
  app.setName('Infinite Games Engine Setup');
  app.setPath('userData',join(testRoot||app.getPath('temp'),'infinite-atlas-ui',registrationId));
  if(!app.requestSingleInstanceLock()){app.quit();return;}
  await app.whenReady();Menu.setApplicationMenu(null);
  let window:BrowserWindow,operationPending=false,lastOperation='',controller:ReturnType<typeof createWindowsInstaller>;
  const envFor=(record:InstallRecord)=>({...process.env,ATLAS_INSTALL_LOCATION:record.location,ATLAS_APP_NAME:manifest.name,ATLAS_EXE:join(record.location,manifest.executable),ATLAS_REG_KEY:key,ATLAS_APP_ID:manifest.appId,ATLAS_TEST_ROOT:testRoot||'',ATLAS_START_MENU:record.startMenu?'1':'0',ATLAS_DESKTOP:record.desktop?'1':'0',ATLAS_SETUP_EXE:join(management,'AtlasSetup.exe')});
  const shortcutScript=`$root = if ($env:ATLAS_TEST_ROOT) { Join-Path $env:ATLAS_TEST_ROOT 'shortcuts' } else { [Environment]::GetFolderPath('Programs') }; $desktop = if ($env:ATLAS_TEST_ROOT) { Join-Path $env:ATLAS_TEST_ROOT 'desktop' } else { [Environment]::GetFolderPath('Desktop') }; $name = $env:ATLAS_APP_ID + '.lnk'; $shell = New-Object -ComObject WScript.Shell; foreach($item in @(@{directory=$root;enabled=$env:ATLAS_START_MENU},@{directory=$desktop;enabled=$env:ATLAS_DESKTOP})) { $link = Join-Path $item.directory $name; if($env:ATLAS_REMOVE -eq '1' -or $item.enabled -ne '1') { if(Test-Path -LiteralPath $link){Remove-Item -LiteralPath $link} } else { New-Item -ItemType Directory -Force -Path $item.directory | Out-Null; $shortcut=$shell.CreateShortcut($link);$shortcut.TargetPath=$env:ATLAS_EXE;$shortcut.WorkingDirectory=$env:ATLAS_INSTALL_LOCATION;$shortcut.Description=$env:ATLAS_APP_NAME;$shortcut.Save() } }`;
  const integration:InstallerIntegration={
    async register(record,cachedSetup){
      for(const [name,value,type] of [['DisplayName',manifest.name+' (Infinite Games)','REG_SZ'],['DisplayVersion',record.version,'REG_SZ'],['Publisher','Infinite Games','REG_SZ'],['InstallLocation',record.location,'REG_SZ'],['DisplayIcon',join(record.location,manifest.executable),'REG_SZ'],['UninstallString',`"${cachedSetup}" --maintenance --uninstall`,'REG_SZ'],['ModifyPath',`"${cachedSetup}" --maintenance`,'REG_SZ'],['NoRepair','0','REG_DWORD'],['NoModify','0','REG_DWORD']])await command('reg.exe',['add',key,'/v',name,'/t',type,'/d',value,'/f']);
    },
    async unregister(){try{await command('reg.exe',['delete',key,'/f']);}catch(error:any){const text=String(error.stdout||'')+String(error.stderr||'');if(!/unable to find|cannot find|not found/i.test(text))throw error;}},
    async shortcuts(record,_executable,remove){await ps(shortcutScript,{...envFor(record),ATLAS_REMOVE:remove?'1':'0'});},
    async isRunning(executable){const result=await ps(`@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and [IO.Path]::GetFileName($_.ExecutablePath) -eq $env:ATLAS_CHECK_NAME -and ($_.ExecutablePath -eq $env:ATLAS_CHECK_EXE -or $_.ExecutablePath.StartsWith($env:ATLAS_CHECK_DIR + '\\',[StringComparison]::OrdinalIgnoreCase)) -and $_.ProcessId -ne [int]$env:ATLAS_CURRENT_PID }).Count`,{...process.env,ATLAS_CHECK_EXE:executable,ATLAS_CHECK_NAME:basename(executable),ATLAS_CHECK_DIR:dirname(executable),ATLAS_CURRENT_PID:String(process.pid)});return Number(result.stdout.trim())>0;},
    async legacy(){if(testRoot)return null;const location=join(local,manifest.appId.replaceAll('.','_')),uninstaller=join(location,'Update.exe');if(!existsSync(uninstaller))return null;const stat=await lstat(location);if(stat.isSymbolicLink())throw Error('Legacy installation path is a link; migrate it manually');return {location,uninstaller};},
    async removeLegacy(location){const expected=join(local,manifest.appId.replaceAll('.','_'));if(resolve(location)!==resolve(expected))throw Error('Legacy installation ownership mismatch');await command(join(location,'Update.exe'),['--uninstall']);},
  };
  controller=createWindowsInstaller({source,manifest,management,defaultTarget,filesystem:originalFs,protectedPaths:[process.env.SystemRoot||'C:/Windows',process.env.ProgramFiles||'C:/Program Files',join(app.getPath('appData'),manifest.appId)],protectedRoots:[app.getPath('home'),app.getPath('desktop'),app.getPath('documents'),local,app.getPath('appData')],setupExecutable:argument('--setup-exe'),integration,progress:message=>window?.webContents.send('atlas:progress',message)});
  const file=join(__dirname,'windows-ui','index.html'),url=pathToFileURL(file).href;
  const available=screen.getPrimaryDisplay().workAreaSize;
  window=new BrowserWindow({width:Math.min(1024,available.width),height:Math.min(760,available.height-12),resizable:false,frame:false,show:false,backgroundColor:'#090d10',title:'Infinite Games Engine Setup',icon:join(__dirname,'windows-ui','assets','atlas.ico'),webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:join(__dirname,'installer-preload.cjs')}});
  const trusted=(event:Electron.IpcMainInvokeEvent)=>event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame&&event.senderFrame.url===url;
  function handle(channel:string,work:(input:any)=>unknown){ipcMain.handle(channel,async(event,input)=>{if(!trusted(event))throw Error('Setup request rejected');return work(input);});}
  handle('atlas:inspect',async()=>{const state=await controller.inspect();return {...state,record:undefined,marker:undefined,defaultOperation:process.argv.includes('--uninstall')?'uninstall':'repair'};});
  handle('atlas:browse',async()=>{if(controller.busy)throw Error('Wait for setup to finish');const result=await dialog.showOpenDialog(window,{title:'Choose installation folder',defaultPath:defaultTarget,properties:['openDirectory','createDirectory']});return result.canceled?null:result.filePaths[0];});
  handle('atlas:operate',async input=>{
    if(operationPending)throw Error('A setup operation is already in progress');operationPending=true;
    try{
    if(!input||!['install','repair','uninstall'].includes(input.operation))throw Error('Unknown setup operation');
    let result;
    if(input.operation==='uninstall'){
      const confirm=await dialog.showMessageBox(window,{type:'warning',title:'Confirm uninstall',message:`Uninstall ${manifest.name}?`,detail:'Program files and shortcuts will be removed. Saved worlds and settings will be kept.',buttons:['Cancel','Uninstall'],defaultId:0,cancelId:0});
      if(confirm.response!==1)return {cancelled:true};
      const state=await controller.inspect();if(state.legacy){if(await integration.isRunning(join(state.legacy.location,manifest.executable)))throw Error('Close the legacy application before uninstalling');await integration.removeLegacy!(state.legacy.location);result={operation:'uninstall',savesPreserved:true};}else result=await controller.uninstall(true);
    }else if(input.operation==='repair'){
      const state=await controller.inspect();if(state.legacy){const confirm=await dialog.showMessageBox(window,{type:'question',title:'Replace previous installer',message:'Replace the Squirrel installation with Infinity Atlas?',detail:'Your saved worlds and settings will be kept.',buttons:['Cancel','Replace'],defaultId:0,cancelId:0});if(confirm.response!==1)return {cancelled:true};result=await controller.install({location:defaultTarget,startMenu:true,desktop:false,replaceLegacy:true});}else result=await controller.repair();
    }
    else{
      const state=await controller.inspect();let replaceLegacy=false;
      if(state.legacy){const confirm=await dialog.showMessageBox(window,{type:'question',title:'Replace previous installer',message:'Replace the existing Squirrel installation?',detail:'The new Atlas installer will replace the old program and keep your saved worlds and settings.',buttons:['Cancel','Replace'],defaultId:0,cancelId:0});if(confirm.response!==1)return {cancelled:true};replaceLegacy=true;}
      if(typeof input.location!=='string'||typeof input.startMenu!=='boolean'||typeof input.desktop!=='boolean')throw Error('Invalid installation choices');
      result=await controller.install({location:input.location,startMenu:input.startMenu,desktop:input.desktop,replaceLegacy});
    }
    lastOperation=result.operation;return result;
    }finally{operationPending=false;}
  });
  handle('atlas:launch',async()=>{const state=await controller.inspect();if(!state.installed)throw Error('Application is not installed');const executable=join(state.location!,manifest.executable);spawn(executable,[],{cwd:state.location,detached:true,stdio:'ignore',windowsHide:true}).unref();window.close();});
  handle('atlas:close',()=>{if(controller.busy||operationPending)throw Error('Wait for the current setup operation to finish');window.close();});
  handle('atlas:minimize',()=>window.minimize());
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));window.webContents.on('will-navigate',event=>event.preventDefault());window.webContents.on('will-attach-webview',event=>event.preventDefault());
  window.on('close',event=>{if(controller.busy||operationPending)event.preventDefault();});
  app.on('second-instance',()=>{window.restore();window.focus();});
  window.once('ready-to-show',()=>window.show());await window.loadURL(url);
  app.once('before-quit',()=>{
    if(lastOperation!=='uninstall'||testRoot)return;
    // Remove only the known cached setup after its NSIS parent releases the file.
    // Never remove worlds/settings or recursively delete a user-selected directory.
    const script=join(app.getPath('temp'),'atlas-cache-cleanup-'+process.pid+'.ps1');
    const code=`$cache=[IO.Path]::GetFullPath($env:ATLAS_CACHE);$directory=[IO.Path]::GetDirectoryName($cache);if([IO.Path]::GetFileName($cache) -ne 'AtlasSetup.exe' -or [IO.Path]::GetFileName($directory) -ne $env:ATLAS_ID){exit 1};for($i=0;$i -lt 300;$i++){if(Test-Path -LiteralPath $env:ATLAS_RECORD){break};try{if(Test-Path -LiteralPath $cache){Remove-Item -LiteralPath $cache -ErrorAction Stop};if((Get-ChildItem -LiteralPath $directory -Force -ErrorAction SilentlyContinue | Measure-Object).Count -eq 0){Remove-Item -LiteralPath $directory -ErrorAction SilentlyContinue};break}catch{Start-Sleep -Milliseconds 200}};Remove-Item -LiteralPath $PSCommandPath -ErrorAction SilentlyContinue`;
    try{writeFileSync(script,code);const child=spawn(powershell,['-NoProfile','-NonInteractive','-File',script],{detached:true,stdio:'ignore',windowsHide:true,env:{...process.env,ATLAS_CACHE:controller.cachedSetup,ATLAS_ID:manifest.appId,ATLAS_RECORD:join(management,'installation.json')}});child.on('error',()=>{});child.unref();}catch{}
  });
  app.on('window-all-closed',()=>app.quit());
}
