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
const root=await mkdtemp(join(tmpdir(),'ig-community-ui-')),service=createCoopServer({definition,root:join(root,'world'),publicDir:resolve(project,'dist'),libraryRoot:join(root,'library'),communityUrl:'',host:'127.0.0.1',port:0,harness:{capabilities:[],generate(){throw Error('Unexpected model request');}}});
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const address=await service.start(),context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${address.port}`);await page.locator('canvas').waitFor();await page.waitForTimeout(900);await page.keyboard.press('Escape');await page.getByRole('button',{name:'Community library',exact:true}).click();
 await page.getByRole('button',{name:'Share a chunk',exact:true}).click();await page.getByLabel('Chunk',{exact:true}).selectOption('village');await page.getByLabel('Title',{exact:true}).fill('Willow storytellers');await page.getByLabel('Description',{exact:true}).fill('A reusable neighborhood and its resident stories.');await page.getByLabel('Creator display name',{exact:true}).fill('UI test author');await page.getByLabel('Include this chunk’s media',{exact:true}).uncheck();
 await page.getByRole('button',{name:'Prepare export preview',exact:true}).click();await page.getByRole('button',{name:'Publish reviewed package',exact:true}).waitFor();await page.getByRole('button',{name:'Publish reviewed package',exact:true}).click();await page.getByRole('button',{name:'Preview',exact:true}).waitFor();
 await page.getByRole('button',{name:'Preview',exact:true}).click();await page.getByRole('button',{name:'Use in this world',exact:true}).click();await page.getByText('Community region imported.',{exact:false}).waitFor();
 const session=await page.evaluate(()=>JSON.parse(localStorage.getItem('Infinite Homestead')));const w=service.runtime.store.load(session.worldId);assert.equal(w.state.regions.length,4);assert.equal(w.players[session.playerId].inventory.coins,40);assert.equal(w.state.day,1);
 await mkdir(resolve(project,'test-artifacts'),{recursive:true});await page.screenshot({path:resolve(project,'test-artifacts','community-library.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Mobile library overflow');
 const standalone=await context.newPage();await standalone.goto(`http://127.0.0.1:${address.port}/community`);await standalone.getByRole('heading',{name:'Community chunk library',exact:true}).waitFor();assert.equal(await standalone.locator('canvas').count(),0,'Library page should not create a game renderer');assert.equal(await standalone.getByRole('button',{name:'Share a chunk',exact:true}).isDisabled(),true);
 assert.deepEqual(errors,[]);console.log('Community UI: export preview, publish, browse, import, preserved progress, standalone page and mobile passed');
}finally{await browser.close();await service.close();await rm(root,{recursive:true,force:true});}
