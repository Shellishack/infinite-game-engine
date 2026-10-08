import {_electron} from '@playwright/test';
import {resolve,join,dirname} from 'node:path';
import {mkdtemp,mkdir,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const execute=promisify(execFile),project=resolve(process.argv[2]||'test/fixtures/packaging'),native=join(project,'.infinite-native/electron');
const source=join(native,'out/packaging-fixture-win32-x64'),executable=join(source,'packaging-fixture.exe');
const setup=join(native,'out/make/infinity-atlas/x64/games.infinite.packaging_fixture-0.1.0-Infinity-Atlas-Setup.exe');
const root=await mkdtemp(join(tmpdir(),'infinite-atlas-qa-')),target=join(root,'Programs/games.infinite.packaging_fixture'),saves=join(root,'worlds'),key='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\games.infinite.packaging_fixture.atlas-test';
await mkdir(saves);await writeFile(join(saves,'sentinel.json'),'worlds must survive');
let application:Awaited<ReturnType<typeof _electron.launch>>|undefined;
const checks:string[]=[];
async function launch(){const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is [string,string]=>entry[1]!==undefined));env.INFINITE_INSTALLER_TEST_ROOT=root;delete env.ELECTRON_RUN_AS_NODE;application=await _electron.launch({executablePath:executable,args:['--infinite-setup','--setup-exe='+setup],env});const page=await application.firstWindow();await page.waitForFunction(()=>!!window.atlasReady);await page.evaluate(()=>window.atlasReady);return page;}
async function close(){await application?.close();application=undefined;}
async function hash(path:string){return createHash('sha256').update(await readFile(path)).digest('hex');}
async function observe(page:any){await page.evaluate(()=>{(window as any).atlasObserved=[];window.atlasSetup.onProgress(event=>{(window as any).atlasObserved.push(event);});});}
async function checkProgress(page:any,operation:string){const events=await page.evaluate(()=>(window as any).atlasObserved);if(!events.some((event:any)=>event.operation===operation&&event.stage==='files'&&event.file)||!events.some((event:any)=>event.stage==='finishing'&&event.completed===event.total))throw Error('Measured progress stages did not reach the renderer');checks.push(operation+' progress shows measured file and finalization stages');}
try{
  let page=await launch();
  if(!await page.getByRole('button',{name:'Install',exact:true}).isVisible())throw Error('First-install screen missing');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();await close();
  try{await stat(target);throw Error('Cancel created application files');}catch(error:any){if(error.code!=='ENOENT')throw error;}
  checks.push('cancel before installation writes no application files');
  page=await launch();await page.screenshot({path:join(native,'atlas-fresh-native.png')});await observe(page);
  await page.getByRole('button',{name:'Install',exact:true}).click();await page.waitForFunction(()=>!document.querySelector<HTMLElement>('#complete')!.hidden||(!document.querySelector<HTMLElement>('#message')!.hidden&&document.querySelector<HTMLElement>('#message')!.dataset.error==='true'),null,{timeout:180000});if(await page.locator('#message[data-error=true]').isVisible())throw Error(await page.locator('#message').innerText());await page.getByText('Installation complete',{exact:true}).waitFor();
  const original=await hash(join(target,'packaging-fixture.exe'));checks.push('manual native install','registered application and cached maintenance setup');
  await checkProgress(page,'install');
  await close();
  // An unexpected user file in the app folder must survive repair and uninstall.
  await writeFile(join(target,'user-note.txt'),'keep user files');await rm(join(target,'packaging-fixture.exe'));
  page=await launch();if(!await page.getByRole('radio',{name:/Repair/}).isVisible())throw Error('Maintenance screen missing');
  await page.screenshot({path:join(native,'atlas-maintenance-native.png')});await observe(page);
  await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByText('Repair complete',{exact:true}).waitFor({timeout:180000});
  if(await hash(join(target,'packaging-fixture.exe'))!==original)throw Error('Repair did not restore missing executable');
  if(await readFile(join(saves,'sentinel.json'),'utf8')!=='worlds must survive')throw Error('Repair changed saved data');checks.push('repair restores removed executable','repair preserves saves and user files');await checkProgress(page,'repair');await close();
  page=await launch();await observe(page);await page.getByRole('radio',{name:/Uninstall/}).click();
  await application!.evaluate(({dialog})=>{(globalThis as any).atlasConfirmationCalls=[];dialog.showMessageBox=(async(...args:any[])=>{(globalThis as any).atlasConfirmationCalls.push(args.at(-1));return {response:0,checkboxChecked:false};}) as any;});
  await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByRole('button',{name:'Continue',exact:true}).waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#continue')!.disabled);
  await stat(join(target,'packaging-fixture.exe'));checks.push('native uninstall confirmation can be cancelled');
  await application!.evaluate(({dialog})=>{dialog.showMessageBox=(async(...args:any[])=>{(globalThis as any).atlasConfirmationCalls.push(args.at(-1));return {response:1,checkboxChecked:false};}) as any;});
  await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByText('Uninstalled',{exact:true}).waitFor({timeout:180000});
  await checkProgress(page,'uninstall');
  const confirmations=await application!.evaluate(()=> (globalThis as any).atlasConfirmationCalls);if(confirmations.length!==2||confirmations.some((entry:any)=>entry.title!=='Confirm uninstall'))throw Error('Native confirmation was bypassed');
  try{await stat(join(target,'packaging-fixture.exe'));throw Error('Application executable remains after uninstall');}catch(error:any){if(error.code!=='ENOENT')throw error;}
  if(await readFile(join(saves,'sentinel.json'),'utf8')!=='worlds must survive'||await readFile(join(target,'user-note.txt'),'utf8')!=='keep user files')throw Error('Uninstall removed user data');
  await close();
  try{await execute('reg.exe',['query',key],{windowsHide:true});throw Error('Uninstall registry key remains');}catch(error:any){if(error.message==='Uninstall registry key remains')throw error;}
  checks.push('native uninstall removes registered program','uninstall preserves saves/settings and unmanaged files');
  const report={passed:true,scope:'isolated fixture installation through packaged Electron setup UI',checks,confirmation:'Tests simulate native dialog responses; production invokes a real Windows confirmation dialog.',completedAt:new Date().toISOString()};
  await writeFile(join(native,'atlas-installer-checks.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}catch(error){if(application){const page=application.windows()[0];console.error('Setup UI failure:',await page?.evaluate(()=>({message:document.querySelector('#message')?.textContent,progress:document.querySelector('#progress-text')?.textContent,complete:document.querySelector('#complete-title')?.textContent})).catch(()=>null));await page?.screenshot({path:join(native,'atlas-error.png')}).catch(()=>{});}throw error;}
finally{await close();try{await execute('reg.exe',['delete',key,'/f'],{windowsHide:true});}catch{}if(!root.startsWith(join(tmpdir(),'infinite-atlas-qa-')))throw Error('Unsafe test cleanup');await rm(root,{recursive:true,force:true});}
