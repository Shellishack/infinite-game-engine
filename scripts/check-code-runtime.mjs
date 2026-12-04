import { pathToFileURL } from 'node:url';
import { prototypeProject } from './prototype-project.mjs';
import {chromium} from '@playwright/test';
import {createCoopServer} from '../src/co-op-server.js';
import {loadGameProject} from '../src/project.js';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';

const project=prototypeProject('infinite-homestead'),{definition}=await import(pathToFileURL(join(project,'game/definition.js')).href);loadGameProject(definition,{projectDir:project});
const root=await mkdtemp(join(tmpdir(),'ig-code-ui-'));
let calls=0;
const harness={capabilities:['logic','behavior'],async generate(input){calls++;if(input.context.stage==='agent-behavior')return {source:'export function run(ctx,sdk){sdk.intent({kind:"say",text:"We can build this village together"});if(ctx.agent.x<9)sdk.intent({kind:"move",dx:1,dz:0});}'};
 return {modules:[{id:'breath',actions:['breath:recover'],policy:{energy:true},source:'export function init(ctx,sdk){sdk.set("uses",0);} export function act(ctx,sdk){sdk.energy(3);sdk.set("uses",ctx.module.uses+1);}'}],checks:[{name:'recover',stamina:50,actions:[{kind:'breath:recover'}],expectedStamina:53}]};}};
const service=createCoopServer({definition,root:join(root,'world'),publicDir:resolve(project,'dist'),libraryRoot:join(root,'library'),communityUrl:'',host:'127.0.0.1',port:0,harness});
const browser=await chromium.launch({channel:'chrome',headless:true});
async function wait(check,message){for(let i=0;i<200;i++){if(check())return;await new Promise(r=>setTimeout(r,20));}throw Error(message);}
try{
 const address=await service.start(),context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Deliberate transport latency proves that the visible client runs game rules.
 await context.addInitScript(()=>{const send=WebSocket.prototype.send,buffer=[];let blocked=true;WebSocket.prototype.send=function(data){if(blocked&&typeof data==='string'&&JSON.parse(data).type==='action')buffer.push([this,data]);else send.call(this,data);};window.releaseActionTest=()=>{blocked=false;for(const [socket,data]of buffer)send.call(socket,data);};});
 await page.goto(`http://127.0.0.1:${address.port}`);await page.locator('canvas').waitFor();const session=await page.evaluate(()=>JSON.parse(localStorage.getItem('Infinite Homestead')));
 service.runtime.mutate(session.worldId,w=>{w.settings.generationEnabled=true;w.players[session.playerId].stamina=50;});await page.waitForTimeout(200);
 const before=service.runtime.store.load(session.worldId).players[session.playerId].x;
 await page.keyboard.down('d');await page.waitForFunction(x=>Number(document.querySelector('main.play')?.getAttribute('data-player-x'))===x+1,before);await page.keyboard.up('d');assert.equal(service.runtime.store.load(session.worldId).players[session.playerId].x,before,'Host has not received delayed action');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Rules and agents',exact:true}).click();await page.getByText(/actions awaiting authority/).waitFor();
 const status=await page.getByText(/Local simulation:/).textContent();assert.match(status,/[1-9][0-9]* actions awaiting authority/);await page.evaluate(()=>window.releaseActionTest());await wait(()=>service.runtime.store.load(session.worldId).players[session.playerId].x>=before+1,'Delayed action did not commit');
 await page.getByLabel('Agent',{exact:true}).selectOption('resident-0');await page.getByLabel('Desired behavior or mechanic').fill('Walk a little and encourage the village');await page.getByRole('button',{name:'Generate and validate preview',exact:true}).click();await page.getByRole('button',{name:'Accept this preview',exact:true}).waitFor();
 let w=service.runtime.store.load(session.worldId);assert.equal(w.behaviors,undefined);await page.getByRole('button',{name:'Accept this preview',exact:true}).click();await wait(()=>service.runtime.store.load(session.worldId).state.entities.find(e=>e.id==='resident-0').dialogue==='We can build this village together','Accepted agent code did not execute');
 await page.getByLabel('Change type').selectOption('rules');await page.getByLabel('Desired behavior or mechanic').fill('Add a breathing action that recovers three energy');await page.getByRole('button',{name:'Generate and validate preview',exact:true}).click();await page.getByRole('button',{name:'Accept this preview',exact:true}).waitFor();await page.getByRole('button',{name:'Accept this preview',exact:true}).click();await page.getByText(/^Rules revision 2\./).waitFor();
 const energy=service.runtime.store.load(session.worldId).players[session.playerId].stamina;await page.getByRole('button',{name:'breath · recover',exact:true}).click();await wait(()=>service.runtime.store.load(session.worldId).players[session.playerId].stamina===energy+3,'Generated rule did not affect authoritative gameplay');
 await page.getByRole('button',{name:'Restore prior rule modules',exact:true}).click();await page.getByText(/^Rules revision 3\./).waitFor();assert.equal(service.runtime.store.load(session.worldId).players[session.playerId].stamina,energy+3,'Rollback removed player progress');assert.equal(calls,2);
 await mkdir(resolve(project,'test-artifacts'),{recursive:true});await page.screenshot({path:resolve(project,'test-artifacts','code-runtime.png'),fullPage:true});assert.deepEqual(errors,[]);console.log('Code runtime UI: client prediction under latency, staged agent execution, compiled extension, host acceptance and progress-preserving rollback passed');
}finally{await browser.close();await service.close();await rm(root,{recursive:true,force:true});}
