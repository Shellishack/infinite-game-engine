import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {prototypeProject} from './prototype-project.mjs';
const browser=await chromium.launch({channel:'chrome',headless:true});
async function wait(predicate,message,timeout=10000){const start=Date.now();while(!predicate()){if(Date.now()-start>timeout)throw new Error(message);await new Promise(r=>setTimeout(r,25));}}
try{
 for(const [project,port,title]of [['infinite-homestead',8794,'Infinite Homestead'],['infinite-automation',8793,'Infinite Automation'],['infinite-zombie-survival',8795,'Infinite Zombie Survival']]){
  if(process.env.GAME_FILTER&&!project.includes(process.env.GAME_FILTER))continue;
  const context=await browser.newContext({viewport:{width:1360,height:850}}),page=await context.newPage(),errors=[];let world,session;
  page.on('pageerror',e=>errors.push(e.message));page.on('websocket',ws=>ws.on('framereceived',event=>{try{const m=JSON.parse(event.payload.toString());if(m.type==='world')world=m.world;}catch{}}));
  await context.addInitScript(()=>Object.defineProperty(Crypto.prototype,'randomUUID',{value:undefined,configurable:true}));
  await page.goto(`http://127.0.0.1:${port}`);await page.locator('canvas').waitFor();await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.playerX!==undefined);await page.waitForTimeout(1800);session=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),title);
  const player=()=>world?.players[session.playerId];await wait(()=>player(),'No world snapshot');
  async function step(key,axis){await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.playerX!==undefined);const before=player()[axis];await page.keyboard.down(key);try{await wait(()=>player()[axis]!==before,`Key ${key} did not move`);}catch(error){throw Error(error.message+'; player '+JSON.stringify(player())+'; alerts '+JSON.stringify(await page.locator('[role=alert]').allTextContents()));}await page.keyboard.up(key);await page.waitForTimeout(110);}
  async function moveTo(x,z){for(let i=0;i<35&&player().x!==x;i++)await step(player().x<x?'d':'a','x');for(let i=0;i<35&&player().z!==z;i++)await step(player().z<z?'s':'w','z');assert.equal(player().x,x);assert.equal(player().z,z);}
  if(project==='infinite-homestead'){
   await moveTo(6,6);await page.keyboard.press('e');await wait(()=>world.state.entities.some(e=>e.id==='plot-0'&&e.crop==='turnip'),'Planting failed');
   await page.waitForTimeout(150);await page.keyboard.press('e');await wait(()=>world.state.entities.find(e=>e.id==='plot-0').watered,'Watering failed');
   for(let day=0;day<2;day++){await moveTo(2,3);await page.keyboard.press('e');await page.getByRole('button',{name:'Sleep until tomorrow',exact:true}).click();await wait(()=>world.state.day===day+2,'Day did not advance');await page.waitForTimeout(180);await moveTo(6,6);if(day===0){await page.keyboard.press('e');await wait(()=>world.state.entities.find(e=>e.id==='plot-0').watered,'Second-day watering failed');}}
   await page.keyboard.press('e');await wait(()=>player().inventory.turnip===2,'Harvest did not award produce');
  }else if(project==='infinite-automation'){
   const x=player().x;await page.keyboard.down('d');await page.waitForTimeout(650);await page.keyboard.up('d');assert.ok(player().x>=x+2,'Held movement did not continue: '+JSON.stringify({start:x,player:player(),alerts:await page.locator('[role=alert]').allTextContents()}));
   await page.keyboard.press(' ');await wait(()=>player().z<8.8,'Jump did not leave ground');await wait(()=>player().z===9,'Gravity did not land player');
   if(Math.abs(player().x-5)>.45){const direction=player().x<5?'d':'a';await page.keyboard.down(direction);await wait(()=>Math.abs(player().x-5)<=.45,'Could not walk to deposit');await page.keyboard.up(direction);}await wait(()=>player().velocityX===0,'Release did not stop walking');const before=world.state.storage.ore;await page.keyboard.press('e');await wait(()=>world.state.storage.ore>before,'Mining failed');
   await page.keyboard.press('b');await page.getByRole('button',{name:/Generator.*3 iron/}).click();const bounds=await page.locator('canvas').boundingBox();await page.mouse.move(bounds.x+460,bounds.y+550);await page.mouse.click(bounds.x+460,bounds.y+550);await wait(()=>world.state.entities.some(e=>e.kind==='machine'&&e.machine==='generator'),'In-world construction failed');
  }else{
   assert.ok(await page.locator('canvas').getAttribute('data-models'),'Animated character model not loaded');
   await page.keyboard.press('e');await wait(()=>player().region==='residential','World gate did not enter district');await page.waitForTimeout(200);
   const before=player().z;await page.keyboard.down('w');await page.waitForTimeout(480);await page.keyboard.up('w');assert.ok(player().z>before,'3D forward control is reversed');
   await page.keyboard.press('Escape');await page.getByRole('combobox',{name:'View',exact:true}).selectOption('2d');await page.getByRole('button',{name:'Return to game',exact:true}).click();await page.waitForTimeout(500);
   await moveTo(5,6);const wood=player().inventory.wood||0;await page.keyboard.press('e');await wait(()=>player().inventory.wood>wood,'Nearby looting failed');
   await moveTo(8,10);const ammo=player().inventory.ammo;await page.keyboard.press(' ');await wait(()=>player().inventory.ammo===ammo-1,'Combat did not consume ammunition');
  }
  await mkdir(resolve(prototypeProject(project),'test-artifacts'),{recursive:true});await page.screenshot({path:resolve(prototypeProject(project),'test-artifacts','gameplay.png'),fullPage:true});
  const worldId=world.id;await page.reload();await page.locator('canvas').waitFor();await wait(()=>world.id===worldId,'Reconnect changed world');await page.waitForTimeout(1200);
  await page.keyboard.press('Escape');for(const view of ['2d','2.5d','3d']){await page.getByRole('combobox',{name:'View',exact:true}).selectOption(view);await page.waitForTimeout(1100);assert.equal(await page.locator('canvas').count(),1,'Renderer missing or leaked');assert.equal(await page.locator('.game-load-error').count(),0,'Asset loading failed');}await page.getByRole('button',{name:'Return to game',exact:true}).click();
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Mobile overflow');await page.screenshot({path:resolve(prototypeProject(project),'test-artifacts','mobile-play.png'),fullPage:true});
  assert.deepEqual(errors,[],errors.join('\n'));console.log(`${title}: real keyboard gameplay, state changes, asset-backed views, reconnect and mobile passed`);await context.close();
 }
}finally{await browser.close();}
