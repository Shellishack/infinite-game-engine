import { pathToFileURL } from 'node:url';
import { prototypeProject } from './prototype-project.mjs';
import {chromium} from '@playwright/test';
import {createCoopServer} from '../src/co-op-server.js';
import {loadGameProject} from '../src/project.js';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const project=prototypeProject('infinite-automation'),{definition}=await import(pathToFileURL(join(project,'game/definition.js')).href);loadGameProject(definition,{projectDir:project});
const root=await mkdtemp(join(tmpdir(),'ig-terrain-ui-')),service=createCoopServer({definition,root:join(root,'world'),publicDir:join(project,'dist'),libraryRoot:join(root,'library'),communityUrl:'',host:'127.0.0.1',port:0,harness:{capabilities:[]}}),browser=await chromium.launch({channel:'chrome',headless:true});
async function wait(check,message){for(let i=0;i<300;i++){if(check())return;await new Promise(r=>setTimeout(r,20));}throw Error(message);}
try{const address=await service.start(),context=await browser.newContext({viewport:{width:1360,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${address.port}`);await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.visibleDeposits!==undefined);const session=await page.evaluate(()=>JSON.parse(localStorage.getItem('Infinite Automation'))),state=()=>service.runtime.store.load(session.worldId),player=()=>state().players[session.playerId],coal=state().state.entities.find(e=>e.region==='outpost'&&e.item==='coal');
 assert.equal(await page.evaluate(id=>JSON.parse(document.querySelector('canvas').dataset.visibleDeposits).includes(id),coal.id),false,'Buried coal should not be rendered');
 // Place the verifier on the authored cave step, then use real player interaction.
 service.runtime.mutate(session.worldId,w=>{const p=w.players[session.playerId];p.x=9;p.z=11;p.velocityX=p.velocityZ=p.walkDirection=0;});await page.waitForTimeout(250);const before=state().state.terrain.outpost.cells.length;await page.keyboard.press('e');await wait(()=>state().state.terrain.outpost.cells.length<before,'E did not excavate cave rock');await page.waitForFunction(id=>JSON.parse(document.querySelector('canvas').dataset.visibleDeposits).includes(id),coal.id);assert.ok(!state().state.terrain.outpost.cells.some(c=>c.x===9&&c.z===12));
 const stock=state().state.storage.coal;await page.waitForTimeout(200);await page.keyboard.press('e');await wait(()=>state().state.storage.coal>stock,'Uncovered seam did not yield coal');
 await mkdir(join(project,'test-artifacts'),{recursive:true});await page.screenshot({path:join(project,'test-artifacts','terrain-cave.png'),fullPage:true});
 await page.keyboard.press('Escape');for(const view of ['2.5d','3d']){await page.getByRole('combobox',{name:'View',exact:true}).selectOption(view);await page.getByRole('button',{name:'Return to game',exact:true}).click();await page.waitForFunction(id=>{const c=document.querySelector('canvas');return c?.dataset.visibleDeposits&&JSON.parse(c.dataset.visibleDeposits).includes(id);},coal.id);assert.ok(!state().state.terrain.outpost.cells.some(c=>c.x===9&&c.z===12),'View switch restored excavated rock');assert.equal(await page.locator('.game-load-error').count(),0);await page.screenshot({path:join(project,'test-artifacts','terrain-'+view+'.png'),fullPage:true});if(view==='2.5d')await page.keyboard.press('Escape');}
 const terrain=state().state.terrain.outpost;assert.ok(terrain.cells.some(c=>c.x===16&&c.z===8),'Raised surface missing');assert.deepEqual(errors,[]);console.log('Terrain browser: concealed seams, E excavation, exposed mining, persistent holes and matching 2D/2.5D/3D terrain passed');
}finally{await browser.close();await service.close();await rm(root,{recursive:true,force:true});}
