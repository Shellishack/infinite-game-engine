import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {prototypeProject} from './prototype-project.mjs';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const [project,port]of [['infinite-homestead',8794],['infinite-automation',8793],['infinite-zombie-survival',8795]]){const context=await browser.newContext({viewport:{width:1360,height:850}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});await page.goto(`http://127.0.0.1:${port}`);await page.waitForTimeout(4500);await mkdir(resolve(prototypeProject(project),'test-artifacts'),{recursive:true});await page.screenshot({path:resolve(prototypeProject(project),'test-artifacts','new-play.png'),fullPage:true});console.log(project,await page.locator('canvas').count(),await page.locator('canvas').evaluateAll(c=>c.map(n=>({x:n.dataset.playerX,z:n.dataset.playerZ,models:n.dataset.models}))),errors);await context.close();}}finally{await browser.close();}
