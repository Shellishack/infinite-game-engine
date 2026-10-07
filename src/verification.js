import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {sha256,readGameplay} from './project.js';
import {copy,requireRule as rule} from './core.js';

// Fingerprint the actual client build and shared runtime, not just an assertion
// that somebody ran a test. Changing either invalidates the acceptance report.
function verifiedClientDirectory(projectDir,profile){const path=join(projectDir,'infinite-package.config.json');const output=profile?.clientOutput || (existsSync(path)?JSON.parse(readFileSync(path,'utf8')).clientOutput:'dist');const directory=resolve(projectDir,output);rule(directory.startsWith(resolve(projectDir)+sep),'Client build must stay inside project');return directory;}
export function verificationFingerprint(projectDir,sourceHashes){
 const files={...sourceHashes};function collect(root,dir,prefix){if(!existsSync(join(root,dir)))return;for(const e of readdirSync(join(root,dir),{withFileTypes:true})){const file=join(dir,e.name);if(e.isDirectory())collect(root,file,prefix);else if(/\.(js|ts|tsx|css|html|json)$/.test(e.name))files[prefix+file.replaceAll('\\','/')]=sha256(readFileSync(join(root,file)));}}
 const client=verifiedClientDirectory(projectDir);collect(client,'','build:');const engine=resolve(import.meta.dirname,'..');collect(engine,'src','engine:');collect(engine,'client','engine:');return sha256(JSON.stringify(Object.entries(files).sort(([a],[b])=>a.localeCompare(b))));
}
export function requireVerification(projectDir,manifest,profile){
 const path=join(projectDir,'.bootstrap/e2e.json');rule(existsSync(path),'End-to-end verification is required before packaging');const report=JSON.parse(readFileSync(path,'utf8'));
 rule(report.format==='infinite-games-e2e'&&report.version===1&&report.passed&&report.suite===profile.suite&&report.fingerprint===verificationFingerprint(projectDir,manifest.sourceHashes),'End-to-end verification is stale or failed');return report;
}
export async function runBrowserVerification({projectDir,definition,world,target,resourceDir,signal,delay=60}){
 const publicDir=verifiedClientDirectory(projectDir,definition.verificationProfile);
 if(definition.verificationProfile?.suite==='packaging-fixture')return (await import('./packaging-verification.js')).verifyPackagingFixture({projectDir,definition,publicDir});
 const profile=definition.verificationProfile;rule(profile?.suite==='platformer','No implemented browser verification suite for this project');
 const [{chromium},{createCoopServer}]=await Promise.all([import('@playwright/test'),import('./co-op-server.js')]);
 const root=await mkdtemp(join(tmpdir(),'ig-e2e-'));let service,browser;const checks=[];
 const ensure=()=>rule(!signal?.aborted,'Browser verification cancelled');
 try{
  ensure();service=createCoopServer({definition:{...definition,verificationProfile:null},root:join(root,'world'),resourceDir,publicDir,libraryRoot:join(root,'library'),communityUrl:'',host:'127.0.0.1',port:0,harness:{capabilities:[]},verifyPublications:false});
  const address=await service.start(),created=service.runtime.create('Engine browser verification world'),host=service.runtime.join(created.id,'Verifier');
  if(world)service.runtime.mutate(created.id,w=>{w.state=copy(world.state);w.packs=copy(world.packs);w.chunks=copy(world.chunks);w.ruleModules=copy(world.ruleModules||definition.logicModules||[]);w.rulesVersion=world.rulesVersion;const p=w.players[host.id];p.region=target||w.state.regions[0].id;p.x=3;p.z=definition.adapter.spawnZ??3;p.walkDirection=p.velocityX=p.velocityZ=0;});
  browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1280,height:800}});const page=await context.newPage(),errors=[],inputTrace=[];page.on('websocket',ws=>ws.on('framesent',event=>{const m=JSON.parse(event.payload.toString());if(m.type==='action')inputTrace.push({at:Date.now(),action:m.action});}));page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(({key,session,delay})=>{localStorage.setItem(key,JSON.stringify(session));localStorage.setItem(key+':view','2d');const Native=WebSocket;window.WebSocket=class extends Native{set onmessage(fn){super.onmessage=e=>setTimeout(()=>fn(e),delay);}get onmessage(){return super.onmessage;}};},{key:definition.name,session:{worldId:created.id,playerId:host.id,token:host.token},delay});
  await page.goto(`http://127.0.0.1:${address.port}`);await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.renderedPlayerX!==undefined);
  const player=()=>service.runtime.store.load(created.id).players[host.id];
  async function wait(check,message,ms=5000){const until=Date.now()+ms;while(!check()){ensure();rule(Date.now()<until,message);await new Promise(r=>setTimeout(r,10));}}
  async function taps(){const stops=[];for(const key of ['d','a']){ensure();const start=player().x;await page.evaluate(async key=>{const target=document.querySelector('canvas'),code=key==='d'?'KeyD':'KeyA';target.dispatchEvent(new KeyboardEvent('keydown',{key,code,bubbles:true}));await new Promise(r=>setTimeout(r,45));target.dispatchEvent(new KeyboardEvent('keyup',{key,code,bubbles:true}));},key);await wait(()=>player().walkDirection===0,'Tap release was lost');const released=player().x;if(Math.abs(released-start)>.65)console.log('Tap trace',JSON.stringify({key,start,released,inputTrace}));await page.waitForTimeout(150);const rendered=await page.evaluate(()=>Number(document.querySelector('canvas').dataset.renderedPlayerX));await page.waitForTimeout(200);const finalRendered=await page.evaluate(()=>Number(document.querySelector('canvas').dataset.renderedPlayerX));rule(Math.abs(finalRendered-rendered)<.05,'Rendered character drifts after tap release');rule(Math.abs(player().x-released)<.001,'Character continued walking after tap release');stops.push(released);rule(Math.abs(released-start)<=.65,`Short ${key} tap moved too far (${Math.abs(released-start).toFixed(3)} tiles)`);}rule(stops.some(x=>Math.abs(x-Math.round(x))>.01),'Tap stops are still snapped to whole blocks');checks.push('short A/D taps stop at fractional positions');}
  await taps();
  for(const key of ['w','ArrowUp']){await page.keyboard.press(key);await page.waitForTimeout(100);rule(player().velocityZ===0,'W/Up triggered jump');}checks.push('Space-only jumping');
  // Embedded browsers/IME can change event.key at keyup. Physical code must win.
  await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'d',code:'KeyD',bubbles:true})));await page.waitForTimeout(45);await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keyup',{key:'Process',code:'KeyD',bubbles:true})));await wait(()=>player().walkDirection===0,'Physical key release was lost');checks.push('physical key release');
  const before=player().x;await page.keyboard.down('d');await wait(()=>player().walkDirection===1,'Walking did not start');await page.waitForTimeout(150);const takeoff=player().z;await page.keyboard.press(' ');await wait(()=>player().z<takeoff-.15,'Cannot jump while walking');rule(player().walkDirection===1,'Jump stopped horizontal movement');await page.keyboard.up('d');await wait(()=>player().walkDirection===0,'Airborne release was lost');await wait(()=>Math.abs(player().velocityZ)<.001,'Jump did not land');checks.push('walking jump and airborne release');
  rule(player().x>before,'Walking jump did not move horizontally');
  await page.keyboard.down('a');await page.waitForTimeout(100);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await wait(()=>player().walkDirection===0,'Focus loss left a held direction');await page.keyboard.up('a');checks.push('blur stops');
  const constructionBefore=service.runtime.store.load(created.id).state.entities.filter(e=>e.kind==='machine').length;
  const inventoryBefore=JSON.stringify(service.runtime.store.load(created.id).state.storage);
  // Use the existing socket trace too: it was created before this listener.
  const startBuildRequests=inputTrace.filter(t=>t.action.kind==='build').length;
  for(const cancel of ['escape','button','right','b']){await page.keyboard.press('b');await page.getByRole('button',{name:/Generator.*3 iron/}).click();await page.waitForFunction(()=>document.querySelector('main.play')?.dataset.placement==='generator');
    if(cancel==='button')await page.getByRole('button',{name:'Cancel construction placement',exact:true}).click();else if(cancel==='right')await page.locator('canvas').click({button:'right',position:{x:400,y:300}});else await page.keyboard.press(cancel==='escape'?'Escape':'b');
    await page.waitForFunction(()=>document.querySelector('main.play')?.dataset.placement==='');rule(await page.getByRole('combobox',{name:'View',exact:true}).count()===0,'Cancel should return directly to play');await page.locator('canvas').click({position:{x:400,y:300}});
  }
  rule(inputTrace.filter(t=>t.action.kind==='build').length===startBuildRequests,'Cancelling issued a build request');rule(service.runtime.store.load(created.id).state.entities.filter(e=>e.kind==='machine').length===constructionBefore,'Cancellation built a machine');rule(JSON.stringify(service.runtime.store.load(created.id).state.storage)===inventoryBefore,'Cancellation consumed resources');checks.push('Escape/button/right-click/B cancel placement without building');
  // Rendered positions must move through fractions, not tile-sized teleports.
  await page.keyboard.down('d');await page.waitForTimeout(200);const samples=await page.evaluate(()=>new Promise(resolve=>{const xs=[],start=performance.now();function frame(t){xs.push(Number(document.querySelector('canvas').dataset.renderedPlayerX));if(t-start<600)requestAnimationFrame(frame);else resolve(xs);}requestAnimationFrame(frame);}));await page.keyboard.up('d');await wait(()=>player().walkDirection===0,'Held release was lost');
  const moving=samples.slice(1).filter((x,i)=>x-samples[i]>.001).length;rule(moving/(samples.length-1)>.8,'Rendered walking pauses between simulation updates');rule(samples.some(x=>Math.abs(x-Math.round(x))>.05)&&samples.at(-1)-samples[0]>.9,'Rendered movement is not continuous');checks.push('continuous rendered motion');
  for(const view of definition.supportedViews||['2d']){if(view==='2d')continue;await page.keyboard.press('Escape');await page.getByRole('combobox',{name:'View',exact:true}).selectOption(view);await page.getByRole('button',{name:'Return to game',exact:true}).click();await page.waitForFunction(expected=>{const c=document.querySelector('canvas');return c&&c.dataset.playerX!==undefined&&(expected==='3d'?c.dataset.models!==undefined:c.dataset.renderedPlayerX!==undefined);},view).catch(async error=>{throw Error(error.message+'; renderer: '+(await page.locator('.game-load-error').allTextContents()).join(' '));});rule(!await page.locator('.game-load-error').count(),`Resources failed to load in ${view}`);checks.push(`${view} resource loading`);}
  await page.getByRole('button',{name:'Menu Esc',exact:true}).click();await page.getByRole('button',{name:'Generation settings',exact:true}).click();const focusBox=page.getByRole('checkbox',{name:'Enable connected harness',exact:true});await focusBox.focus();const checkedBefore=await focusBox.isChecked();await page.keyboard.press('Escape');rule(await page.getByRole('button',{name:'Close menu',exact:true}).count()===0,'Escape failed while a checkbox had focus');await page.getByRole('button',{name:'Menu Esc',exact:true}).click();await page.getByRole('button',{name:'Generation settings',exact:true}).click();rule(await focusBox.isChecked()===checkedBefore,'Escape changed checkbox state');await page.getByRole('button',{name:'Close menu',exact:true}).click();checks.push('Escape dismisses focused-checkbox menus without toggling settings');
  rule(!await page.locator('.game-load-error').count(),'Generated resources failed to load');rule(errors.length===0,errors.join('\n'));ensure();
  return {format:'infinite-games-e2e',version:1,passed:true,suite:profile.suite,checks,networkDelayMs:delay,completedAt:new Date().toISOString()};
 }finally{await browser?.close();await service?.close();await rm(root,{recursive:true,force:true});}
}
export async function verifyProjectBuild(projectDir,manifest){
 const root=resolve(projectDir),config=JSON.parse(readFileSync(join(root,'engine.project.json'),'utf8'));rule(config.e2e,'Game project must declare its end-to-end contract');
 const loaded=await import(pathToFileURL(resolve(root,manifest.entrypoints.rules)).href+'?e2e='+Date.now()),definition={...loaded.definition,gameplay:readGameplay(root),logicModules:manifest.logicModules,verificationProfile:config.e2e};
 const art=join(root,'public/assets/manifest.json');if(existsSync(art))definition.assets=JSON.parse(readFileSync(art,'utf8'));
 const report=await runBrowserVerification({projectDir:root,definition});report.fingerprint=verificationFingerprint(root,manifest.sourceHashes);await mkdir(join(root,'.bootstrap'),{recursive:true});await writeFile(join(root,'.bootstrap/e2e.json'),JSON.stringify(report,null,2)+'\n');return report;
}
