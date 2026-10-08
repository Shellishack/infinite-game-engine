interface AtlasState {installed:boolean;name:string;appVersion:string;location?:string;installedVersion?:string;downgrade?:boolean;defaultTarget?:string;startMenu?:boolean;desktop?:boolean;legacy?:{location:string};defaultOperation?:'repair'|'uninstall'}
interface AtlasProgress {operation:'install'|'repair'|'uninstall';stage:'checking'|'files'|'finishing'|'rollback';phase:string;completed:number;total:number;file?:string}
interface AtlasBridge {inspect():Promise<AtlasState>;browse():Promise<string|null>;operate(input:{operation:'install'|'repair'|'uninstall';location?:string;startMenu?:boolean;desktop?:boolean}):Promise<{cancelled?:boolean;operation?:string;savesPreserved?:boolean}>;launch():Promise<void>;close():Promise<void>;minimize():Promise<void>;onProgress(callback:(message:AtlasProgress)=>void):()=>void}
declare global {interface Window {atlasSetup:AtlasBridge;atlasReady:Promise<void>}}
const element=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const api=window.atlasSetup;let state:AtlasState,operation:'repair'|'uninstall'='repair',busy=false;
const stages=['checking','files','finishing'];
function drawProgress(progress:AtlasProgress){
  const value=element<HTMLProgressElement>('progress'),known=progress.total>0,ratio=known?Math.min(1,Math.max(0,progress.completed/progress.total)):0;
  if(known){value.max=progress.total;value.value=progress.completed;}else value.removeAttribute('value');
  element('phase-percent').textContent=known?Math.floor(ratio*100)+'%':'—';
  element('trail').style.strokeDashoffset=String(1000*(1-ratio));
  element('progress-phase').textContent=progress.phase;element('file-count').textContent=known?`${progress.completed} / ${progress.total}`:'';
  element('current-file').textContent=progress.file||'Please keep this window open.';element('current-file').title=progress.file||'';
  element('progress-text').textContent=known?`${progress.phase}: ${progress.completed} of ${progress.total}`:progress.phase;
  const at=stages.indexOf(progress.stage);for(const item of document.querySelectorAll<HTMLElement>('#stage-rail li')){const index=stages.indexOf(item.dataset.stage!);item.classList.toggle('active',index===at);item.classList.toggle('done',index<at);item.setAttribute('aria-current',index===at?'step':'false');item.querySelector('span')!.textContent=index<at?'✓':String(index+1);}
}
function prepareProgress(next:'install'|'repair'|'uninstall'){
  element('journey').hidden=false;element('journey').classList.remove('finished');element('journey').querySelector('small')!.textContent='Current phase';
  element('journey-icon').textContent=next==='uninstall'?'−':next==='repair'?'↺':'↓';
  element('operation-label').textContent=next==='uninstall'?'Uninstallation':next==='repair'?'Repair':'Installation';
  const labels=next==='uninstall'?['Check installation','Remove program','Finish cleanup']:next==='repair'?['Check files','Restore files','Finish repair']:['Check files','Install files','Finish setup'];
  for(const [index,item] of [...document.querySelectorAll<HTMLElement>('#stage-rail li')].entries())item.querySelector('b')!.textContent=labels[index];
  drawProgress({operation:next,stage:'checking',phase:next==='uninstall'?'Waiting for your confirmation':'Preparing your installation',completed:0,total:0});
}
function message(text:string,error=false){const output=element('message');output.textContent=text;output.hidden=!text;output.dataset.error=String(error);}
function selected(next:'repair'|'uninstall'){
  operation=next;for(const choice of document.querySelectorAll<HTMLButtonElement>('.choice')){const checked=choice.dataset.operation===next;choice.setAttribute('aria-checked',String(checked));choice.classList.toggle('selected',checked);}
  element<HTMLButtonElement>('continue').disabled=next==='repair'&&!!state?.downgrade;
}
function controls(disabled:boolean){for(const button of document.querySelectorAll<HTMLButtonElement>('button'))button.disabled=disabled;for(const input of document.querySelectorAll<HTMLInputElement>('input'))input.disabled=disabled;}
async function operate(next:'install'|'repair'|'uninstall'){
  if(busy)return;message('');busy=true;controls(true);
  try{
    prepareProgress(next);
    // Native confirmation may precede the operation. Status never claims success before completion.
    element('working-title').textContent=next==='uninstall'?'Closing this chapter':next==='repair'?'Restoring your starting point':'Building your starting point';
    element('working-product').textContent=(next==='uninstall'?'Uninstalling ':next==='repair'?'Repairing ':'Installing ')+state.name;
    element('working').hidden=false;document.body.classList.add('busy');
    const result=await api.operate({operation:next,location:element<HTMLInputElement>('location').value,startMenu:element<HTMLInputElement>('start-menu').checked,desktop:element<HTMLInputElement>('desktop').checked});if(result.cancelled){element('working').hidden=true;element('journey').hidden=true;document.body.classList.remove('busy');controls(false);selected(operation);return;}
    element('working').hidden=true;element('complete').hidden=false;element('maintenance').hidden=true;
    element('complete-title').textContent=next==='uninstall'?'Uninstalled':next==='repair'?'Repair complete':'Installation complete';
    element('complete-text').textContent=next==='uninstall'?`${state.name} was removed. Your saved worlds and settings are kept.`:`${state.name} is ready. Your saved worlds and settings are kept.`;
    element('journey').classList.add('finished');element('trail').style.strokeDashoffset='0';element('journey-icon').textContent='✓';element('phase-percent').textContent='Done';
    element('journey').querySelector('small')!.textContent='Complete';
    controls(false);element('launch').hidden=next==='uninstall';element('finish').focus();
  }catch(error:any){element('working').hidden=true;element('journey').hidden=true;document.body.classList.remove('busy');controls(false);selected(operation);message(error.message,true);}
  finally{busy=false;}
}
api.onProgress(progress=>drawProgress(progress));
element('fresh').addEventListener('submit',event=>{event.preventDefault();void operate('install');});
element('continue').addEventListener('click',()=>void operate(operation));
for(const choice of document.querySelectorAll<HTMLButtonElement>('.choice')){choice.addEventListener('click',()=>selected(choice.dataset.operation as 'repair'|'uninstall'));choice.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();selected(operation==='repair'?'uninstall':'repair');element(operation).focus();}});}
element('browse').addEventListener('click',()=>{void api.browse().then(path=>{if(path)element<HTMLInputElement>('location').value=path;}).catch(error=>message(error.message,true));});
for(const button of document.querySelectorAll('.cancel'))button.addEventListener('click',()=>void api.close().catch(error=>message(error.message,true)));
for(const id of ['close','finish'])element(id).addEventListener('click',()=>void api.close().catch(error=>message(error.message,true)));
element('minimize').addEventListener('click',()=>void api.minimize());element('launch').addEventListener('click',()=>void api.launch().catch(error=>message(error.message,true)));
window.atlasReady=api.inspect().then(value=>{state=value;element('product').textContent='Setup · '+state.name;element('install-product').textContent=state.name;element('version').textContent='Version '+state.appVersion;
  if(state.installed||state.legacy){element('maintenance').hidden=false;element('maintain-deck').hidden=false;element('state-title').textContent=state.legacy?'Previous installation detected':'Already installed';element('installed-location').textContent=(state.installedVersion?'Installed version '+state.installedVersion+' · ':'')+(state.location||state.legacy!.location);if(state.legacy){element('repair-title').textContent='Repair / migrate';message('Repair replaces the previous installer while keeping your saves.');}else if(state.downgrade)message('A newer version is installed. Use a newer Setup executable for repair.');selected(state.defaultOperation==='uninstall'?'uninstall':'repair');}
  else{element('fresh').hidden=false;element<HTMLInputElement>('location').value=state.defaultTarget!;element('state-title').textContent='Your next world starts here.';}
}).catch(error=>{element('state-title').textContent='Setup needs attention';message(error.message,true);});
export {};
