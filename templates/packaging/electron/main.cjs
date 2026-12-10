if(process.argv.includes('--infinite-setup')){
  require('./installer-main.cjs').startInstaller().catch(error=>{const {app,dialog}=require('electron');app.whenReady().then(()=>{dialog.showErrorBox('Setup could not start',error.message);app.quit();});});
}else{
const {app, BrowserWindow, utilityProcess, protocol, net, dialog, shell} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const {randomBytes} = require('node:crypto');
const config = JSON.parse(fs.readFileSync(path.join(__dirname,'runtime-config.json'),'utf8'));
let server, window, quitting = false;
app.setName(config.name);
app.setPath('userData',process.env.INFINITE_ELECTRON_TEST_DATA || path.join(app.getPath('appData'),config.appId));
if(process.platform==='win32')app.setAppUserModelId(config.appId);
app.whenReady().then(async()=>{
  const accessKey=randomBytes(32).toString('hex');
  server=utilityProcess.fork(path.join(__dirname,'server.bundle.cjs'),[],{env:{...process.env,INFINITE_GENERATION_SERVER:process.env.INFINITE_GENERATION_SERVER || config.engineEndpoint || '',INFINITE_PACKAGED_ROOT:path.join(__dirname,'payload'),INFINITE_PACKAGED_DATA:path.join(app.getPath('userData'),'worlds'),INFINITE_PACKAGED_KEY:accessKey},stdio:'pipe',serviceName:config.engineAttribution?.name});
  server.stderr?.on('data',bytes=>console.error(bytes.toString()));
  const endpoint=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Bundled engine startup timed out')),30000);
    server.once('exit',code=>{clearTimeout(timer);reject(new Error(`Bundled engine exited (${code})`));});
    server.once('message',message=>{clearTimeout(timer);if(message.error)reject(new Error(message.error));else resolve(message.url);});
  });
  const ready=await fetch(endpoint+'/healthz');if(!ready.ok)throw new Error('Engine not ready');
  // The credential travels only in renderer requests to the bundled loopback engine.
  const profile= require('electron').session.defaultSession;
  profile.webRequest.onBeforeSendHeaders({urls:[endpoint+'/*',endpoint.replace('http:','ws:')+'/*']},(details,done)=>{details.requestHeaders.Authorization='Bearer '+accessKey;done({requestHeaders:details.requestHeaders});});
  const origin=`http://${config.appId}.localhost`;
  // A stable virtual origin keeps localStorage and IndexedDB across ephemeral ports and upgrades.
  protocol.handle('http',async request=>{
    const url=new URL(request.url);
    if(url.origin!==origin)return net.fetch(request,{bypassCustomProtocolHandlers:true});
    const headers=new Headers(request.headers);headers.set('Authorization','Bearer '+accessKey);
    return net.fetch(endpoint+url.pathname+url.search,{method:request.method,headers,body:['GET','HEAD'].includes(request.method)?undefined:await request.arrayBuffer(),bypassCustomProtocolHandlers:true});
  });
  const icon=config.icons?.window && path.join(__dirname,'payload',config.icons.window);
  if(icon && process.platform==='darwin')app.dock.setIcon(icon);
  window=new BrowserWindow({width:1280,height:800,title:config.name,icon,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});
  window.webContents.setWindowOpenHandler(({url})=>{
    if(url===config.engineAttribution?.githubUrl) shell.openExternal(url).catch(error=>console.error(error.message));
    return {action:'deny'};
  });
  window.webContents.on('will-navigate',(event,url)=>{if(new URL(url).origin!==origin)event.preventDefault();});
  window.webContents.on('will-attach-webview',event=>event.preventDefault());
  // Authentication for websocket hello uses an ephemeral session key, never provider secrets.
  // Inject before the document's modules execute through the server-owned config script.
  await window.loadURL(origin);
  server.on('exit',code=>{if(!quitting)dialog.showErrorBox('Engine stopped',`The local game engine stopped (${code}). Restart the application to reopen your save.`);});
}).catch(error=>{dialog.showErrorBox('Could not start game',error.message);app.quit();});
let stopped=false;
app.on('before-quit',event=>{
  if(stopped||!server)return;event.preventDefault();quitting=true;
  server.postMessage({type:'shutdown'});
  const timeout=setTimeout(()=>{server.kill();stopped=true;app.quit();},5000);
  server.once('exit',()=>{clearTimeout(timeout);stopped=true;app.quit();});
});
app.on('window-all-closed',()=>app.quit());
}
