import { pathToFileURL } from 'node:url';
import { prototypeProject } from './prototype-project.mjs';
import {chromium} from '@playwright/test';
import {createCoopServer} from '../src/co-op-server.js';
import {loadGameProject} from '../src/project.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const project=prototypeProject('infinite-automation'),{definition}=await import(pathToFileURL(join(project,'game/definition.js')).href);loadGameProject(definition,{projectDir:project});
const root=await mkdtemp(join(tmpdir(),'ig-platformer-')),service=createCoopServer({definition,root:join(root,'world'),publicDir:resolve(project,'dist'),libraryRoot:join(root,'library'),communityUrl:'',host:'127.0.0.1',port:0,harness:{capabilities:[]}}),browser=await chromium.launch({channel:'chrome',headless:true});
async function wait(check,message){for(let i=0;i<250;i++){if(check())return;await new Promise(r=>setTimeout(r,20));}throw Error(message);}
try{
 const address=await service.start(),context=await browser.newContext({viewport:{width:1280,height:800}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${address.port}`);await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.renderedPlayerX!==undefined);const session=await page.evaluate(()=>JSON.parse(localStorage.getItem('Infinite Automation'))),player=()=>service.runtime.store.load(session.worldId).players[session.playerId];
 for(const key of ['w','ArrowUp']){await page.keyboard.down(key);await page.waitForTimeout(350);await page.keyboard.up(key);assert.equal(player().z,9,`${key} must not jump`);assert.equal(player().x,3);}
 const start=player().x;await page.keyboard.down('d');await page.waitForTimeout(250);
 const samples=await page.evaluate(()=>new Promise(resolve=>{const values=[],start=performance.now();function frame(t){values.push({t,x:Number(document.querySelector('canvas').dataset.renderedPlayerX)});if(t-start<1200)requestAnimationFrame(frame);else resolve(values);}requestAnimationFrame(frame);}));
 await page.keyboard.up('d');await wait(()=>player().walkDirection===0,'Key release did not stop direction');const stopped=player().x;await page.waitForTimeout(350);assert.equal(player().x,stopped);assert.ok(stopped-start>4,'Held direction should advance continuously');
 const deltas=samples.slice(1).map((s,i)=>s.x-samples[i].x),moving=deltas.filter(d=>d>.001).length;assert.ok(moving/deltas.length>.8,`Renderer pauses during walking: ${moving}/${deltas.length} moving frames`);assert.ok(samples.at(-1).x-samples[0].x>3,'Rendered player did not walk continuously');
 console.log('Continuous motion samples:',JSON.stringify({frames:samples.length,movingFrames:moving,distance:stopped-start}));
 await page.keyboard.press(' ');await wait(()=>player().z<8.8,'Space did not jump');await wait(()=>player().z===9,'Jump did not land');
 await page.keyboard.down('a');await wait(()=>player().walkDirection===-1,'Left key did not set direction');await page.keyboard.down('d');await wait(()=>player().walkDirection===1,'Most recent horizontal key did not win');await page.keyboard.up('d');await wait(()=>player().walkDirection===-1,'Releasing right did not restore held left');await page.keyboard.up('a');await wait(()=>player().walkDirection===0,'Release did not clear left');
 await page.keyboard.down('d');await page.waitForTimeout(150);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await wait(()=>player().walkDirection===0,'Blur did not stop movement');await page.keyboard.up('d');
 await page.keyboard.down('d');await page.keyboard.press('Escape');await page.getByRole('button',{name:'Return to game',exact:true}).waitFor();await wait(()=>player().walkDirection===0,'Menu did not stop movement');await page.keyboard.up('d');
 await page.getByRole('combobox',{name:'View',exact:true}).selectOption('3d');await page.getByRole('button',{name:'Return to game',exact:true}).click();await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.models!==undefined);const x3=player().x;await page.keyboard.down('d');await page.waitForTimeout(650);await page.keyboard.up('d');await wait(()=>player().walkDirection===0,'3D release did not stop');assert.ok(player().x>x3+1.5);await page.keyboard.press('w');assert.equal(player().velocityZ,0,'W jumped in 3D');
 await page.keyboard.press('Escape');await page.getByRole('combobox',{name:'View',exact:true}).selectOption('2d');await page.getByRole('button',{name:'Return to game',exact:true}).click();await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.renderedPlayerX!==undefined);
 service.runtime.mutate(session.worldId,w=>{const p=w.players[session.playerId];p.x=3;p.z=9;p.velocityX=p.velocityZ=p.walkDirection=0;w.state.entities.push({id:'collision-fixture',kind:'machine',machine:'chest',name:'Storage',solid:true,region:p.region,x:5,z:9,y:0,inventory:{},progress:0,fuel:0,direction:{x:1,z:0}});});await page.waitForTimeout(300);
 await page.keyboard.down('d');await page.waitForTimeout(650);assert.ok(Math.abs(player().x-4.2)<.001,'Walk crossed a solid machine');await page.keyboard.press(' ');await wait(()=>player().x>5.8,'Jump did not clear the machine');await page.keyboard.up('d');await wait(()=>player().walkDirection===0,'Final release did not stop');
 assert.deepEqual(errors,[]);console.log('Platformer browser: W/Up inert, Space jump, continuous rendered movement, release, opposing keys, blur, menu, 3D controls and collisions passed');
}finally{await browser.close();await service.close();await rm(root,{recursive:true,force:true});}
